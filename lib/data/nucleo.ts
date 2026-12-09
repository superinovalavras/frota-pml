import { supabaseBrowser } from "@/lib/supabase/client";

/**
 * Núcleo da CGA (migrations 0031/0033): módulos, módulos ligados por
 * secretaria, catálogo de permissões por área e pacotes.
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
  catalogo: ItemCatalogo[];
  pacotes: Pacote[];
};

function falhou(ctx: string, error: { message: string } | null) {
  if (error) throw new Error(`${ctx}: ${error.message}`);
}

export async function carregarNucleo(): Promise<Nucleo> {
  const sb = supabaseBrowser();
  const [mod, lig, cat, pac, itens] = await Promise.all([
    sb.from("modulos").select("*").order("ordem"),
    sb.from("secretaria_modulos").select("secretaria_id, modulo_id"),
    sb.from("permissoes_catalogo").select("*").order("ordem"),
    sb.from("pacotes").select("*").order("ordem"),
    sb.from("pacote_permissoes").select("*"),
  ]);
  falhou("modulos", mod.error);
  falhou("secretaria_modulos", lig.error);
  falhou("permissoes_catalogo", cat.error);
  falhou("pacotes", pac.error);
  falhou("pacote_permissoes", itens.error);

  const ligados = new Map<string, Set<string>>();
  for (const r of lig.data ?? []) {
    const s = ligados.get(r.secretaria_id) ?? new Set<string>();
    s.add(r.modulo_id);
    ligados.set(r.secretaria_id, s);
  }
  return {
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
