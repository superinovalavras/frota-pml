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

export const MARCAS = {
  // Sem logo própria ainda: usa o escudo da Prefeitura.
  cga: {
    nome: SISTEMA.sigla,
    subtitulo: SISTEMA.instituicao,
    simbolo: "/marca/escudo-azul.png",
    titulo: `${SISTEMA.sigla} — ${SISTEMA.nome}`,
  },
  frota: {
    nome: "FROTA PML",
    subtitulo: SISTEMA.instituicao,
    simbolo: "/marca/frota-simbolo.png",
    titulo: `Frota PML · ${SISTEMA.sigla}`,
  },
  // Sem logo própria ainda: usa o escudo da Prefeitura.
  ponto: {
    nome: "PONTO PML",
    subtitulo: "Controle de horário",
    simbolo: "/marca/escudo-azul.png",
    titulo: `Ponto · ${SISTEMA.sigla}`,
  },
  // Sem logo própria ainda: usa o escudo da Prefeitura.
  consultas: {
    nome: "SALA MINEIRA",
    subtitulo: "Consultas de zoneamento",
    simbolo: "/marca/escudo-azul.png",
    titulo: `Consultas da Sala Mineira · ${SISTEMA.sigla}`,
  },
} satisfies Record<string, Marca>;

export type IdMarca = keyof typeof MARCAS;
