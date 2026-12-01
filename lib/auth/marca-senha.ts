/**
 * Marca na conta de login que a pessoa precisa criar a própria senha. Fica em
 * app_metadata, que só o servidor (service role) altera: a pessoa não
 * consegue apagar a marca pelo navegador. Sem dependências: o proxy usa.
 */
export const MARCA_TROCAR_SENHA = "trocar_senha";

export function precisaTrocarSenha(
  user: { app_metadata?: Record<string, unknown> } | null,
): boolean {
  return user?.app_metadata?.[MARCA_TROCAR_SENHA] === true;
}
