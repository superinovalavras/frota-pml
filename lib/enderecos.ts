/**
 * Endereços da CGA. É um app só (um deploy, um banco), com um endereço
 * por ferramenta: quem entra pelo link do Ponto cai no Ponto, pelo da
 * Frota cai na Frota, e assim por diante. Ferramenta nova: uma linha aqui
 * e o endereço em Vercel › Settings › Domains.
 *
 * Nos subdomínios de lvrs.com.br o login vale para todos (cookie no
 * domínio .lvrs.com.br). Em frota-pml.vercel.app e localhost fica como
 * sempre foi.
 */

/** Domínio comum: o login feito num subdomínio vale nos outros. */
export const DOMINIO_COMUM = "lvrs.com.br";

/** Primeira parte do endereço → rota de entrada. */
const ENTRADA_POR_SUBDOMINIO: Record<string, string> = {
  cga: "/inicio",
  frota: "/reservas",
  ponto: "/ponto",
};

/** Rota de entrada padrão (o link da Frota que todos já usam). */
export const ENTRADA_PADRAO = "/reservas";

function semPorta(host: string): string {
  return host.split(":")[0].toLowerCase();
}

/** Para onde vai quem abre a raiz deste endereço. */
export function entradaDoEndereco(host: string | null | undefined): string {
  if (!host) return ENTRADA_PADRAO;
  const sub = semPorta(host).split(".")[0];
  return ENTRADA_POR_SUBDOMINIO[sub] ?? ENTRADA_PADRAO;
}

/**
 * Domínio do cookie de sessão: ".lvrs.com.br" nos subdomínios dele (login
 * único); nos demais, nenhum (o navegador usa o próprio endereço).
 */
export function dominioDoCookie(host: string | null | undefined): string | undefined {
  if (!host) return undefined;
  const h = semPorta(host);
  return h === DOMINIO_COMUM || h.endsWith(`.${DOMINIO_COMUM}`)
    ? `.${DOMINIO_COMUM}`
    : undefined;
}
