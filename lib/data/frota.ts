/**
 * Camada de acesso a dados — fala com o Supabase a partir do navegador
 * (Client Components / contextos). Funções pequenas, uma por operação.
 *
 * Convenção: lançam em caso de erro. Quem chama decide se mostra toast,
 * faz rollback do estado otimista, etc.
 */
"use client";

import { supabaseBrowser } from "@/lib/supabase/client";
import { todasAsLinhas } from "@/lib/data/paginar";
import type {
  Agendamento,
  Funcao,
  Secretaria,
  Superintendencia,
  UnidadeResponsavel,
  Usuario,
  Veiculo,
} from "@/lib/mock/types";
import {
  FROTA_GERAL,
  chavePermissao,
  formasDaChave,
  type PermissaoHistorico,
  type PermissaoUsuario,
} from "@/lib/permissoes";
import {
  unidadeResponsavelFromRow,
  agendamentoFromRow,
  agendamentoToRow,
  funcaoFromRow,
  funcaoToRow,
  secretariaFromRow,
  secretariaToRow,
  superintendenciaFromRow,
  superintendenciaToRow,
  usuarioFromRow,
  usuarioToRow,
  veiculoFromRow,
  veiculoToRow,
} from "./mappers";

function check<T>(data: T | null, error: { message: string } | null, ctx: string): T {
  if (error) throw new Error(`${ctx}: ${error.message}`);
  return data as T;
}

// ---------------------------------------------------------------------
// Secretarias
// ---------------------------------------------------------------------
export async function listarSecretarias(): Promise<Secretaria[]> {
  const { data, error } = await supabaseBrowser()
    .from("secretarias")
    .select("*")
    .order("nome");
  return check(data, error, "listarSecretarias").map(secretariaFromRow);
}
export async function upsertSecretaria(s: Secretaria): Promise<void> {
  const { error } = await supabaseBrowser()
    .from("secretarias")
    .upsert(secretariaToRow(s));
  if (error) throw new Error(`upsertSecretaria: ${error.message}`);
}
export async function removerSecretaria(id: string): Promise<void> {
  const { error } = await supabaseBrowser().from("secretarias").delete().eq("id", id);
  if (error) throw new Error(`removerSecretaria: ${error.message}`);
}

// ---------------------------------------------------------------------
// Superintendências
// ---------------------------------------------------------------------
export async function listarSuperintendencias(): Promise<Superintendencia[]> {
  const { data, error } = await supabaseBrowser()
    .from("superintendencias")
    .select("*")
    .order("nome");
  return check(data, error, "listarSuperintendencias").map(superintendenciaFromRow);
}
export async function upsertSuperintendencia(s: Superintendencia): Promise<void> {
  const { error } = await supabaseBrowser()
    .from("superintendencias")
    .upsert(superintendenciaToRow(s));
  if (error) throw new Error(`upsertSuperintendencia: ${error.message}`);
}
export async function removerSuperintendencia(id: string): Promise<void> {
  const { error } = await supabaseBrowser()
    .from("superintendencias")
    .delete()
    .eq("id", id);
  if (error) throw new Error(`removerSuperintendencia: ${error.message}`);
}

// ---------------------------------------------------------------------
// Responsáveis por unidade (migration 0019)
// ---------------------------------------------------------------------
export async function listarResponsaveis(): Promise<UnidadeResponsavel[]> {
  const { data, error } = await todasAsLinhas((de, ate) =>
    supabaseBrowser().from("unidade_responsaveis").select("*").order("id").range(de, ate),
  );
  return check(data, error, "listarResponsaveis").map(unidadeResponsavelFromRow);
}
export async function adicionarResponsavel(
  secretariaId: string,
  superintendenciaId: string | null,
  profileId: string,
): Promise<UnidadeResponsavel> {
  const { data, error } = await supabaseBrowser()
    .from("unidade_responsaveis")
    .insert({
      secretaria_id: secretariaId,
      superintendencia_id: superintendenciaId,
      profile_id: profileId,
    })
    .select("*")
    .single();
  return unidadeResponsavelFromRow(check(data, error, "adicionarResponsavel"));
}
export async function removerResponsavel(id: string): Promise<void> {
  const { error } = await supabaseBrowser()
    .from("unidade_responsaveis")
    .delete()
    .eq("id", id);
  if (error) throw new Error(`removerResponsavel: ${error.message}`);
}

