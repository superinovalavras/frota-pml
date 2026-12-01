export type Perfil =
  | "master"
  | "gestor"
  | "servidor"
  | "motorista"
  | "portaria";

/** Nível de acesso técnico no sistema (independente de hierarquia organizacional) */
export type NivelAcesso = "master" | "gestor" | "servidor" | "portaria";

export type StatusVeiculo =
  | "disponivel"
  | "em_uso"
  | "manutencao"
  | "indisponivel";

export type StatusAgendamento =
  | "pendente"
  | "confirmado"
  | "em_andamento"
  | "concluido"
  | "cancelado"
  | "substituido";

export type CategoriaCNH = "A" | "B" | "C" | "D" | "E" | "AB" | "AC" | "AD" | "AE";

export interface Secretaria {
  id: string;
  nome: string;
  sigla: string;
}

export type TipoSubdivisao =
  | "subsecretaria"
  | "superintendencia"
  | "diretoria"
  | "setor"
  | "outro";

/**
 * Subdivisão de uma secretaria, em qualquer nível da árvore (subsecretaria,
 * superintendência, diretoria, setor...). O nome do tipo ficou por histórico.
 */
export interface Superintendencia {
  id: string;
  nome: string;
  sigla: string;
  secretariaId: string;
  /** Subdivisão de cima; null = direto abaixo do secretário. */
  parentId: string | null;
  tipo: TipoSubdivisao;
}

/** Gestor de uma unidade. Gere a unidade e tudo abaixo dela. */
export interface UnidadeResponsavel {
  id: string;
  secretariaId: string;
  /** null = responsável pela secretaria inteira. */
  superintendenciaId: string | null;
  profileId: string;
  nomeadoPor: string | null;
}

/**
 * Função organizacional. Define a hierarquia (prioridade) e o nível de acesso
 * técnico do usuário. Funções de sistema (Master e Motorista) não podem ser
 * excluídas, mas podem ser renomeadas e reordenadas.
 */
export interface Funcao {
  id: string;
  nome: string;
  /** Menor número = maior prioridade na hierarquia (1 = topo) */
  hierarquia: number;
  nivelAcesso: NivelAcesso;
  /** Funções de sistema não podem ser excluídas */
  sistema?: boolean;
  /** Usuários com esta função entram automaticamente no pool de motoristas */
  ehMotorista?: boolean;
  /** Indica que esta é a função Master única */
  ehMaster?: boolean;
}

export interface Usuario {
  id: string;
  /** Nome completo */
  nome: string;
  cpf: string;
  masp: string;
  /** Email institucional */
  email: string;
  /** Cargo (texto livre) — ex.: "Auditor Fiscal Municipal" */
  cargo: string;
  /** Referência à Função (hierarquia + nivelAcesso) */
  funcaoId: string;
  /** Derivado de funcao.nivelAcesso — mantido para compat de visibilidade */
  perfil: Perfil;
  /** Derivado de funcao.hierarquia — mantido para compat */
  hierarquia: number;
  /** Órgão da prefeitura (lotação principal) */
  secretariaId: string;
  /** null para gestor que responde pela secretaria inteira ou para Master */
  superintendenciaId: string | null;
  telefone: string;
  /** Categoria da CNH — opcional. Se ausente, usuário não pode dirigir. */
  cnhCategoria?: CategoriaCNH;
  cnhNumero?: string;
  /** ISO date (YYYY-MM-DD) */
  cnhValidade?: string;
  /** URL ou caminho da foto de perfil (ex.: "/servidores/fulano.jpg"). */
  fotoUrl?: string;
  /** Vínculo (1:1) com o usuário de autenticação do Supabase. null até o 1º login. */
  authUserId?: string | null;
  /** false = desativado, não loga (migration 0023). Ausente = ativo. */
  ativo?: boolean;
}

export type NivelComunicado = "informativo" | "importante" | "urgente";
export type PublicoComunicado = "todos" | "secretarias";

/** Comunicado geral (aviso que abre num modal ao entrar no site). */
export interface Comunicado {
  id: string;
  titulo: string;
  /** Markdown leve: **negrito** e quebras de linha. */
  mensagem: string;
  nivel: NivelComunicado;
  publicoAlvo: PublicoComunicado;
  /** Ids de secretarias-alvo quando publicoAlvo === "secretarias". */
  secretarias: string[];
  /** Exige "Li e estou ciente" para dispensar. */
  exigeCiencia: boolean;
  /** ISO — começa a aparecer a partir daqui. */
  inicioEm: string;
  /** ISO — some depois disto. */
  fimEm: string;
  ativo: boolean;
  criadoPor: string | null;
  /** Secretaria de quem enviou (migration 0023). Nula nos antigos do Master. */
  secretariaId?: string | null;
  criadoEm: string;
}

