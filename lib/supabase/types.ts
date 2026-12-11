/**
 * Tipos do banco — espelham `supabase/migrations/0001_schema.sql`.
 *
 * Mantidos à mão por enquanto. Quando o schema estabilizar, dá para gerar
 * automaticamente com:  `supabase gen types typescript --linked > lib/supabase/types.gen.ts`
 *
 * Obs.: as linhas usam `type` (não `interface`) de propósito — assim casam
 * com `Record<string, unknown>`, exigido pelos tipos do supabase-js.
 */

export type PerfilDb =
  | "master"
  | "gestor"
  | "servidor"
  | "motorista"
  | "portaria";
export type NivelAcessoDb = "master" | "gestor" | "servidor" | "portaria";
export type StatusVeiculoDb =
  | "disponivel"
  | "em_uso"
  | "manutencao"
  | "indisponivel";
export type StatusAgendamentoDb =
  | "pendente"
  | "confirmado"
  | "em_andamento"
  | "concluido"
  | "cancelado"
  | "substituido";

type SecretariaRow = {
  id: string;
  nome: string;
  sigla: string;
  criado_em: string;
};

type SuperintendenciaRow = {
  id: string;
  nome: string;
  sigla: string;
  secretaria_id: string;
  /** Subdivisão de cima (migration 0019); null = direto abaixo da secretaria. */
  parent_id: string | null;
  tipo: string;
  criado_em: string;
};

type UnidadeResponsavelRow = {
  id: string;
  secretaria_id: string;
  /** null = responsável pela secretaria inteira. */
  superintendencia_id: string | null;
  profile_id: string;
  nomeado_por: string | null;
  criado_em: string;
};

/** Permissão concedida a uma pessoa (migration 0020). */
type PermissaoUsuarioRow = {
  id: string;
  profile_id: string;
  /** Catálogo em lib/permissoes.ts (migration 0023). */
  permissao: string;
  concedida_por: string | null;
  /** Unidade da pessoa na concessão (nula em frota_geral). */
  secretaria_id: string | null;
  superintendencia_id: string | null;
  /** Pacote que ligou esta permissão (migration 0031); nulo = avulsa. */
  pacote_id: string | null;
  criado_em: string;
};

/** Histórico de concessões/remoções (migration 0023), gravado por trigger. */
type PermissaoHistoricoRow = {
  id: string;
  profile_id: string;
  permissao: string;
  acao: "concedida" | "revogada";
  motivo: string;
  feito_por: string | null;
  concedida_por: string | null;
  secretaria_id: string | null;
  superintendencia_id: string | null;
  pacote_id: string | null;
  em: string;
};

/** Núcleo da CGA (migration 0031). */
type ModuloRow = {
  id: string;
  nome: string;
  descricao: string;
  icone: string;
  ordem: number;
  disponivel: boolean;
};
type SecretariaModuloRow = {
  secretaria_id: string;
  modulo_id: string;
  ligado_por: string | null;
  ligado_em: string;
};
type UnidadeModuloRow = {
  superintendencia_id: string;
  modulo_id: string;
  ligado_por: string | null;
  ligado_em: string;
};
type PermissaoCatalogoRow = {
  chave: string;
  modulo_id: string;
  area: string;
  rotulo: string;
  descricao: string;
  chave_legada: string | null;
  ordem: number;
  so_master: boolean;
};
type PacoteRow = { id: string; nome: string; descricao: string; ordem: number };
type PacotePermissaoRow = { pacote_id: string; chave: string };

// Migration 0033 — módulo Ponto.
export type TipoBatidaRow = "entrada" | "intervalo_inicio" | "intervalo_fim" | "saida";
type PontoJornadaRow = {
  profile_id: string;
  carga_min: number;
  atualizada_em: string;
  atualizada_por: string | null;
};

type PontoBatidaRow = {
  id: number;
  profile_id: string;
  secretaria_id: string;
  superintendencia_id: string | null;
  tipo: TipoBatidaRow;
  hora: string;
  dia: string;
  origem: "celular" | "computador" | "gestor";
  desfeita_em: string | null;
  incluida_por: string | null;
  motivo: string | null;
  criada_em: string;
};