// ---------------------------------------------------------------------
// Permissões por pessoa (migrations 0020 e 0023)
// ---------------------------------------------------------------------
export async function listarPermissoes(): Promise<PermissaoUsuario[]> {
  const { data, error } = await todasAsLinhas((de, ate) =>
    supabaseBrowser().from("permissoes_usuario").select("*").order("id").range(de, ate),
  );
  return check(data, error, "listarPermissoes").map((r) => ({
    id: r.id,
    profileId: r.profile_id,
    permissao: chavePermissao(r.permissao),
    concedidaPor: r.concedida_por,
    secretariaId: r.secretaria_id,
    superintendenciaId: r.superintendencia_id,
    pacoteId: r.pacote_id ?? null,
    criadoEm: r.criado_em,
  }));
}

/** Liga/desliga uma permissão (autor e unidade são gravados pelo banco). */
export async function definirPermissao(
  profileId: string,
  permissao: string,
  ativo: boolean,
): Promise<void> {
  const tabela = supabaseBrowser().from("permissoes_usuario");
  const { error } = ativo
    ? await tabela.insert({ profile_id: profileId, permissao: chavePermissao(permissao) })
    : await tabela
        .delete()
        .eq("profile_id", profileId)
        .in("permissao", formasDaChave(permissao));
  if (error) throw new Error(`definirPermissao: ${error.message}`);
}

export async function definirFrotaGeral(
  profileId: string,
  ativo: boolean,
): Promise<void> {
  return definirPermissao(profileId, FROTA_GERAL, ativo);
}

/** Histórico de concessões/remoções de uma pessoa (mais recentes primeiro). */
export async function listarHistoricoPermissoes(
  profileId: string,
): Promise<PermissaoHistorico[]> {
  const { data, error } = await supabaseBrowser()
    .from("permissoes_historico")
    .select("*")
    .eq("profile_id", profileId)
    .order("em", { ascending: false })
    .limit(200);
  return check(data, error, "listarHistoricoPermissoes").map((r) => ({
    id: r.id,
    profileId: r.profile_id,
    permissao: chavePermissao(r.permissao),
    acao: r.acao,
    motivo: r.motivo,
    feitoPor: r.feito_por,
    concedidaPor: r.concedida_por,
    em: r.em,
  }));
}

// ---------------------------------------------------------------------
// Funções
// ---------------------------------------------------------------------
export async function listarFuncoes(): Promise<Funcao[]> {
  const { data, error } = await supabaseBrowser()
    .from("funcoes")
    .select("*")
    .order("hierarquia");
  return check(data, error, "listarFuncoes").map(funcaoFromRow);
}
export async function upsertFuncoes(funcoes: Funcao[]): Promise<void> {
  if (funcoes.length === 0) return;
  const { error } = await supabaseBrowser()
    .from("funcoes")
    .upsert(funcoes.map(funcaoToRow));
  if (error) throw new Error(`upsertFuncoes: ${error.message}`);
}
export async function removerFuncao(id: string): Promise<void> {
  const { error } = await supabaseBrowser().from("funcoes").delete().eq("id", id);
  if (error) throw new Error(`removerFuncao: ${error.message}`);
}

// ---------------------------------------------------------------------
// Usuários (profiles)
// ---------------------------------------------------------------------
export async function listarUsuarios(): Promise<Usuario[]> {
  // Lê pela view `usuarios_visiveis` (migration 0010): mesma visibilidade de
  // linhas da RLS de profiles, mas com CPF/MASP mascarados para quem não é
  // dono/master/gestor da secretaria. A escrita continua direto em `profiles`.
  const { data, error } = await todasAsLinhas((de, ate) =>
    supabaseBrowser()
      .from("usuarios_visiveis")
      .select("*")
      .order("nome")
      .order("id")
      .range(de, ate),
  );
  return check(data, error, "listarUsuarios").map(usuarioFromRow);
}

/**
 * Contato básico (nome, cargo, telefone, foto, órgão) de quem está nas reservas
 * que o usuário enxerga, inclusive de outras secretarias (migration 0018).
 * Sem CPF, MASP, e-mail nem CNH.
 */
/**
 * Motoristas de TODAS as secretarias, para quem tem a gestão da frota geral
 * (migration 0021). Só contato e CNH — sem CPF, MASP nem e-mail. Para os
 * demais a função devolve vazio.
 */
export async function listarMotoristasFrotaGeral(): Promise<Usuario[]> {
  const { data, error } = await supabaseBrowser().rpc("motoristas_frota_geral");
  if (error) throw new Error(`listarMotoristasFrotaGeral: ${error.message}`);
  return (data ?? []).map((r) => ({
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
    telefone: r.telefone ?? "",
    fotoUrl: r.foto_url ?? undefined,
    cnhCategoria: (r.cnh_categoria as Usuario["cnhCategoria"]) ?? undefined,
    cnhValidade: r.cnh_validade ?? undefined,
    authUserId: null,
  }));
}

