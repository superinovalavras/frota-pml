/**
 * Números das telas da TV, a partir do que a conta da TV já lê (RLS).
 * Sem acesso ao banco. Mesmas regras do cartão da sprint (sprint_minhas).
 */
import type { DadosSprint } from "@/lib/data/sprint";
import type { Agendamento, Veiculo } from "@/lib/mock/types";
import {
  fechada,
  hoje as hojeLavras,
  nomeDia,
  papelDe,
  segundaDe,
  somaDias,
  curta,
  type Tarefa,
} from "@/lib/sprint/dominio";

// ---------------------------------------------------------------------
// Sprint – semana
// ---------------------------------------------------------------------
export type SemanaTv = {
  id: string;
  nome: string;
  inicio: string;
  fim: string;
  compromisso: number;
  entregues: number;
  noPrazo: number;
  atrasadas: number;
  /** Abertas que vencem hoje e amanhã (só título, sem nome de pessoa). */
  vencem: { titulo: string; quando: "hoje" | "amanhã" }[];
};

export function semanaDaSprint(d: DadosSprint, h = hojeLavras()): SemanaTv | null {
  const w = d.semanas[d.semanas.length - 1];
  if (!w) return null;
  const cols = d.sprint.colunas;
  const entregues = d.tarefas.filter(
    (t) => t.concluido_em && t.concluido_em >= w.inicio && t.concluido_em <= w.fim,
  ).length;
  const pendentes = d.tarefas.filter(
    (t) => !t.no_historico && t.fim && t.fim <= w.fim && papelDe(cols, t.coluna) === "normal",
  );
  const atrasadas = pendentes.filter((t) => t.fim! < h).length;
  const amanha = somaDias(h, 1);
  const vencem = d.tarefas
    .filter((t) => !fechada(t, cols) && papelDe(cols, t.coluna) === "normal" && (t.fim === h || t.fim === amanha))
    .sort((a, b) => (a.fim! < b.fim! ? -1 : a.fim! > b.fim! ? 1 : 0))
    .map((t) => ({ titulo: t.titulo, quando: t.fim === h ? ("hoje" as const) : ("amanhã" as const) }));
  return {
    id: d.sprint.id,
    nome: d.sprint.nome,
    inicio: w.inicio,
    fim: w.fim,
    compromisso: entregues + pendentes.length,
    entregues,
    noPrazo: pendentes.length - atrasadas,
    atrasadas,
    vencem,
  };
}

// ---------------------------------------------------------------------
// Sprint – evolução
// ---------------------------------------------------------------------
export type EvolucaoTv = {
  id: string;
  nome: string;
  /** 12 semanas, da mais antiga para a atual. */
  semanas: { rotulo: string; total: number }[];
  /** Entregas por frente (ou tipo) nos últimos 90 dias, maiores primeiro. */
  grupos: { nome: string; total: number }[];
  rotuloGrupo: "frente" | "tipo";
};

