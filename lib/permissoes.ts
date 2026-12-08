/**
 * Catálogo das permissões avulsas por pessoa (migration 0023).
 *
 * O responsável por uma unidade repassa parte do que ele faz a quem está
 * abaixo dele. A permissão vale para a unidade da pessoa e as de baixo.
 * "frota_geral" fica fora daqui: só o Master liga (Configurações > Acessos).
 */
export type Permissao =
  | "veiculos_editar"
  | "veiculos_compartilhar"
  | "veiculos_manutencao"
  | "veiculos_excluir"
  | "pessoas_cadastrar"
  | "pessoas_editar"
  | "pessoas_desativar"
  | "reservas_por_outro"
  | "reservas_editar"
  | "reservas_aprovar"
  | "reservas_excluir"
  | "relatorios"
  | "comunicados"
  | "portaria"
  | "unidades_editar";

export interface ItemPermissao {
  id: Permissao;
  rotulo: string;
  descricao: string;
}

export interface GrupoPermissao {
  id: string;
  rotulo: string;
  itens: ItemPermissao[];
}

export const GRUPOS_PERMISSAO: GrupoPermissao[] = [
  {
    id: "veiculos",
    rotulo: "Veículos",
    itens: [
      {
        id: "veiculos_editar",
        rotulo: "Cadastrar e editar",
        descricao: "Cadastra veículos e edita os dados dos que já existem.",
      },
      {
        id: "veiculos_compartilhar",
        rotulo: "Compartilhar",
        descricao: "Libera o uso do veículo para outras secretarias.",
      },
      {
        id: "veiculos_manutencao",
        rotulo: "Manutenção",
        descricao: "Põe em manutenção, devolve à frota e resolve defeitos relatados.",
      },
      {
        id: "veiculos_excluir",
        rotulo: "Excluir",
        descricao: "Apaga veículos do cadastro.",
      },
    ],
  },
  {
    id: "reservas",
    rotulo: "Reservas",
    itens: [
      {
        id: "reservas_por_outro",
        rotulo: "Reservar por outra pessoa",
        descricao: "Faz reservas em nome de colegas da unidade.",
      },
      {
        id: "reservas_editar",
        rotulo: "Editar e cancelar de outros",
        descricao: "Altera ou cancela reservas dos veículos da unidade.",
      },
      {
        id: "reservas_aprovar",
        rotulo: "Aprovar",
        descricao: "Aprova ou recusa reservas pendentes dos veículos da unidade.",
      },
      {
        id: "reservas_excluir",
        rotulo: "Excluir",
        descricao: "Apaga reservas dos veículos da unidade.",
      },
    ],
  },
  {
    id: "pessoas",
    rotulo: "Pessoas",
    itens: [
      {
        id: "pessoas_cadastrar",
        rotulo: "Cadastrar",
        descricao: "Cadastra colegas na unidade. Não dá função acima da própria.",
      },
      {
        id: "pessoas_editar",
        rotulo: "Editar",
        descricao: "Edita colegas da unidade. Não mexe em responsáveis nem em si mesmo.",
      },
      {
        id: "pessoas_desativar",
        rotulo: "Desativar e reativar",
        descricao: "Bloqueia o login de colegas da unidade (e libera de novo).",
      },
    ],
  },
  {
    id: "outros",
    rotulo: "Outros",
    itens: [
      {
        id: "relatorios",
        rotulo: "Ver reservas da equipe",
        descricao: "Vê as reservas da equipe da unidade (a página Relatórios é só do Master e do Transporte).",
      },
      {
        id: "comunicados",
        rotulo: "Comunicados",
        descricao: "Envia avisos à própria secretaria (e a outras, se quiser).",
      },
      {
        id: "portaria",
        rotulo: "Portaria",
        descricao: "Abre o painel da portaria com os veículos que já enxerga.",
      },
      {
        id: "unidades_editar",
        rotulo: "Editar unidades",
        descricao: "Cria e edita subdivisões abaixo da unidade. Não nomeia responsáveis.",
      },
    ],
  },
];

export const PERMISSOES: ItemPermissao[] = GRUPOS_PERMISSAO.flatMap((g) => g.itens);

export const ROTULO_PERMISSAO: Record<string, string> = {
  frota_geral: "Gestão da frota geral",
  ...Object.fromEntries(
    GRUPOS_PERMISSAO.flatMap((g) =>
      g.itens.map((i) => [i.id, `${g.rotulo}: ${i.rotulo.toLowerCase()}`]),
    ),
  ),
};

/** Atalho "Gestor da frota": tudo de veículos e de reservas. */
export const PACOTE_GESTOR_FROTA: Permissao[] = [
  "veiculos_editar",
  "veiculos_compartilhar",
  "veiculos_manutencao",
  "veiculos_excluir",
  "reservas_por_outro",
  "reservas_editar",
  "reservas_aprovar",
  "reservas_excluir",
];

export const MOTIVO_HISTORICO: Record<string, string> = {
  manual: "",
  concedente_saiu: "quem concedeu deixou de ser responsável",
  mudou_unidade: "a pessoa mudou de unidade",
  pessoa_desativada: "a pessoa foi desativada",
  unidade_removida: "a unidade foi excluída",
};

/** Linha de permissoes_usuario, no formato do app. */
export interface PermissaoUsuario {
  id: string;
  profileId: string;
  permissao: string;
  concedidaPor: string | null;
  secretariaId: string | null;
  superintendenciaId: string | null;
  criadoEm: string;
}

export interface PermissaoHistorico {
  id: string;
  profileId: string;
  permissao: string;
  acao: "concedida" | "revogada";
  motivo: string;
  feitoPor: string | null;
  concedidaPor: string | null;
  em: string;
}
