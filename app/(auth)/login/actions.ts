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

  let email: string;
  try {
    const r = await resolverEmailDoIdentificador(identificador);
    if (!r.email) {
      // Mesma mensagem de senha errada: não revela se o CPF/usuário existe.
      return { erro: "Identificador ou senha inválidos." };
    }
    email = r.email;
  } catch {
    return {
      erro: "Não foi possível validar o acesso. Tente pelo e-mail completo.",
    };
  }

  const supabase = await criarSupabaseServer();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: senha,
  });
  if (error) return { erro: "Identificador ou senha inválidos." };

  // Ainda com a senha antiga, igual para todos: marca a conta para criar a
  // própria senha (o proxy leva para /nova-senha).
  if (senha === SENHA_ANTIGA_PADRAO && data.user) {
    await criarSupabaseAdmin().auth.admin.updateUserById(data.user.id, {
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
