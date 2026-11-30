"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { criarSupabaseAdmin, criarSupabaseServer } from "@/lib/supabase/server";
import { usuarioToRow } from "@/lib/data/mappers";
import type { Database } from "@/lib/supabase/types";
import type { Usuario } from "@/lib/mock/types";

/**
 * Senha inicial de contas novas e do reset pelo Master. Simples e fixa por
 * decisão da operação: o Master dita por telefone/WhatsApp e avisa a pessoa
 * para trocá-la no Perfil.
 *
 * Restrição que o código não mostra: enquanto o repositório for PÚBLICO, esta
 * senha é pública — e o login aceita o "usuário" (parte antes do @, deduzível
 * do nome). Fechar o repositório é o que a tira do alcance de qualquer um.
 */
const SENHA_PADRAO = "123456";

export type ResultadoUsuario =
  | { ok: true; senhaInicial?: string }
  | { ok: false; erro: string };

type Admin = SupabaseClient<Database>;

async function exigirMaster(): Promise<
  { ok: true; admin: Admin; atorProfileId: string | null }
  | { ok: false; erro: string }
> {
  const supa = await criarSupabaseServer();
  const { data: auth } = await supa.auth.getUser();
  if (!auth.user) return { ok: false, erro: "Não autenticado." };
  const admin = criarSupabaseAdmin();
  const { data: ator } = await admin
    .from("profiles")
    .select("id, perfil")
    .eq("auth_user_id", auth.user.id)
    .maybeSingle();
  if (ator?.perfil !== "master") {
    return { ok: false, erro: "Apenas o Master pode gerenciar usuários." };
  }
  return { ok: true, admin, atorProfileId: ator.id };
}

async function acharAuthPorEmail(
  admin: Admin,
  email: string,
): Promise<string | null> {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error || !data) return null;
    const u = data.users.find((x) => x.email?.toLowerCase() === email);
    if (u) return u.id;
    if (data.users.length < 200) return null;
  }
}

/**
 * Cria/edita um usuário (perfil) pelo Master, gerenciando a CONTA DE LOGIN:
 *   - usuário novo com e-mail → cria conta no Supabase Auth (senha padrão) e
 *     grava auth_user_id (sem isso a pessoa não consegue logar);
 *   - e-mail alterado → sincroniza no Auth (senão o login continua pedindo o
 *     e-mail antigo).
 */
export async function salvarUsuarioAdmin(
  usuario: Usuario,
): Promise<ResultadoUsuario> {
  const aut = await exigirMaster();
  if (!aut.ok) return aut;
  const admin = aut.admin;

  const { data: existente } = await admin
    .from("profiles")
    .select("id, auth_user_id, email")
    .eq("id", usuario.id)
    .maybeSingle();

  let authUserId: string | null = existente?.auth_user_id ?? null;
  let senhaInicial: string | undefined;
  const email = (usuario.email ?? "").trim().toLowerCase();

  if (email) {
    if (!authUserId) {
      const achado = await acharAuthPorEmail(admin, email);
      if (achado) {
        authUserId = achado;
      } else {
        const { data, error } = await admin.auth.admin.createUser({
          email,
          password: SENHA_PADRAO,
          email_confirm: true,
          user_metadata: { nome: usuario.nome },
        });
        if (error) {
          return { ok: false, erro: `Falha ao criar o login: ${error.message}` };
        }
        authUserId = data.user.id;
        senhaInicial = SENHA_PADRAO;
      }
    } else if ((existente?.email ?? "").toLowerCase() !== email) {
      const { error } = await admin.auth.admin.updateUserById(authUserId, {
        email,
        email_confirm: true,
      });
      if (error) {
        return {
          ok: false,
          erro: `Falha ao atualizar o e-mail de login: ${error.message}`,
        };
      }
    }
  }

  const row = { ...usuarioToRow(usuario), auth_user_id: authUserId };
  const { error: errUp } = await admin.from("profiles").upsert(row);
  if (errUp) {
    return { ok: false, erro: `Falha ao salvar usuário: ${errUp.message}` };
  }

  return { ok: true, senhaInicial };
}

export type ResultadoReset =
  | { ok: true; senhaTemporaria: string }
  | { ok: false; erro: string };

/**
 * Reseta a senha de alguém pelo Master, devolvendo-a à SENHA_PADRAO.
 *
 * É o plano B do "Esqueci minha senha": atende quem não consegue abrir a
 * própria caixa de e-mail. O Master avisa a pessoa, que troca no Perfil
 * depois de entrar.
 */
export async function resetarSenhaUsuario(
  usuarioId: string,
): Promise<ResultadoReset> {
  const aut = await exigirMaster();
  if (!aut.ok) return aut;
  const { admin } = aut;

  const { data: alvo } = await admin
    .from("profiles")
    .select("auth_user_id, email")
    .eq("id", usuarioId)
    .maybeSingle();

  if (!alvo?.auth_user_id) {
    return {
      ok: false,
      erro: alvo?.email
        ? "Este usuário ainda não tem conta de login. Abra o cadastro e salve para criá-la."
        : "Este usuário não tem e-mail cadastrado, então não possui login.",
    };
  }

  const senhaTemporaria = SENHA_PADRAO;
  const { error } = await admin.auth.admin.updateUserById(alvo.auth_user_id, {
    password: senhaTemporaria,
  });
  if (error) {
    return { ok: false, erro: `Falha ao redefinir a senha: ${error.message}` };
  }

  return { ok: true, senhaTemporaria };
}

/**
 * Promove/rebaixa um usuário a Master. Grava a marca `profiles.master`
 * (migration 0020), separada da função: o banco recalcula `perfil` sozinho
 * (master → 'master'; senão, o nível da função). Trocar a função depois não
 * apaga mais o Master.
 *
 * Pode haver vários masters. Regra de segurança: o master logado NÃO pode
 * rebaixar a si mesmo (evita trancar-se fora do sistema).
 */
export async function definirMaster(
  usuarioId: string,
  ehMaster: boolean,
): Promise<{ ok: true } | { ok: false; erro: string }> {
  const aut = await exigirMaster();
  if (!aut.ok) return aut;
  const { admin, atorProfileId } = aut;

  if (!ehMaster && usuarioId === atorProfileId) {
    return {
      ok: false,
      erro: "Você não pode remover o seu próprio acesso Master.",
    };
  }

  const { data, error: errUp } = await admin
    .from("profiles")
    .update({ master: ehMaster })
    .eq("id", usuarioId)
    .select("id");
  if (errUp) {
    return { ok: false, erro: `Falha ao atualizar acesso: ${errUp.message}` };
  }
  if (!data || data.length === 0) {
    return { ok: false, erro: "Usuário não encontrado." };
  }

  return { ok: true };
}