// Migration 0036 — módulo Sprint (colunas e tipos: jsonb, ver lib/sprint/dominio.ts).
type SprintRow = {
  id: string;
  nome: string;
  secretaria_id: string;
  superintendencia_id: string | null;
  colunas: unknown;
  tipos: unknown;
  frentes: unknown;
  arquivada_em: string | null;
  criada_por: string | null;
  criada_em: string;
};
type SprintParticipanteRow = {
  sprint_id: string;
  profile_id: string;
  gestor: boolean;
  abre_semana: boolean;
  adicionado_por: string | null;
  adicionado_em: string;
};
type SprintSemanaRow = {
  id: string;
  sprint_id: string;
  inicio: string;
  fim: string;
  aberta_por: string | null;
  aberta_em: string;
};
type SprintTarefaRow = {
  id: string;
  sprint_id: string;
  titulo: string;
  coluna: string;
  prioridade: string | null;
  tipo: string | null;
  frente: string | null;
  responsaveis: string[];
  inicio: string | null;
  fim: string | null;
  concluido_em: string | null;
  no_historico: boolean;
  obs: string | null;
  conteudo: string | null;
  criada_por: string | null;
  criada_em: string;
  atualizada_por: string | null;
  atualizada_em: string;
  id_antigo: string | null;
};

type FuncaoRow = {
  id: string;
  nome: string;
  hierarquia: number;
  nivel_acesso: NivelAcessoDb;
  sistema: boolean;
  eh_motorista: boolean;
  eh_master: boolean;
  criado_em: string;
};

type ProfileRow = {
  id: string;
  auth_user_id: string | null;
  nome: string;
  cpf: string;
  masp: string;
  email: string;
  cargo: string;
  funcao_id: string;
  perfil: PerfilDb;
  /** Marca de Master, separada da função (migration 0020). */
  master: boolean;
  /** Desativado não loga (migration 0023). */
  ativo: boolean;
  hierarquia: number;
  secretaria_id: string;
  superintendencia_id: string | null;
  telefone: string;
  cnh_categoria: string | null;
  cnh_numero: string | null;
  cnh_validade: string | null;
  foto_url: string | null;
  criado_em: string;
};

type VeiculoRow = {
  id: string;
  placa: string;
  modelo: string;
  marca: string;
  ano: number;
  cor: string;
  cnh_exigida: string;
  secretaria_id: string;
  superintendencia_id: string | null;
  status: StatusVeiculoDb;
  km_atual: number;
  lugares: number;
  observacoes: string | null;
  foto_url: string | null;
  /** Outras secretarias (além da dona) que também veem/reservam este veículo. */
  secretarias_visiveis: string[];
  criado_em: string;
};

type ConfiguracaoRow = {
  chave: string;
  valor: unknown;
  atualizado_em: string;
};

type ManutencaoRow = {
  id: string;
  veiculo_id: string;
  motivo: string;
  previsao_retorno: string | null; // date 'YYYY-MM-DD' (null = sem previsão)
  criado_por: string | null;
  criado_em: string;
  encerrado_em: string | null;
};

export type EmailEventoTipoDb =
  | "manutencao_veiculo"
  | "agendamento_cancelado"
  | "passageiro_adicionado"
  | "passageiro_removido";

export type EmailStatusDb =
  | "pendente"
  | "enviando"
  | "enviado"
  | "falhou";

type EmailOutboxRow = {
  id: string;
  tipo_evento: EmailEventoTipoDb;
  destinatario_email: string;
  destinatario_nome: string;
  destinatario_profile_id: string | null;
  assunto: string;
  payload: unknown;
  corpo_html: string | null;
  corpo_texto: string | null;
  status: EmailStatusDb;
  tentativas: number;
  erro_ultimo: string | null;
  claimed_em: string | null;
  agendamento_id: string | null;
  veiculo_id: string | null;
  criado_em: string;
  enviado_em: string | null;
};

export type NotificacaoTipoDb =
  | "motorista_designado"
  | "reserva_confirmada"
  | "reserva_cancelada"
  | "reserva_substituida"
  | "veiculo_manutencao"
  | "veiculo_liberado"
  | "passageiro_adicionado"
  | "passageiro_removido";

type NotificacaoRow = {
  id: string;
  destinatario_id: string;
  tipo: NotificacaoTipoDb;
  titulo: string;
  mensagem: string;
  agendamento_id: string | null;
  veiculo_id: string | null;
  lida: boolean;
  criado_em: string;
};

type ComunicadoRow = {
  id: string;
  titulo: string;
  mensagem: string;
  nivel: string;
  publico_alvo: string;
  secretarias: string[];
  exige_ciencia: boolean;
  inicio_em: string;
  fim_em: string;
  ativo: boolean;
  criado_por: string | null;
  /** Secretaria de quem criou (migration 0023). */
  secretaria_id: string | null;
  criado_em: string;
};

