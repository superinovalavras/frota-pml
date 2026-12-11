import { supabaseBrowser } from "@/lib/supabase/client";
import {
  corValida,
  type Coluna,
  type PessoaSprint,
  type Semana,
  type Sprint,
  type Tarefa,
  type TipoAtividade,
} from "@/lib/sprint/dominio";

/**
 * Acesso ao banco do módulo Sprint (migration 0036). Quem pode o quê é
 * decidido pela RLS e pelas funções; aqui só se lê e grava.
 */

const sb = () => supabaseBrowser();

function falha(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

export type CartaoSprint = {
  id: string;
  nome: string;
  sou_gestor: boolean;
  participo: boolean;
  arquivada_em: string | null;
  unidade: string | null;
  semana_inicio: string | null;
  semana_fim: string | null;
  participantes: number;
  abertas: number;
  atrasadas: number;
  entregues_semana: number;
  compromisso: number;
};

/** As sprints que a pessoa vê, com os números dos cartões. */
export async function minhasSprints(): Promise<CartaoSprint[]> {
  const { data, error } = await sb().rpc("sprint_minhas");
  falha(error);
  return (data ?? []) as CartaoSprint[];
}

export async function possoCriarSprint(): Promise<boolean> {
  const { data, error } = await sb().rpc("sprint_posso_criar");
  falha(error);
  return !!data;
}

// Participa de alguma sprint? (para o item do menu, guardado por aba)
let participa: { id: string; p: Promise<boolean> } | null = null;
export function participoDeAlgumaSprint(profileId: string): Promise<boolean> {
  if (participa?.id === profileId) return participa.p;
  const p = (async () => {
    if (!profileId || profileId === "fallback") return false;
    const { count, error } = await sb()
      .from("sprint_participantes")
      .select("sprint_id", { count: "exact", head: true })
      .eq("profile_id", profileId);
    if (error) return false;
    return (count ?? 0) > 0;
  })();
  participa = { id: profileId, p };
  return p;
}
/** Depois de criar uma sprint ou sair de uma, o menu confere de novo. */
export function esquecerParticipacao() {
  participa = null;
}

export type PessoaBusca = {
  id: string;
  nome: string;
  cargo: string | null;
  foto_url: string | null;
  unidade: string | null;
};

/** Busca por nome ou MASP (2 letras ou mais), ou toda a minha unidade. */
export async function buscarPessoas(termo: string, soMinhaUnidade = false): Promise<PessoaBusca[]> {
  const { data, error } = await sb().rpc("sprint_buscar_pessoas", {
    termo,
    so_minha_unidade: soMinhaUnidade,
  });
  falha(error);
  return (data ?? []) as PessoaBusca[];
}

export async function criarSprint(p: {
  nome: string;
  colunas: Coluna[];
  tipos: TipoAtividade[];
  participantes: string[];
  inicio: string;
  fim: string;
}): Promise<string> {
  const { data, error } = await sb().rpc("sprint_criar", {
    p_nome: p.nome,
    p_colunas: p.colunas,
    p_tipos: p.tipos,
    p_participantes: p.participantes,
    p_inicio: p.inicio,
    p_fim: p.fim,
  });
  falha(error);
  esquecerParticipacao();
  return String(data);
}

// ---------------------------------------------------------------------
// Uma sprint
// ---------------------------------------------------------------------
export type DadosSprint = {
  sprint: Sprint;
  pessoas: PessoaSprint[];
  semanas: Semana[];
  tarefas: Tarefa[];
  /** Nome da unidade dona (secretaria · unidade), para o relatório. */
  unidadeDona: string;
};

const nomesUnidade = new Map<string, string>();
async function nomeDaUnidade(sec: string, sup: string | null): Promise<string> {
  const chave = `${sec}|${sup ?? ""}`;
  const guardado = nomesUnidade.get(chave);
  if (guardado !== undefined) return guardado;
  const c = sb();
  const [a, b] = await Promise.all([
    c.from("secretarias").select("nome").eq("id", sec).maybeSingle(),
    sup ? c.from("superintendencias").select("nome").eq("id", sup).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const nome = [a.data?.nome, b.data?.nome].filter(Boolean).join(" · ");
  nomesUnidade.set(chave, nome);
  return nome;
}

const normalizarSprint = (s: Sprint): Sprint => ({
  ...s,
  colunas: (s.colunas ?? []).map((c) => ({ ...c, cor: corValida(c.cor) })),
  tipos: (s.tipos ?? []).map((t) => ({ ...t, cor: corValida(t.cor) })),
  frentes: (s.frentes ?? []).map((f) => ({ ...f, cor: corValida(f.cor) })),
});

/** Tudo de uma sprint numa leva (null = não existe ou a pessoa não vê). */
export async function carregarSprint(id: string): Promise<DadosSprint | null> {
  const c = sb();
  const [s, p, w, t] = await Promise.all([
    c.from("sprints").select("*").eq("id", id).maybeSingle(),
    c.rpc("sprint_pessoas", { sid: id }),
    c.from("sprint_semanas").select("id,inicio,fim,aberta_por,aberta_em").eq("sprint_id", id).order("aberta_em"),
    c.from("sprint_tarefas").select("*").eq("sprint_id", id).order("criada_em").range(0, 9999),
  ]);
  falha(s.error);
  if (!s.data) return null;
  falha(p.error);
  falha(w.error);
  falha(t.error);
  const sprint = normalizarSprint(s.data as Sprint);
  return {
    sprint,
    unidadeDona: await nomeDaUnidade(sprint.secretaria_id, sprint.superintendencia_id).catch(() => ""),
    pessoas: (p.data ?? []) as PessoaSprint[],
    semanas: (w.data ?? []) as Semana[],
    tarefas: (t.data ?? []) as Tarefa[],
  };
}

export type CamposTarefa = Pick<
  Tarefa,
  "titulo" | "coluna" | "prioridade" | "tipo" | "frente" | "responsaveis" | "inicio" | "fim" | "obs" | "conteudo"
>;

export async function criarTarefa(sprintId: string, campos: CamposTarefa): Promise<Tarefa> {
  const { data, error } = await sb()
    .from("sprint_tarefas")
    .insert({ sprint_id: sprintId, ...campos })
    .select()
    .single();
  falha(error);
  return data as Tarefa;
}

export async function salvarTarefa(id: string, patch: Partial<CamposTarefa> & { no_historico?: boolean }): Promise<Tarefa> {
  const { data, error } = await sb().from("sprint_tarefas").update(patch).eq("id", id).select().single();
  falha(error);
  return data as Tarefa;
}

export async function excluirTarefa(id: string): Promise<void> {
  const { error, count } = await sb().from("sprint_tarefas").delete({ count: "exact" }).eq("id", id);
  falha(error);
  if (!count) throw new Error("Só quem criou a tarefa ou o gestor pode excluí-la.");
}

export async function abrirSemana(sprintId: string, inicio: string, fim: string, arquivar: boolean): Promise<void> {
  const { error } = await sb().rpc("sprint_abrir_semana", {
    sid: sprintId,
    p_inicio: inicio,
    p_fim: fim,
    p_arquivar: arquivar,
  });
  falha(error);
}

export async function arquivarConcluidas(sprintId: string): Promise<number> {
  const { data, error } = await sb().rpc("sprint_arquivar_concluidas", { sid: sprintId });
  falha(error);
  return Number(data ?? 0);
}

// ---------------------------------------------------------------------
// Configurar (só gestor; a RLS confere)
// ---------------------------------------------------------------------
export async function salvarSprint(
  id: string,
  patch: Partial<Pick<Sprint, "nome" | "colunas" | "tipos" | "frentes" | "arquivada_em">>,
): Promise<void> {
  const { error, count } = await sb().from("sprints").update(patch, { count: "exact" }).eq("id", id);
  falha(error);
  if (!count) throw new Error("Só o gestor da sprint pode mudar isso.");
}

/** Apaga a sprint de vez, com ciclos e tarefas (só o Master ou quem criou). */
export async function excluirSprint(id: string): Promise<void> {
  const { error, count } = await sb().from("sprints").delete({ count: "exact" }).eq("id", id);
  falha(error);
  if (!count) throw new Error("Só o Master ou quem criou a sprint pode excluir.");
}

export async function adicionarParticipantes(sprintId: string, ids: string[]): Promise<void> {
  if (!ids.length) return;
  const { error } = await sb()
    .from("sprint_participantes")
    .upsert(ids.map((profile_id) => ({ sprint_id: sprintId, profile_id })), {
      onConflict: "sprint_id,profile_id",
      ignoreDuplicates: true,
    });
  falha(error);
}

export async function mudarParticipante(
  sprintId: string,
  profileId: string,
  patch: { gestor?: boolean; abre_semana?: boolean },
): Promise<void> {
  const { error, count } = await sb()
    .from("sprint_participantes")
    .update(patch, { count: "exact" })
    .eq("sprint_id", sprintId)
    .eq("profile_id", profileId);
  falha(error);
  if (!count) throw new Error("Só o gestor da sprint pode mudar isso.");
}

export async function tirarParticipante(sprintId: string, profileId: string): Promise<void> {
  const { error, count } = await sb()
    .from("sprint_participantes")
    .delete({ count: "exact" })
    .eq("sprint_id", sprintId)
    .eq("profile_id", profileId);
  falha(error);
  if (!count) throw new Error("Só o gestor da sprint pode tirar pessoas.");
  esquecerParticipacao();
}