/** Registro por pessoa: dispensa e/ou ciência de um comunicado. */
export interface ComunicadoVisto {
  comunicadoId: string;
  profileId: string;
  dispensado: boolean;
  cienteEm?: string;
  vistoEm: string;
}

/** Ocorrência / defeito relatado num veículo. */
export interface RelatoVeiculo {
  id: string;
  veiculoId: string;
  autorId: string | null;
  descricao: string;
  resolvido: boolean;
  resolvidoPor: string | null;
  resolvidoEm?: string;
  criadoEm: string;
}

export interface Veiculo {
  id: string;
  placa: string;
  modelo: string;
  marca: string;
  ano: number;
  cor: string;
  cnhExigida: CategoriaCNH;
  secretariaId: string;
  /** null = frota geral da Secretaria (qualquer superintendência pode usar) */
  superintendenciaId: string | null;
  status: StatusVeiculo;
  kmAtual: number;
  /** Quantidade de lugares (motorista + passageiros). */
  lugares?: number;
  /**
   * Outras secretarias (além da dona `secretariaId`) que também podem ver e
   * reservar este veículo. A secretaria dona sempre enxerga.
   */
  secretariasVisiveis?: string[];
  observacoes?: string;
  /** Data URL ou URL externa. Em Fase 1 fica em localStorage. */
  fotoUrl?: string;
}

export interface Motorista {
  id: string;
  nome: string;
  cpf: string;
  cnh: string;
  categoriaCnh: CategoriaCNH;
  validadeCnh: string;
  telefone: string;
  secretariaId: string;
  superintendenciaId: string | null;
  ativo: boolean;
}

/**
 * Passageiro da viagem — pode ser um usuário cadastrado no sistema
 * (recebe email automaticamente quando integração estiver ativa) ou um
 * convidado externo (apenas nome + motivo).
 */
export type Passageiro =
  | { tipo: "usuario"; usuarioId: string }
  | { tipo: "convidado"; nome: string; motivo?: string };

/**
 * Janela de manutenção de um veículo — registro auditável.
 * Enquanto `encerradoEm` for null, a manutenção está ATIVA e o veículo
 * deve estar com status "manutencao".
 */
export interface Manutencao {
  id: string;
  veiculoId: string;
  motivo: string;
  /** Data prevista para retorno (YYYY-MM-DD). A manutenção é considerada
   *  ativa até o fim deste dia. `null` = sem previsão (indeterminada). */
  previsaoRetorno: string | null;
  /** Profile do master/gestor que registrou a manutenção. */
  criadoPor: string | null;
  criadoEm: string;
  /** Preenchido quando a manutenção é encerrada (veículo volta a "disponivel"). */
  encerradoEm?: string;
}

export type EmailEventoTipo =
  | "manutencao_veiculo"
  | "agendamento_cancelado"
  | "passageiro_adicionado"
  | "passageiro_removido";

export type EmailStatus = "pendente" | "enviado" | "falhou";

/**
 * Item da fila de notificações por email. Cada linha = um destinatário.
 * `payload` guarda o snapshot dos dados do evento (assim o email reflete
 * o estado no momento em que ocorreu, mesmo que registros sejam alterados).
 */
export interface EmailOutbox {
  id: string;
  tipoEvento: EmailEventoTipo;
  destinatarioEmail: string;
  destinatarioNome: string;
  destinatarioProfileId?: string | null;
  assunto: string;
  payload: Record<string, unknown>;
  corpoHtml?: string | null;
  corpoTexto?: string | null;
  status: EmailStatus;
  tentativas: number;
  erroUltimo?: string | null;
  agendamentoId?: string | null;
  veiculoId?: string | null;
  criadoEm: string;
  enviadoEm?: string | null;
}

export interface Agendamento {
  id: string;
  veiculoId: string;
  solicitanteId: string;
  motoristaId: string | null;
  /** ISO local. Quando diaTodo=true, é o início do dia (00:00). */
  inicio: string;
  /** ISO local. Quando diaTodo=true, é o fim do dia (23:59). */
  fim: string;
  /** Reserva ocupa o dia inteiro — interface esconde campos de hora */
  diaTodo?: boolean;
  /** Local de retirada do veículo */
  localPartida: string;
  /** Local onde o veículo será devolvido */
  localDevolucao: string;
  destino: string;
  finalidade: string;
  /** Lista de passageiros — usuários do sistema OU convidados externos */
  passageiros: Passageiro[];
  status: StatusAgendamento;
  observacoes?: string;
  criadoEm: string;
  /** Registro de saída do veículo (check-in da viagem). ISO timestamp. */
  checkinEm?: string;
  kmSaida?: number;
  /** Data URL JPEG da foto do painel na saída. */
  fotoSaidaUrl?: string;
  obsSaida?: string;
  /** Registro de retorno do veículo (check-out da viagem). ISO timestamp. */
  checkoutEm?: string;
  kmRetorno?: number;
  fotoRetornoUrl?: string;
  obsRetorno?: string;
}
