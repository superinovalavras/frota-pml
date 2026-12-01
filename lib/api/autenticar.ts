/**
 * Helpers de autenticação/autorização para Route Handlers.
 *
 * `obterAtor` resolve a sessão do Supabase em um perfil completo do app
 * (profile da tabela `profiles`). Usado pelas rotas server que enfileiram
 * eventos ou fazem operações privilegiadas.
 */
import "server-only";
import { criarSupabaseServer, criarSupabaseAdmin } from "@/lib/supabase/server";

export interface Ator {
  profileId: string;
  authUserId: string;
  perfil: "master" | "gestor" | "servidor" | "motorista" | "portaria";
  hierarquia: number;
  secretariaId: string;
  superintendenciaId: string | null;
  nome: string;
  cargo: string;
  email: string;
  telefone: string;
}

export type ResultadoAtor =
  | { ok: true; ator: Ator }
  | { ok: false; status: number; mensagem: string };

export async function obterAtor(): Promise<ResultadoAtor> {
  const supa = await criarSupabaseServer();
  const { data: auth } = await supa.auth.getUser();
  if (!auth.user) {
    return { ok: false, status: 401, mensagem: "Não autenticado." };
  }
  const admin = criarSupabaseAdmin();
  const { data: perfil, error } = await admin
    .from("profiles")
    .select(
      "id, nome, cargo, email, telefone, perfil, hierarquia, secretaria_id, superintendencia_id, ativo",
    )
    .eq("auth_user_id", auth.user.id)
    .maybeSingle();
  if (error || !perfil) {
    return { ok: false, status: 403, mensagem: "Perfil não encontrado." };
  }
  // Desativada (0023/0028): o login já fica bloqueado, mas a rota confere
  // de novo caso o bloqueio no Auth não tenha sido aplicado.
  if (perfil.ativo === false) {
    return { ok: false, status: 403, mensagem: "Cadastro desativado." };
  }
  return {
    ok: true,
    ator: {
      profileId: perfil.id,
      authUserId: auth.user.id,
      perfil: perfil.perfil,
      hierarquia: perfil.hierarquia,
      secretariaId: perfil.secretaria_id,
      superintendenciaId: perfil.superintendencia_id,
      nome: perfil.nome ?? "",
      cargo: perfil.cargo ?? "",
      email: perfil.email ?? "",
      telefone: perfil.telefone ?? "",
    },
  };
}

/**
 * A pessoa gere este veículo? Master, "Gestão da frota geral" ou responsável
 * pela unidade do veículo (ou alguma acima dela) — regra do banco (0020).
 * Falha na consulta conta como "não".
 */
export async function gereVeiculo(
  profileId: string,
  veiculoId: string,
): Promise<boolean> {
  const { data, error } = await criarSupabaseAdmin().rpc("gere_veiculo_de", {
    pid: profileId,
    vid: veiculoId,
  });
  if (error) {
    console.warn("gere_veiculo_de falhou", error.message);
    return false;
  }
  return data === true;
}

/**
 * A pessoa pode `perm` neste veículo? Frota geral, responsável pela unidade
 * ou permissão avulsa (migration 0023). Falha na consulta conta como "não".
 */
export async function podeNoVeiculo(
  profileId: string,
  perm: string,
  veiculoId: string,
): Promise<boolean> {
  const { data, error } = await criarSupabaseAdmin().rpc("pode_no_veiculo_de", {
    pid: profileId,
    perm,
    vid: veiculoId,
  });
  if (error) {
    console.warn("pode_no_veiculo_de falhou", error.message);
    return false;
  }
  return data === true;
}

/** Alguma das permissões no veículo? */
export async function podeAlgumaNoVeiculo(
  profileId: string,
  perms: string[],
  veiculoId: string,
): Promise<boolean> {
  for (const p of perms) {
    if (await podeNoVeiculo(profileId, p, veiculoId)) return true;
  }
  return false;
}