type RelatoVeiculoRow = {
  id: string;
  veiculo_id: string;
  autor_id: string | null;
  descricao: string;
  resolvido: boolean;
  resolvido_por: string | null;
  resolvido_em: string | null;
  criado_em: string;
};

type ComunicadoVistoRow = {
  comunicado_id: string;
  profile_id: string;
  dispensado: boolean;
  ciente_em: string | null;
  visto_em: string;
};

type AgendamentoRow = {
  id: string;
  veiculo_id: string;
  solicitante_id: string;
  motorista_id: string | null;
  inicio: string;
  fim: string;
  dia_todo: boolean;
  local_partida: string;
  local_devolucao: string;
  destino: string;
  finalidade: string;
  passageiros: unknown;
  status: StatusAgendamentoDb;
  observacoes: string | null;
  checkin_em: string | null;
  km_saida: number | null;
  foto_saida_url: string | null;
  obs_saida: string | null;
  checkout_em: string | null;
  km_retorno: number | null;
  foto_retorno_url: string | null;
  obs_retorno: string | null;
  criado_em: string;
};

/** Migration 0047 — conta criada pela própria pessoa, esperando liberação. */
type PedidoAcessoRow = {
  id: string;
  auth_user_id: string;
  nome: string;
  email: string;
  cpf: string;
  masp: string;
  cargo: string;
  telefone: string | null;
  secretaria_id: string | null;
  superintendencia_id: string | null;
  mensagem: string | null;
  criado_em: string;
};

// Migration 0045 — setores de que a pessoa puxa relatório da frota.
export type RelatorioSetorRow = {
  id: string;
  profile_id: string;
  secretaria_id: string;
  superintendencia_id: string | null;
  concedida_por: string | null;
  criado_em: string;
};

