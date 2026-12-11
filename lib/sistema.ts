/**
 * Nome do sistema, da instituição e das marcas de cada ferramenta.
 * A CGA é a casa (login, Início, Configurações); cada ferramenta dentro
 * dela (a Frota, depois a Sprint…) mantém nome e visual próprios.
 * Se um dia virar produto (docs/CGA.md §9), cada instalação troca este
 * arquivo e as imagens em public/marca.
 */
export const SISTEMA = {
  sigla: "CGA",
  nome: "Central de Gestão Ágil",
  instituicao: "Prefeitura Municipal de Lavras",
  descricao:
    "Central onde os servidores da Prefeitura gerem equipes, frota e consultam leis.",
} as const;

export interface Marca {
  nome: string;
  subtitulo: string;
  /** Símbolo quadrado ou vertical, para o menu lateral. */
  simbolo: string;
  /** Título da aba do navegador quando a ferramenta está aberta. */
  titulo: string;
}

// Guia de identidade da CGA (marcas/CGA): a casa usa a sigla no escudo;
// cada ferramenta é um módulo com símbolo ilustrado e nome escrito.
export const MARCAS = {
  cga: {
    nome: SISTEMA.sigla,
    subtitulo: SISTEMA.nome,
    simbolo: "/marca/cga-simbolo.svg",
    titulo: `${SISTEMA.sigla} — ${SISTEMA.nome}`,
  },
  frota: {
    nome: "Frota PML",
    subtitulo: "Agenda e uso dos veículos",
    simbolo: "/marca/frota-simbolo.svg",
    titulo: `Frota PML · ${SISTEMA.sigla}`,
  },
  ponto: {
    nome: "Ponto PML",
    subtitulo: "Registro de entrada e saída",
    simbolo: "/marca/ponto-simbolo.svg",
    titulo: `Ponto · ${SISTEMA.sigla}`,
  },
} satisfies Record<string, Marca>;

export type IdMarca = keyof typeof MARCAS;
