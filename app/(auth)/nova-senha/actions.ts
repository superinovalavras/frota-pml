"use server";

import { criarSupabaseAdmin, criarSupabaseServer } from "@/lib/supabase/server";
import {
  MARCA_TROCAR_SENHA,
  SENHA_ANTIGA_PADRAO,
} from "@/lib/auth/senha-provisoria";

export type ResultadoNovaSenha = { ok: true } | { ok: false; erro: string };

/**
 * Grava a senha nova de quem chegou pelo link de recuperação ou entrou com
 * uma senha provisória (o proxy manda para cá até a troca).
 *
 * Não pede a senha antiga de propósito: quem chegou aqui já provou identidade
 * (link no e-mail, ou acabou de logar com a provisória). Sem sessão, nada
 * acontece. Depois de gravar, tira a marca de "precisa trocar".
 */
export async function definirNovaSenha(
  nova: string,
): Promise<ResultadoNovaSenha> {
  if (nova.length < 6) {
    return { ok: false, erro: "A senha precisa ter ao menos 6 caracteres." };
  }
  if (nova === SENHA_ANTIGA_PADRAO) {
    return { ok: false, erro: "Essa senha é a antiga, igual para todos. Escolha outra." };
  }

  const supabase = await criarSupabaseServer();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    return {
      ok: false,
      erro: "Seu link expirou ou já foi usado. Peça um novo em “Esqueci minha senha”.",
    };
  }

  const { error } = await supabase.auth.updateUser({ password: nova });
  if (error) {
    return { ok: false, erro: `Não foi possível salvar: ${error.message}` };
  }
  if (data.user.app_metadata?.[MARCA_TROCAR_SENHA]) {
    const { error: errMarca } = await criarSupabaseAdmin().auth.admin.updateUserById(
      data.user.id,
      { app_metadata: { [MARCA_TROCAR_SENHA]: false } },
    );
    if (errMarca) {
      return { ok: false, erro: `Senha salva, mas falhou ao liberar o acesso: ${errMarca.message}` };
    }
  }
  return { ok: true };
}