export function evolucaoDaSprint(d: DadosSprint, h = hojeLavras()): EvolucaoTv | null {
  const concluidas = d.tarefas.filter((t) => t.concluido_em);
  const atual = segundaDe(h);
  const semanas = Array.from({ length: 12 }, (_, i) => {
    const seg = somaDias(atual, (i - 11) * 7);
    return {
      seg,
      rotulo: `${+seg.slice(8, 10)}/${+seg.slice(5, 7)}`,
      total: 0,
    };
  });
  const indice = new Map(semanas.map((s, i) => [s.seg, i]));
  for (const t of concluidas) {
    const i = indice.get(segundaDe(t.concluido_em!));
    if (i !== undefined) semanas[i].total++;
  }
  if (semanas.every((s) => s.total === 0)) return null;

  const usaFrente = d.sprint.frentes.length > 0;
  const nomes = new Map(
    (usaFrente ? d.sprint.frentes : d.sprint.tipos).map((x) => [x.id, x.nome]),
  );
  const desde = somaDias(h, -89);
  const contagem = new Map<string, number>();
  for (const t of concluidas) {
    if (t.concluido_em! < desde) continue;
    const id = usaFrente ? t.frente : t.tipo;
    const nome = (id && nomes.get(id)) || (usaFrente ? "Sem frente" : "Sem tipo");
    contagem.set(nome, (contagem.get(nome) ?? 0) + 1);
  }
  const grupos = [...contagem]
    .map(([nome, total]) => ({ nome, total }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  return {
    id: d.sprint.id,
    nome: d.sprint.nome,
    semanas: semanas.map(({ rotulo, total }) => ({ rotulo, total })),
    grupos,
    rotuloGrupo: usaFrente ? "frente" : "tipo",
  };
}

// ---------------------------------------------------------------------
// Sprint – entregues
// ---------------------------------------------------------------------
export type EntregaTv = { id: string; titulo: string; meta: string };

export function primeiroNome(nome?: string | null): string {
  return (nome ?? "").trim().split(/\s+/)[0] ?? "";
}

export function quandoTexto(dia: string, h = hojeLavras()): string {
  if (dia === h) return "hoje";
  if (dia === somaDias(h, -1)) return "ontem";
  if (dia >= somaDias(h, -6)) return nomeDia(dia);
  return curta(dia);
}

/** Últimas concluídas (14 dias), das sprints escolhidas. */
export function ultimasEntregas(
  lista: DadosSprint[],
  comNomes: boolean,
  limite = 10,
  h = hojeLavras(),
): EntregaTv[] {
  const desde = somaDias(h, -13);
  const variasSprints = lista.length > 1;
  const itens: { t: Tarefa; d: DadosSprint }[] = [];
  for (const d of lista)
    for (const t of d.tarefas) if (t.concluido_em && t.concluido_em >= desde) itens.push({ t, d });
  itens.sort((a, b) =>
    a.t.concluido_em! !== b.t.concluido_em!
      ? b.t.concluido_em!.localeCompare(a.t.concluido_em!)
      : b.t.atualizada_em.localeCompare(a.t.atualizada_em),
  );
  return itens.slice(0, limite).map(({ t, d }) => {
    const pessoa = comNomes
      ? primeiroNome(d.pessoas.find((p) => p.id === t.responsaveis[0])?.nome)
      : "";
    const frente = t.frente ? d.sprint.frentes.find((f) => f.id === t.frente)?.nome : undefined;
    const grupo = frente ?? (variasSprints ? d.sprint.nome : undefined);
    return {
      id: t.id,
      titulo: t.titulo,
      meta: [pessoa, grupo, quandoTexto(t.concluido_em!, h)].filter(Boolean).join(" · "),
    };
  });
}

// ---------------------------------------------------------------------
// Frota – hoje
// ---------------------------------------------------------------------
const VAI_SAIR = new Set(["pendente", "confirmado"]);

export type FrotaTv = {
  naRua: { ag: Agendamento; veiculo: Veiculo }[];
  proximas: { ag: Agendamento; veiculo: Veiculo }[];
  livres: number;
  total: number;
  manutencao: number;
};

function mesmoDia(iso: string, ref: Date): boolean {
  const d = new Date(iso);
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
}

export function frotaHoje(
  veiculos: Veiculo[],
  agendamentos: Agendamento[],
  secretariaId: string,
  superintendenciaId: string | null,
  agora = new Date(),
): FrotaTv | null {
  const meus = veiculos.filter(
    (v) =>
      v.secretariaId === secretariaId &&
      (!superintendenciaId || v.superintendenciaId === superintendenciaId),
  );
  if (meus.length === 0) return null;
  const porId = new Map(meus.map((v) => [v.id, v]));
  const t = agora.getTime();
  const daUnidade = agendamentos
    .filter((a) => porId.has(a.veiculoId))
    .map((ag) => ({ ag, veiculo: porId.get(ag.veiculoId)! }));

  const naRua = daUnidade
    .filter(({ ag }) => ag.status === "em_andamento")
    .sort((x, y) => x.ag.fim.localeCompare(y.ag.fim));
  const proximas = daUnidade
    .filter(
      ({ ag }) =>
        VAI_SAIR.has(ag.status) &&
        new Date(ag.fim).getTime() > t &&
        (mesmoDia(ag.inicio, agora) || new Date(ag.inicio).getTime() <= t),
    )
    .sort((x, y) => x.ag.inicio.localeCompare(y.ag.inicio));

  const ocupados = new Set([
    ...naRua.map(({ veiculo }) => veiculo.id),
    ...proximas
      .filter(({ ag }) => new Date(ag.inicio).getTime() <= t)
      .map(({ veiculo }) => veiculo.id),
  ]);
  const manutencao = meus.filter((v) => v.status === "manutencao").length;
  const livres = meus.filter((v) => v.status !== "manutencao" && !ocupados.has(v.id)).length;

  return { naRua, proximas, livres, total: meus.length, manutencao };
}