type TableShape<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      secretarias: TableShape<SecretariaRow>;
      superintendencias: TableShape<SuperintendenciaRow>;
      unidade_responsaveis: TableShape<UnidadeResponsavelRow>;
      funcoes: TableShape<FuncaoRow>;
      profiles: TableShape<ProfileRow>;
      pedidos_acesso: TableShape<PedidoAcessoRow>;
      veiculos: TableShape<VeiculoRow>;
      agendamentos: TableShape<AgendamentoRow>;
      configuracoes: TableShape<ConfiguracaoRow>;
      manutencoes: TableShape<ManutencaoRow>;
      email_outbox: TableShape<EmailOutboxRow>;
      notificacoes: TableShape<NotificacaoRow>;
      comunicados: TableShape<ComunicadoRow>;
      comunicados_vistos: TableShape<ComunicadoVistoRow>;
      relatos_veiculo: TableShape<RelatoVeiculoRow>;
      permissoes_usuario: TableShape<PermissaoUsuarioRow>;
      permissoes_historico: TableShape<PermissaoHistoricoRow>;
      modulos: TableShape<ModuloRow>;
      secretaria_modulos: TableShape<SecretariaModuloRow>;
      unidade_modulos: TableShape<UnidadeModuloRow>;
      permissoes_catalogo: TableShape<PermissaoCatalogoRow>;
      pacotes: TableShape<PacoteRow>;
      pacote_permissoes: TableShape<PacotePermissaoRow>;
      ponto_batidas: TableShape<PontoBatidaRow>;
      ponto_jornadas: TableShape<PontoJornadaRow>;
      sprints: TableShape<SprintRow>;
      sprint_participantes: TableShape<SprintParticipanteRow>;
      sprint_semanas: TableShape<SprintSemanaRow>;
      sprint_tarefas: TableShape<SprintTarefaRow>;
      relatorios_setores: TableShape<RelatorioSetorRow>;
    };
    Views: {
      // View de leitura de usuários com CPF/MASP mascarados (migration 0010).
      // Mesmas colunas de profiles; só leitura.
      usuarios_visiveis: { Row: ProfileRow; Relationships: [] };
    };
    Functions: {
      novo_id: { Args: Record<string, never>; Returns: string };
      // Migrations 0031/0033 — pacotes de permissão.
      aplicar_pacote: { Args: { alvo: string; pacote: string }; Returns: number };
      retirar_pacote: { Args: { alvo: string; pacote: string }; Returns: number };
      // Migration 0033 — módulo Ponto.
      bater_ponto: {
        Args: { tipo: TipoBatidaRow; origem?: "celular" | "computador" };
        Returns: PontoBatidaRow;
      };
      desfazer_batida: { Args: Record<string, never>; Returns: PontoBatidaRow };
      ponto_meu_dia: { Args: Record<string, never>; Returns: unknown };
      // Migration 0038 — jornada por pessoa e leitura do período.
      ponto_meu_periodo: { Args: { de: string; ate: string }; Returns: unknown };
      ponto_definir_jornada: {
        Args: { pessoa: string; carga_min: number | null };
        Returns: undefined;
      };
      // Migration 0034 — Consultas da Sala Mineira.
      consultas_tabelas: { Args: Record<string, never>; Returns: unknown };
      consultas_cadastros: { Args: { p_numeros: number[] }; Returns: unknown };
      consultas_cadastros_do_cep: { Args: { p_cep: string }; Returns: unknown };
      consultas_cadastros_todos: { Args: Record<string, never>; Returns: unknown };
      consultas_trocar: {
        Args: { p_base: string; p_linhas: (string | number | boolean)[][]; p_dados_de?: string };
        Returns: number;
      };
      // Migration 0036 — módulo Sprint.
      sprint_minhas: { Args: Record<string, never>; Returns: unknown };
      sprint_posso_criar: { Args: Record<string, never>; Returns: boolean };
      sprint_pessoas: { Args: { sid: string }; Returns: unknown };
      sprint_buscar_pessoas: { Args: { termo: string; so_minha_unidade?: boolean }; Returns: unknown };
      sprint_criar: {
        Args: {
          p_nome: string;
          p_colunas: unknown;
          p_tipos: unknown;
          p_participantes: string[];
          p_inicio: string;
          p_fim: string;
        };
        Returns: string;
      };
      sprint_abrir_semana: {
        Args: { sid: string; p_inicio: string; p_fim: string; p_arquivar: boolean };
        Returns: string;
      };
      sprint_arquivar_concluidas: { Args: { sid: string }; Returns: number };
      // Migration 0020 — só para o servidor (service role).
      gere_veiculo_de: { Args: { pid: string; vid: string }; Returns: boolean };
      veiculo_visivel_de: { Args: { pid: string; vid: string }; Returns: boolean };
      eh_responsavel_de: { Args: { pid: string }; Returns: boolean };
      gere_unidade_de: {
        Args: { pid: string; sec: string; sup: string | null };
        Returns: boolean;
      };
      tem_frota_geral_de: { Args: { pid: string }; Returns: boolean };
      // Migration 0045 — resetar senha (só servidor).
      pode_resetar_senha_de: { Args: { pid: string; alvo: string }; Returns: boolean };
      // Migration 0023 — permissões avulsas (só servidor).
      pode_de: {
        Args: { pid: string; perm: string; sec: string; sup: string | null };
        Returns: boolean;
      };
      pode_no_veiculo_de: {
        Args: { pid: string; perm: string; vid: string };
        Returns: boolean;
      };
      // Migration 0021 — motoristas de todas as secretarias (frota geral).
      motoristas_frota_geral: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          nome: string;
          cargo: string | null;
          telefone: string | null;
          foto_url: string | null;
          secretaria_id: string;
          superintendencia_id: string | null;
          funcao_id: string;
          perfil: string;
          hierarquia: number;
          cnh_categoria: string | null;
          cnh_validade: string | null;
        }[];
      };
      // Migration 0024 — pessoas de todas as secretarias (frota geral).
      pessoas_frota_geral: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          nome: string;
          cargo: string | null;
          telefone: string | null;
          foto_url: string | null;
          secretaria_id: string;
          superintendencia_id: string | null;
          funcao_id: string;
          perfil: string;
          hierarquia: number;
          cnh_categoria: string | null;
          cnh_validade: string | null;
          ativo: boolean;
        }[];
      };
      login_bloqueado_ate: { Args: { p_chave: string }; Returns: string | null };
      login_registrar_erro: { Args: { p_chave: string }; Returns: string | null };
      login_zerar: { Args: { p_chave: string }; Returns: undefined };
      // Migration 0045 — relatórios da frota por setores.
      relatorio_dados: { Args: Record<string, never>; Returns: unknown };
      contatos_reservas: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          nome: string;
          cargo: string | null;
          telefone: string | null;
          foto_url: string | null;
          secretaria_id: string;
          superintendencia_id: string | null;
          funcao_id: string;
          perfil: string;
          hierarquia: number;
        }[];
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
