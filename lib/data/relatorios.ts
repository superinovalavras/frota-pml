/**
 * Relatórios da frota por setores (migration 0045, decisão P1 de 12/12/2026).
 *
 * O Master escolhe, pessoa a pessoa, de quais unidades ela puxa relatório
 * (tabela relatorios_setores). Quem recebeu setores lê os dados deles pela
 * função relatorio_dados(), que não abre os carros desses setores para
 * reserva: só alimenta a página Relatórios.
 */
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Agendamento, Usuario, Veiculo } from "@/lib/mock/types";
import { agendamentoFromRow, veiculoFromRow } from "./mappers";

export interface RelatorioSetor {
  id: string;
  profileId: string;
  secretariaId: string;
  /** null = a secretaria inteira. */
  superintendenciaId: string | null;
  concedidaPor: string | null;
  criadoEm: string;
}

export async function listarRelatoriosSetores(): Promise<RelatorioSetor[]> {
  const { data, error } = await supabaseBrowser()
    .from("relatorios_setores")
    .select("*")
    .order("criado_em");
  if (error) throw new Error(`listarRelatoriosSetores: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    profileId: r.profile_id,
    secretariaId: r.secretaria_id,
    superintendenciaId: r.superintendencia_id,
    concedidaPor: r.concedida_por,
    criadoEm: r.criado_em,
  }));
}

export async function adicionarRelatorioSetor(
  profileId: string,
  secretariaId: string,
  superintendenciaId: string | null,
): Promise<void> {
  const { error } = await supabaseBrowser().from("relatorios_setores").insert({
    profile_id: profileId,
    secretaria_id: secretariaId,
    superintendencia_id: superintendenciaId,
  });
  if (error) throw new Error(`adicionarRelatorioSetor: ${error.message}`);
}

export async function removerRelatorioSetor(id: string): Promise<void> {
  const { error } = await supabaseBrowser()
    .from("relatorios_setores")
    .delete()
    .eq("id", id);
  if (error) throw new Error(`removerRelatorioSetor: ${error.message}`);
}

export interface DadosRelatorioSetores {
  /** Carros dos setores (a visão "Frota" usa só estes). */
  idsVeiculosSetores: Set<string>;
  veiculos: Veiculo[];
  agendamentos: Agendamento[];
  pessoas: Usuario[];
}

type PessoaRow = {
  id: string;
  nome: string;
  cargo: string | null;
  funcao_id: string;
  perfil: string;
  hierarquia: number;
  secretaria_id: string;
  superintendencia_id: string | null;
  foto_url: string | null;
  ativo: boolean;
};

/** Dados dos setores liberados para quem está logado (vazio se nenhum). */
export async function carregarDadosRelatorio(): Promise<DadosRelatorioSetores> {
  const { data, error } = await supabaseBrowser().rpc("relatorio_dados");
  if (error) throw new Error(`relatorio_dados: ${error.message}`);
  const d = (data ?? {}) as {
    veiculos_dos_setores?: string[];
    veiculos?: Parameters<typeof veiculoFromRow>[0][];
    agendamentos?: Parameters<typeof agendamentoFromRow>[0][];
    pessoas?: PessoaRow[];
  };
  return {
    idsVeiculosSetores: new Set(d.veiculos_dos_setores ?? []),
    veiculos: (d.veiculos ?? []).map(veiculoFromRow),
    agendamentos: (d.agendamentos ?? []).map(agendamentoFromRow),
    pessoas: (d.pessoas ?? []).map((r) => ({
      id: r.id,
      nome: r.nome,
      cpf: "",
      masp: "",
      email: "",
      cargo: r.cargo ?? "",
      funcaoId: r.funcao_id,
      perfil: r.perfil as Usuario["perfil"],
      hierarquia: r.hierarquia,
      secretariaId: r.secretaria_id,
      superintendenciaId: r.superintendencia_id,
      telefone: "",
      fotoUrl: r.foto_url ?? undefined,
      authUserId: null,
      ativo: r.ativo,
    })),
  };
}
