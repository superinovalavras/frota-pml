import { supabaseBrowser } from "@/lib/supabase/client";

/**
 * Núcleo da CGA (migrations 0031/0033/0035): módulos, módulos ligados por
 * secretaria ou por unidade, catálogo de permissões por área e pacotes.
 */

export type AreaPermissao =
  | "pessoas"
  | "sprint"
  | "frota"
  | "ponto"
  | "diario"
  | "consultas"
  | "avisos";

export const AREAS: { id: AreaPermissao; rotulo: string }[] = [
  { id: "pessoas", rotulo: "Pessoas e estrutura" },
  { id: "sprint", rotulo: "Sprint" },
  { id: "frota", rotulo: "Frota" },
  { id: "ponto", rotulo: "Ponto" },
  { id: "diario", rotulo: "Leis e Diário" },
  { id: "consultas", rotulo: "Consultas da Sala Mineira" },
  { id: "avisos", rotulo: "Avisos e configurações" },
];

export type Modulo = {
  id: string;
  nome: string;
  disponivel: boolean;
};

export type ItemCatalogo = {
  chave: string;
  moduloId: string;
  area: AreaPermissao;
  rotulo: string;
  descricao: string;
  soMaster: boolean;
};

export type Pacote = {
  id: string;
  nome: string;
  descricao: string;
  chaves: string[];
};

export type Nucleo = {
  modulos: Modulo[];
  /** secretaria → módulos ligados (o núcleo vale sempre e não aparece aqui). */
  ligados: Map<string, Set<string>>;
  /** unidade → módulos ligados só nela (valem para ela e para as de baixo). */
  ligadosUnidade: Map<string, Set<string>>;
  /** unidade → unidade de cima (null = direto abaixo do secretário). */
  paiDe: Map<string, string | null>;
  /** unidade → secretaria. */
  secretariaDe: Map<string, string>;
  catalogo: ItemCatalogo[];
  pacotes: Pacote[];
};

function falhou(ctx: string, error: { message: string } | null) {
  if (error) throw new Error(`${ctx}: ${error.message}`);
}

export async function carregarNucleo(): Promise<Nucleo> {
  const sb = supabaseBrowser();
  const [mod, lig, ligU, subs, cat, pac, itens] = await Promise.all([
    sb.from("modulos").select("*").order("ordem"),
    sb.from("secretaria_modulos").select("secretaria_id, modulo_id"),
    sb.from("unidade_modulos").select("superintendencia_id, modulo_id"),
    sb.from("superintendencias").select("id, parent_id, secretaria_id"),
    sb.from("permissoes_catalogo").select("*").order("ordem"),
    sb.from("pacotes").select("*").order("ordem"),
    sb.from("pacote_permissoes").select("*"),
  ]);
  falhou("modulos", mod.error);
  falhou("secretaria_modulos", lig.error);
  falhou("unidade_modulos", ligU.error);
  falhou("superintendencias", subs.error);
  falhou("permissoes_catalogo", cat.error);
  falhou("pacotes", pac.error);
  falhou("pacote_permissoes", itens.error);

  const ligados = new Map<string, Set<string>>();
  for (const r of lig.data ?? []) {
    const s = ligados.get(r.secretaria_id) ?? new Set<string>();
    s.add(r.modulo_id);
    ligados.set(r.secretaria_id, s);
  }
  const ligadosUnidade = new Map<string, Set<string>>();
  for (const r of ligU.data ?? []) {
    const s = ligadosUnidade.get(r.superintendencia_id) ?? new Set<string>();
    s.add(r.modulo_id);
    ligadosUnidade.set(r.superintendencia_id, s);
  }
  return {
    ligadosUnidade,
    paiDe: new Map((subs.data ?? []).map((s) => [s.id, s.parent_id ?? null])),
    secretariaDe: new Map((subs.data ?? []).map((s) => [s.id, s.secretaria_id])),
    modulos: (mod.data ?? []).map((m) => ({
      id: m.id,
      nome: m.nome,
      disponivel: m.disponivel,
    })),
    ligados,
    catalogo: (cat.data ?? []).map((c) => ({
      chave: c.chave,
      moduloId: c.modulo_id,
      area: c.area as AreaPermissao,
      rotulo: c.rotulo,
      descricao: c.descricao,
      soMaster: c.so_master,
    })),
    pacotes: (pac.data ?? []).map((p) => ({
      id: p.id,
      nome: p.nome,
      descricao: p.descricao,
      chaves: (itens.data ?? [])
        .filter((i) => i.pacote_id === p.id)
        .map((i) => i.chave),
    })),
  };
}

/** Liga as permissões do pacote que quem está logado pode dar. Devolve quantas. */
export async function aplicarPacote(alvo: string, pacote: string): Promise<number> {
  const { data, error } = await supabaseBrowser().rpc("aplicar_pacote", {
    alvo,
    pacote,
  });
  falhou("aplicarPacote", error);
  return (data as number | null) ?? 0;
}

/** Tira o que veio do pacote (o que outro pacote também dá, fica). */
export async function retirarPacote(alvo: string, pacote: string): Promise<number> {
  const { data, error } = await supabaseBrowser().rpc("retirar_pacote", {
    alvo,
    pacote,
  });
  falhou("retirarPacote", error);
  return (data as number | null) ?? 0;
}

/** Liga ou desliga um módulo numa secretaria (só o Master; RLS confere). */
export async function definirModulo(
  secretariaId: string,
  moduloId: string,
  ligar: boolean,
): Promise<void> {
  const tabela = supabaseBrowser().from("secretaria_modulos");
  const { error } = ligar
    ? await tabela.insert({ secretaria_id: secretariaId, modulo_id: moduloId })
    : await tabela
        .delete()
        .eq("secretaria_id", secretariaId)
        .eq("modulo_id", moduloId);
  falhou("definirModulo", error);
}

/** Liga ou desliga um módulo só numa unidade (e nas de baixo). Só o Master. */
export async function definirModuloUnidade(
  superintendenciaId: string,
  moduloId: string,
  ligar: boolean,
): Promise<void> {
  const tabela = supabaseBrowser().from("unidade_modulos");
  const { error } = ligar
    ? await tabela.insert({ superintendencia_id: superintendenciaId, modulo_id: moduloId })
    : await tabela
        .delete()
        .eq("superintendencia_id", superintendenciaId)
        .eq("modulo_id", moduloId);
  falhou("definirModuloUnidade", error);
}
