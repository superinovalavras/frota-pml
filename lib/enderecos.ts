/**
 * Endereços da CGA. É um app só (um deploy, um banco), com um endereço
 * por ferramenta: quem entra pelo link do Ponto cai no Ponto, pelo da
 * Frota cai na Frota, e assim por diante. Ferramenta nova: uma linha aqui
 * e o endereço em Vercel › Settings › Domains.
 *
 * Endereços: cga.lvrs.com.br (Início), frota.cga.lvrs.com.br,
 * ponto.cga.lvrs.com.br, consultas.cga.lvrs.com.br… Neles o login vale para todos (cookie no domínio
 * .cga.lvrs.com.br), isolado dos outros sites de lvrs.com.br. Em
 * frota-pml.vercel.app e localhost fica como sempre foi.
 */

/** Domínio comum: o login feito num subdomínio vale nos outros. */
export const DOMINIO_COMUM = "cga.lvrs.com.br";

/** Primeira parte do endereço → rota de entrada. */
const ENTRADA_POR_SUBDOMINIO: Record<string, string> = {
  cga: "/inicio",
  frota: "/reservas",
  ponto: "/ponto",
  consultas: "/consultas",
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
 * Domínio do cookie de sessão: ".cga.lvrs.com.br" nele e nos subdomínios
 * (login único); nos demais, nenhum (o navegador usa o próprio endereço).
 */
export function dominioDoCookie(host: string | null | undefined): string | undefined {
  if (!host) return undefined;
  const h = semPorta(host);
  return h === DOMINIO_COMUM || h.endsWith(`.${DOMINIO_COMUM}`)
    ? `.${DOMINIO_COMUM}`
    : undefined;
}

/** Começo do endereço de cada app dentro de cga.lvrs.com.br. */
const PREFIXO_DO_APP: Record<string, string> = {
  cga: "",
  frota: "frota.",
  ponto: "ponto.",
  consultas: "consultas.",
};

/**
 * Link para uma tela de um app. Nos endereços *.cga.lvrs.com.br, leva ao
 * endereço do próprio app (o link copiado abre sempre o app certo; o login
 * vale em todos). Nos demais (frota-pml.vercel.app, localhost), fica no
 * mesmo endereço.
 */
export function urlDoApp(
  app: string,
  href: string,
  hostAtual: string | null | undefined,
): string {
  if (!hostAtual || !dominioDoCookie(hostAtual)) return href;
  const destino = `${PREFIXO_DO_APP[app] ?? ""}${DOMINIO_COMUM}`;
  if (semPorta(hostAtual) === destino) return href;
  return `https://${destino}${href}`;
}
