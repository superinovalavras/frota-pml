"use server";

import { criarSupabaseAdmin, criarSupabaseServer } from "@/lib/supabase/server";
import {
  MARCA_TROCAR_SENHA,
  SENHA_ANTIGA_PADRAO,
} from "@/lib/auth/senha-provisoria";
import { resolverEmailDoIdentificador } from "@/lib/auth/identificador";

export type EstadoLogin = { erro: string } | { ok: true } | null;

/** Login: aceita usuário, e-mail, CPF ou MASP + senha. */
export async function entrar(
  _prev: EstadoLogin,
  formData: FormData,
): Promise<EstadoLogin> {
  const identificador = String(formData.get("identificador") ?? "").trim();
  const senha = String(formData.get("senha") ?? "");
  if (!identificador || !senha) {
    return { erro: "Informe o identificador e a senha." };
  }

  let email: string | null;
  try {
    const r = await resolverEmailDoIdentificador(identificador);
    email = r.email ?? null;
  } catch {
    return {
      erro: "Não foi possível validar o acesso. Tente pelo e-mail completo.",
    };
  }

  // Trava por conta (0043): 5 senhas erradas seguidas → 15 minutos parada.
  // Quem digita um identificador que não existe também conta (pelo que
  // digitou), para a trava não revelar se a conta existe.
  const chave = email ?? `id:${identificador.toLowerCase()}`;
  const admin = criarSupabaseAdmin();
  const { data: ate } = await admin.rpc("login_bloqueado_ate", { p_chave: chave });
  if (ate) return { erro: mensagemBloqueio(ate as string) };

  // Conta criada pela própria pessoa e ainda não liberada (0047): a conta
  // está bloqueada no Auth, então explica em vez de dizer "senha inválida".
  if (email) {
    const { data: pedido } = await admin
      .from("pedidos_acesso")
      .select("id")
      .eq("email", email)
      .maybeSingle();
    if (pedido) {
      return {
        erro: "Sua conta ainda está esperando liberação. Quando alguém da sua secretaria liberar, você entra com este e-mail e a sua senha.",
      };
    }
  }

  const supabase = await criarSupabaseServer();
  const { data, error } = email
    ? await supabase.auth.signInWithPassword({ email, password: senha })
    : { data: null, error: true };
  if (error || !data) {
    const { data: bloqueou } = await admin.rpc("login_registrar_erro", { p_chave: chave });
    if (bloqueou) return { erro: mensagemBloqueio(bloqueou as string) };
    return { erro: "Identificador ou senha inválidos." };
  }
  await admin.rpc("login_zerar", { p_chave: chave });

  // Ainda com a senha antiga, igual para todos: marca a conta para criar a
  // própria senha (o proxy leva para /nova-senha).
  if (senha === SENHA_ANTIGA_PADRAO && data.user) {
    await admin.auth.admin.updateUserById(data.user.id, {
      app_metadata: { [MARCA_TROCAR_SENHA]: true },
    });
  }

  // Não usamos redirect() aqui de propósito: o redirect de server action faz
  // navegação "suave" (sem recarregar), e os providers do layout raiz — que
  // montaram ANTES do login, quando a RLS devolvia tudo vazio — ficariam com
  // os dados vazios até um F5. O client faz `window.location.assign`, que
  // recarrega a página inteira já com a sessão.
  return { ok: true };
}

function mensagemBloqueio(ate: string): string {
  const min = Math.max(1, Math.ceil((new Date(ate).getTime() - Date.now()) / 60000));
  return `Muitas senhas erradas. Por segurança, o acesso ficou parado. Tente de novo em ${min} ${min === 1 ? "minuto" : "minutos"} ou peça ajuda a quem cadastra as pessoas.`;
}
