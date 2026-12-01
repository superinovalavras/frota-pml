import "server-only";
import { randomInt } from "node:crypto";

/**
 * Senha provisória: entregue por telefone/WhatsApp por quem cadastrou ou
 * resetou, e trocada pela pessoa no primeiro acesso (/nova-senha).
 *
 * Fácil de ditar ("ipe-cafe-4821") e diferente a cada vez: cerca de 9 milhões
 * de combinações, e ela só vale até o primeiro login.
 */
const PALAVRAS = [
  "ipe", "cafe", "serra", "lago", "ponte", "praca", "sol", "lua", "rio",
  "pedra", "trem", "vila", "mato", "flor", "barco", "milho", "areia", "chuva",
  "vento", "campo", "folha", "ninho", "fruta", "trilha", "ponto", "festa",
  "banco", "torre", "janela", "pomar",
];

export function gerarSenhaProvisoria(): string {
  const p = () => PALAVRAS[randomInt(PALAVRAS.length)];
  const numero = String(randomInt(10000)).padStart(4, "0");
  return `${p()}-${p()}-${numero}`;
}

/**
 * Senha antiga, igual para todos (usada até 12/2026). Quem ainda entra com
 * ela é levado a trocar.
 */
export const SENHA_ANTIGA_PADRAO = "123456";

export { MARCA_TROCAR_SENHA, precisaTrocarSenha } from "./marca-senha";