/**
 * Pessoas de TODAS as secretarias, para a Equipe da frota geral (migration
 * 0024). Só consulta: contato, unidade e CNH, sem CPF, MASP nem e-mail. Para
 * os demais a função devolve vazio.
 */
export async function listarPessoasFrotaGeral(): Promise<Usuario[]> {
  const { data, error } = await supabaseBrowser().rpc("pessoas_frota_geral");
  if (error) throw new Error(`listarPessoasFrotaGeral: ${error.message}`);
  return (data ?? []).map((r) => ({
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
    telefone: r.telefone ?? "",
    fotoUrl: r.foto_url ?? undefined,
    cnhCategoria: (r.cnh_categoria as Usuario["cnhCategoria"]) ?? undefined,
    cnhValidade: r.cnh_validade ?? undefined,
    authUserId: null,
    ativo: r.ativo,
  }));
}

export async function listarContatosReservas(): Promise<Usuario[]> {
  const { data, error } = await supabaseBrowser().rpc("contatos_reservas");
  if (error) throw new Error(`listarContatosReservas: ${error.message}`);
  return (data ?? []).map((r) => ({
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
    telefone: r.telefone ?? "",
    fotoUrl: r.foto_url ?? undefined,
    authUserId: null,
  }));
}
export async function upsertUsuario(u: Usuario): Promise<void> {
  const { error } = await supabaseBrowser().from("profiles").upsert(usuarioToRow(u));
  if (error) throw new Error(`upsertUsuario: ${error.message}`);
}
export async function removerUsuario(id: string): Promise<void> {
  const { error } = await supabaseBrowser().from("profiles").delete().eq("id", id);
  if (error) throw new Error(`removerUsuario: ${error.message}`);
}

// ---------------------------------------------------------------------
// Veículos
// ---------------------------------------------------------------------
export async function listarVeiculos(): Promise<Veiculo[]> {
  const { data, error } = await supabaseBrowser()
    .from("veiculos")
    .select("*")
    .order("modelo");
  return check(data, error, "listarVeiculos").map(veiculoFromRow);
}
export async function upsertVeiculo(v: Veiculo): Promise<void> {
  const { error } = await supabaseBrowser().from("veiculos").upsert(veiculoToRow(v));
  if (error) throw new Error(`upsertVeiculo: ${error.message}`);
}
export async function removerVeiculo(id: string): Promise<void> {
  const { error } = await supabaseBrowser().from("veiculos").delete().eq("id", id);
  if (error) throw new Error(`removerVeiculo: ${error.message}`);
}

// ---------------------------------------------------------------------
// Agendamentos
// ---------------------------------------------------------------------
export async function listarAgendamentos(): Promise<Agendamento[]> {
  const { data, error } = await todasAsLinhas((de, ate) =>
    supabaseBrowser()
      .from("agendamentos")
      .select("*")
      .order("inicio")
      .order("id")
      .range(de, ate),
  );
  return check(data, error, "listarAgendamentos").map(agendamentoFromRow);
}
/**
 * Só as reservas que tocam o dia (AAAA-MM-DD, em Lavras) e as viagens em
 * andamento (mesmo atrasadas). Para a TV, que relê a cada minuto.
 */
export async function listarAgendamentosDoDia(dia: string): Promise<Agendamento[]> {
  const de = `${dia}T00:00:00-03:00`;
  const ate = `${dia}T23:59:59-03:00`;
  const { data, error } = await supabaseBrowser()
    .from("agendamentos")
    .select("*")
    .or(`status.eq.em_andamento,and(inicio.lte.${ate},fim.gte.${de})`)
    .order("inicio")
    .range(0, 999);
  return check(data, error, "listarAgendamentosDoDia").map(agendamentoFromRow);
}
export async function upsertAgendamento(a: Agendamento): Promise<void> {
  const { error } = await supabaseBrowser()
    .from("agendamentos")
    .upsert(agendamentoToRow(a));
  if (error) throw new Error(`upsertAgendamento: ${error.message}`);
}
export async function removerAgendamento(id: string): Promise<void> {
  const { error } = await supabaseBrowser().from("agendamentos").delete().eq("id", id);
  if (error) throw new Error(`removerAgendamento: ${error.message}`);
}
