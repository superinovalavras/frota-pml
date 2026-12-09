import { supabaseBrowser } from "@/lib/supabase/client";
import { montarTabelas, type Tabelas } from "@/lib/consultas/regras";

/**
 * Consultas da Sala Mineira (migration 0034). Zonas, CEPs e CNAEs vêm numa
 * chamada só e ficam guardados enquanto a aba está aberta; os cadastros
 * (62 mil) são buscados no banco, sob pedido.
 */

export type BaseConsultas = "zonas" | "cnaes" | "zona_cnae" | "zona_cep" | "cadastro_cep";

let guardadas: Promise<Tabelas> | null = null;

/** Tabelas de zoneamento (guardadas; `recarregar` busca de novo). */
export function carregarTabelas(recarregar = false): Promise<Tabelas> {
  if (!guardadas || recarregar) {
    guardadas = (async () => {
      const { data, error } = await supabaseBrowser().rpc("consultas_tabelas");
      if (error) throw new Error(error.message);
      return montarTabelas(data as Parameters<typeof montarTabelas>[0]);
    })();
    guardadas.catch(() => {
      guardadas = null;
    });
  }
  return guardadas;
}

/** CEP de cada cadastro pedido ({ "123": "37200001" }; os que não existem ficam de fora). */
export async function cepsDosCadastros(numeros: number[]): Promise<Record<string, string>> {
  if (!numeros.length) return {};
  const { data, error } = await supabaseBrowser().rpc("consultas_cadastros", {
    p_numeros: numeros,
  });
  if (error) throw new Error(error.message);
  return (data ?? {}) as Record<string, string>;
}

/** Cadastros de um CEP, em ordem. */
export async function cadastrosDoCep(cep: string): Promise<number[]> {
  const { data, error } = await supabaseBrowser().rpc("consultas_cadastros_do_cep", {
    p_cep: cep,
  });
  if (error) throw new Error(error.message);
  return (data ?? []) as number[];
}

/** Todos os cadastros (só para quem pode atualizar), para comparar antes de trocar. */
export async function todosOsCadastros(): Promise<Map<number, string>> {
  const { data, error } = await supabaseBrowser().rpc("consultas_cadastros_todos");
  if (error) throw new Error(error.message);
  return new Map((data ?? []) as [number, string][]);
}

/**
 * Troca uma base inteira (só quem tem consultas.atualizar). `linhas` segue
 * o formato de consultas_trocar na migration 0034. Devolve quantas ficaram.
 */
export async function trocarBase(
  base: BaseConsultas,
  linhas: (string | number | boolean)[][],
): Promise<number> {
  const { data, error } = await supabaseBrowser().rpc("consultas_trocar", {
    p_base: base,
    p_linhas: linhas,
  });
  if (error) throw new Error(error.message);
  return Number(data);
}
