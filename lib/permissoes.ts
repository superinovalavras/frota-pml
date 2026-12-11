/**
 * Catálogo das permissões por pessoa (migrations 0023 e 0031).
 *
 * Desde a CGA (docs/CGA.md) as chaves têm prefixo de módulo
 * (`frota.veiculos_editar`, `nucleo.pessoas_cadastrar`…). O banco ainda pode
 * ter linhas com a chave antiga (até a migration 0032): quem lê passa tudo
 * por `chavePermissao()`, e quem apaga usa `formasDaChave()`.
 *
 * O responsável por uma unidade repassa parte do que ele faz a quem está
 * abaixo dele. A permissão vale para a unidade da pessoa e as de baixo.
 * "frota.geral" fica fora dos grupos: só o Master liga (Configurações > Acessos).
 * Este catálogo espelha a tabela permissoes_catalogo (0031).
 */
export type Permissao =
  | "frota.veiculos_editar"
  | "frota.veiculos_compartilhar"
  | "frota.veiculos_manutencao"
  | "frota.veiculos_excluir"
  | "nucleo.pessoas_cadastrar"
  | "nucleo.pessoas_editar"
  | "nucleo.pessoas_desativar"
  | "nucleo.senha_resetar"
  | "frota.reservas_por_outro"
  | "frota.reservas_editar"
  | "frota.reservas_aprovar"
  | "frota.reservas_excluir"
  | "frota.relatorios"
  | "nucleo.comunicados"
  | "frota.portaria"
  | "nucleo.unidades_editar"
  | "nucleo.permissoes_conceder"
  | "frota.motorista"
  | "sprint.gerir"
  | "sprint.ver_secretaria"
  | "diario.consultar"
  | "consultas.atualizar"
  | "ponto.configurar"
  | "ponto.aprovar"
  | "ponto.relatorios";

export const FROTA_GERAL = "frota.geral";

/** Chave antiga (até a 0032) → chave nova. */
const LEGADAS: Record<string, string> = {
  frota_geral: FROTA_GERAL,
  veiculos_editar: "frota.veiculos_editar",
  veiculos_compartilhar: "frota.veiculos_compartilhar",
  veiculos_manutencao: "frota.veiculos_manutencao",
  veiculos_excluir: "frota.veiculos_excluir",
  pessoas_cadastrar: "nucleo.pessoas_cadastrar",
  pessoas_editar: "nucleo.pessoas_editar",
  pessoas_desativar: "nucleo.pessoas_desativar",
  reservas_por_outro: "frota.reservas_por_outro",
  reservas_editar: "frota.reservas_editar",
  reservas_aprovar: "frota.reservas_aprovar",
  reservas_excluir: "frota.reservas_excluir",
  relatorios: "frota.relatorios",
  comunicados: "nucleo.comunicados",
  portaria: "frota.portaria",
  unidades_editar: "nucleo.unidades_editar",
};

/** Chave nova a partir da antiga ou da nova. */
export function chavePermissao(chave: string): string {
  return LEGADAS[chave] ?? chave;
}

/** A chave nova e, se houver, a antiga (para apagar linhas de qualquer época). */
export function formasDaChave(chave: string): string[] {
  const nova = chavePermissao(chave);
  const antigas = Object.keys(LEGADAS).filter((k) => LEGADAS[k] === nova);
  return [nova, ...antigas];
}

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
        id: "frota.veiculos_editar",
        rotulo: "Cadastrar e editar",
        descricao: "Cadastra veículos e edita os dados dos que já existem.",
      },
      {
        id: "frota.veiculos_compartilhar",
        rotulo: "Compartilhar",
        descricao: "Libera o uso do veículo para outras secretarias.",
      },
      {
        id: "frota.veiculos_manutencao",
        rotulo: "Manutenção",
        descricao: "Põe em manutenção, devolve à frota e resolve defeitos relatados.",
      },
      {
        id: "frota.veiculos_excluir",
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
        id: "frota.reservas_por_outro",
        rotulo: "Reservar por outra pessoa",
        descricao: "Faz reservas em nome de colegas da unidade.",
      },
      {
        id: "frota.reservas_editar",
        rotulo: "Editar e cancelar de outros",
        descricao: "Altera ou cancela reservas dos veículos da unidade.",
      },
      {
        id: "frota.reservas_aprovar",
        rotulo: "Aprovar",
        descricao: "Aprova ou recusa reservas pendentes dos veículos da unidade.",
      },
      {
        id: "frota.reservas_excluir",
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
        id: "nucleo.pessoas_cadastrar",
        rotulo: "Cadastrar",
        descricao: "Cadastra colegas na unidade. Não dá função acima da própria.",
      },
      {
        id: "nucleo.pessoas_editar",
        rotulo: "Editar",
        descricao: "Edita colegas da unidade. Não mexe em responsáveis nem em si mesmo.",
      },
      {
        id: "nucleo.pessoas_desativar",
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
        id: "frota.relatorios",
        rotulo: "Ver reservas da equipe",
        descricao: "Vê as reservas da equipe da unidade. A página Relatórios é liberada à parte, pelo Master, por setores.",
      },
      {
        id: "nucleo.comunicados",
        rotulo: "Comunicados",
        descricao: "Envia avisos à própria secretaria (e a outras, se quiser).",
      },
      {
        id: "frota.portaria",
        rotulo: "Portaria",
        descricao: "Abre o painel da portaria com os veículos que já enxerga.",
      },
      {
        id: "nucleo.unidades_editar",
        rotulo: "Editar unidades",
        descricao: "Cria e edita subdivisões abaixo da unidade. Não nomeia responsáveis.",
      },
    ],
  },
];

export const PERMISSOES: ItemPermissao[] = GRUPOS_PERMISSAO.flatMap((g) => g.itens);

export const ROTULO_PERMISSAO: Record<string, string> = {
  [FROTA_GERAL]: "Gestão da frota geral",
  "nucleo.senha_resetar": "Pessoas: resetar senha",
  "consultas.atualizar": "Consultas: atualizar as tabelas",
  ...Object.fromEntries(
    GRUPOS_PERMISSAO.flatMap((g) =>
      g.itens.map((i) => [i.id, `${g.rotulo}: ${i.rotulo.toLowerCase()}`]),
    ),
  ),
};

/** Atalho "Gestor da frota": tudo de veículos e de reservas. */
export const PACOTE_GESTOR_FROTA: Permissao[] = [
  "frota.veiculos_editar",
  "frota.veiculos_compartilhar",
  "frota.veiculos_manutencao",
  "frota.veiculos_excluir",
  "frota.reservas_por_outro",
  "frota.reservas_editar",
  "frota.reservas_aprovar",
  "frota.reservas_excluir",
];

/** Rótulo de uma chave, antiga ou nova. */
export function rotuloPermissao(chave: string): string {
  return ROTULO_PERMISSAO[chavePermissao(chave)] ?? chave;
}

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
  /** Pacote que ligou a permissão; nulo = ligada uma a uma. */
  pacoteId: string | null;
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
