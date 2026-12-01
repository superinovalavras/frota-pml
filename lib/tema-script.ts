/** Chave do localStorage com a preferência de tema. */
export const CHAVE_TEMA = "frota-tema";

/**
 * Roda no <head> antes de pintar a tela, para não piscar branco em quem
 * usa o escuro. Fica fora de `lib/tema.ts` (que é "use client") para o
 * layout do servidor poder ler a string. Mantenha em sincronia com
 * `aplicarTema` em `lib/tema.ts`.
 */
export const SCRIPT_TEMA = `(function(){try{var t=localStorage.getItem("${CHAVE_TEMA}")||"sistema";var e=t==="escuro"||(t==="sistema"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",e)}catch(_){}})();`;
