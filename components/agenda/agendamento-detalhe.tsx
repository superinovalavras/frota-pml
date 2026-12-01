"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "./status-badge";
import { ComprovanteViagem } from "./comprovante-viagem";
import {
  formatHora,
  formatDataExtenso,
  formatTelefone,
  rotuloStatusAgendamento,
} from "@/lib/formatters";
import { useVeiculos } from "@/lib/store/veiculos-context";
import { useUsuarios } from "@/lib/store/usuarios-context";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { useAgendamentos } from "@/lib/store/agendamentos-context";
import { usePerfil } from "@/lib/perfil-context";
import type { Permissao } from "@/lib/permissoes";
import { useAcesso } from "@/lib/store/acesso-context";
import {
  proximosStatus,
  rotuloAcaoStatus,
  formatDuracao,
} from "@/lib/agendamento-utils";
import { useSuperintendencias } from "@/lib/store/superintendencias-context";
import type {
  Agendamento,
  StatusAgendamento,
  Usuario,
} from "@/lib/mock/types";
import {
  CheckInOutDialog,
  type TipoCheck,
} from "@/components/agendamentos/check-in-out-dialog";
import { useConfirmacao } from "@/components/confirmacao-provider";
import {
  NOTIFICACOES_EMAIL_ATIVAS,
  REGISTRO_PAINEL_ATIVO,
  PORTARIA_ATIVA,
} from "@/lib/flags";
import { notificarReservaConfirmada } from "@/lib/notificar-eventos";
import {
  Car,
  Clock,
  MapPin,
  User,
  Users,
  IdCard,
  Building2,
  FileText,
  Pencil,
  Trash2,
  CheckCircle2,
  Play,
  Flag,
  XCircle,
  Sun,
  UserPlus,
  Navigation,
  Gauge,
  Camera,
  Copy,
  Check,
  BadgeCheck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface Props {
  agendamento: Agendamento | null;
  onClose: () => void;
  onEditar?: (a: Agendamento) => void;
}

const ICONES_STATUS: Record<StatusAgendamento, LucideIcon> = {
  pendente: Clock,
  confirmado: CheckCircle2,
  em_andamento: Play,
  concluido: Flag,
  cancelado: XCircle,
  substituido: XCircle,
};

export function AgendamentoDetalhe({ agendamento, onClose, onEditar }: Props) {
  const { veiculos } = useVeiculos();
  const { buscarPorId: buscarUsuario } = useUsuarios();
  const { buscarPorId: buscarOrgao } = useOrgaos();
  const { buscarPorId: buscarSuperintendencia } = useSuperintendencias();
  const { alterarStatus, cancelar, remover } = useAgendamentos();
  const { usuario: usuarioAtual } = usePerfil();
  const acesso = useAcesso();
  const { confirmar } = useConfirmacao();
  const [tipoCheck, setTipoCheck] = useState<TipoCheck | null>(null);
  const [processandoCancel, setProcessandoCancel] = useState(false);
  const [comprovanteAberto, setComprovanteAberto] = useState(false);

  // Cancelar pede o motivo: a reserva fica registrada como cancelada (com
  // o motivo nas observações), em vez de sumir como no "Excluir".
  const [cancelAberto, setCancelAberto] = useState(false);
  const [motivoCancel, setMotivoCancel] = useState("");

  function aoCancelar() {
    setMotivoCancel("");
    setCancelAberto(true);
  }

  async function confirmarCancelamento() {
    if (!agendamento) return;
    const motivo = motivoCancel.trim();
    if (motivo.length < 3) return;
    setProcessandoCancel(true);
    try {
      await cancelar(agendamento.id, motivo);
      setCancelAberto(false);
      onClose();
    } catch {
      // `cancelar` já notifica via toast; o dialog permanece aberto pra
      // o usuário ver o estado atualizado depois do recarregar.
    } finally {
      setProcessandoCancel(false);
    }
  }

  if (!agendamento) return null;

  const veiculo = veiculos.find((v) => v.id === agendamento.veiculoId);
  const solicitante = buscarUsuario(agendamento.solicitanteId);
  const motorista = agendamento.motoristaId
    ? buscarUsuario(agendamento.motoristaId)
    : null;
  const orgao = solicitante ? buscarOrgao(solicitante.secretariaId) : null;
  const superintendencia =
    solicitante && solicitante.superintendenciaId
      ? buscarSuperintendencia(solicitante.superintendenciaId) ?? null
      : null;

  const inicio = new Date(agendamento.inicio);
  // Quem gere o veículo (Master, frota geral, responsável pela unidade dele)
  // pode tudo; com permissão avulsa (migration 0023), só o que ela cobre.
  const noVeiculo = (perm: Permissao) =>
    acesso.ehMaster || (!!veiculo && acesso.podeNoVeiculo(perm, veiculo));
  const podeEditarOutros = noVeiculo("reservas_editar");
  const podeAprovar = noVeiculo("reservas_aprovar");
  // Histórico (migration 0026): viagem concluída só o Master apaga; depois
  // que a viagem sai, só quem gere o veículo edita os dados (o solicitante e
  // o motorista seguem com o check-in/check-out pelas ações de status).
  const viagemJaSaiu =
    agendamento.status === "em_andamento" || agendamento.status === "concluido";
  const podeExcluirReserva =
    noVeiculo("reservas_excluir") &&
    (agendamento.status !== "concluido" || acesso.ehMaster);
  // Migration 0027: chegou o horário de saída, a reserva vira histórico de
  // quem reservou — só quem gere o veículo edita, cancela ou apaga.
  // eslint-disable-next-line react-hooks/purity
  const horarioChegou = new Date(agendamento.inicio).getTime() <= Date.now();
  const podeEditarDados =
    viagemJaSaiu || horarioChegou ? podeEditarOutros : true;
  const podeGerenciar =
    podeEditarOutros ||
    usuarioAtual.id === agendamento.solicitanteId ||
    usuarioAtual.id === agendamento.motoristaId;

  // Cancelar enquanto a viagem não começou (pendente ou confirmada): o
  // solicitante e quem edita reservas do veículo; quem só aprova, recusa as
  // pendentes. A rota /api/agendamento/cancelar aplica a mesma regra.
  const cancelavel =
    agendamento.status === "pendente" || agendamento.status === "confirmado";
  const podeCancelarPropria =
    cancelavel &&
    (podeEditarOutros ||
      (usuarioAtual.id === agendamento.solicitanteId && !horarioChegou) ||
      (podeAprovar && agendamento.status === "pendente"));

  // Comprovante para mostrar na portaria: existe quando a viagem já foi aberta
  // (em andamento = saída) ou encerrada (concluída = retorno).
  // Dormente atrás da flag PORTARIA_ATIVA (em desenvolvimento).
  const temComprovante =
    PORTARIA_ATIVA &&
    (agendamento.status === "em_andamento" ||
      agendamento.status === "concluido");

  // Solicitante e motorista podem mover o próprio fluxo, INCLUSIVE confirmar a
  // própria viagem. A RLS + o trigger guard_agendamento_status garantem a regra
  // real no banco (solicitante / motorista / gestor do veículo / master).
  const reservaDeFora =
    !!veiculo &&
    !!solicitante &&
    solicitante.secretariaId !== veiculo.secretariaId;
  const acoes = podeGerenciar
    ? proximosStatus(agendamento.status).filter((s) => {
        // Cancelar tem botão próprio (com motivo), fora desta lista.
        if (s === "cancelado") return false;
        // Carro de outra secretaria (0029): quem é de fora não confirma a
        // própria; a secretaria dona (ou o Transporte, ou o Master) aprova.
        if (s === "confirmado" && reservaDeFora && !podeAprovar) return false;
        return true;
      })
    : podeAprovar && agendamento.status === "pendente"
      ? (["confirmado"] as const).slice()
      : [];
  const passageiros = agendamento.passageiros ?? [];
  const mesmoLocal =
    !agendamento.localDevolucao ||
    agendamento.localDevolucao === agendamento.localPartida;

  async function aoExcluir() {
    if (!agendamento) return;
    const ok = await confirmar({
      titulo: `Excluir reserva "${agendamento.destino}"?`,
      mensagem: "Esta ação não pode ser desfeita.",
      destrutivo: true,
      rotuloOk: "Excluir",
    });
    if (ok) {
      remover(agendamento.id);
      onClose();
    }
  }

  return (
    <>
    <Dialog open={!!agendamento} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <DialogTitle className="text-lg">
                {agendamento.destino}
              </DialogTitle>
              <DialogDescription className="flex items-center gap-2 flex-wrap">
                {formatDataExtenso(inicio)}
                {agendamento.diaTodo && (
                  <Badge variant="secondary" className="gap-1">
                    <Sun className="size-3" />
                    Dia todo
                  </Badge>
                )}
              </DialogDescription>
            </div>
            <StatusBadge status={agendamento.status} />
          </div>
        </DialogHeader>

        <Separator />

        <div className="space-y-3 text-sm">
          <Row icon={Clock} label={agendamento.diaTodo ? "Período" : "Horário"}>
            {agendamento.diaTodo ? (
              <span>
                Dia inteiro
                <span className="text-muted-foreground"> · 24h</span>
              </span>
            ) : (
              <span>
                {formatHora(agendamento.inicio)} —{" "}
                {formatHora(agendamento.fim)}{" "}
                <span className="text-muted-foreground">
                  · {formatDuracao(agendamento.inicio, agendamento.fim)}
                </span>
              </span>
            )}
          </Row>
          <Row icon={Car} label="Veículo">
            <div className="flex items-center gap-2">
              {veiculo?.fotoUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={veiculo.fotoUrl}
                  alt=""
                  className="size-8 rounded object-cover ring-1 ring-border"
                />
              )}
              <span>
                {veiculo
                  ? `${[veiculo.marca, veiculo.modelo].filter(Boolean).join(" ")} · ${veiculo.placa}`
                  : "—"}
              </span>
            </div>
          </Row>
          <Row icon={MapPin} label="Local de partida">
            {agendamento.localPartida || (
              <span className="text-muted-foreground">—</span>
            )}
          </Row>
          {!mesmoLocal && (
            <Row icon={Navigation} label="Local de devolução">
              {agendamento.localDevolucao}
            </Row>
          )}
          <Row icon={MapPin} label="Destino">
            {agendamento.destino}
          </Row>
          <Row icon={FileText} label="Finalidade">
            {agendamento.finalidade}
          </Row>

          <Separator />

          <Row icon={User} label="Solicitante">
            {solicitante ? <PessoaInfo usuario={solicitante} /> : "—"}
          </Row>
          <Row icon={Building2} label="Órgão">
            {orgao?.nome ?? "—"}
            {superintendencia && (
              <span className="block text-xs text-muted-foreground">
                {superintendencia.nome}
              </span>
            )}
          </Row>
          <Row icon={IdCard} label="Motorista">
            {motorista ? (
              <PessoaInfo usuario={motorista} />
            ) : (
              <span className="text-muted-foreground">Não designado</span>
            )}
          </Row>

          <Separator />

          {/* Passageiros */}
          <div>
            <div className="flex items-start gap-3">
              <Users className="size-4 text-muted-foreground mt-0.5 shrink-0" />
              <div className="flex-1">
                <div className="text-xs text-muted-foreground">
                  Passageiros ({passageiros.length})
                </div>
                {passageiros.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Sem passageiros listados.
                  </p>
                ) : (
                  <ul className="mt-1 space-y-2">
                    {passageiros.map((p, i) => {
                      if (p.tipo === "usuario") {
                        const u = buscarUsuario(p.usuarioId);
                        return (
                          <li key={i} className="flex items-start gap-2">
                            <User className="size-3.5 text-muted-foreground mt-1 shrink-0" />
                            <div className="flex-1 min-w-0">
                              {u ? (
                                <PessoaInfo usuario={u} />
                              ) : (
                                <span className="text-sm text-muted-foreground">
                                  Usuário removido
                                </span>
                              )}
                            </div>
                          </li>
                        );
                      }
                      return (
                        <li key={i} className="flex items-start gap-2">
                          <UserPlus className="size-3.5 text-muted-foreground mt-1 shrink-0" />
                          <div className="flex-1 min-w-0 text-sm">
                            {p.nome}
                            <Badge
                              variant="outline"
                              className="ml-2 text-[10px]"
                            >
                              Convidado
                            </Badge>
                            {p.motivo && (
                              <span className="block text-xs text-muted-foreground">
                                {p.motivo}
                              </span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>

          {agendamento.observacoes && (
            <>
              <Separator />
              <div className="rounded-md bg-muted/50 p-3 text-sm">
                <p className="text-xs font-medium text-muted-foreground mb-1">
                  Observações
                </p>
                <p>{agendamento.observacoes}</p>
              </div>
            </>
          )}

          {(agendamento.checkinEm || agendamento.checkoutEm) && (
            <>
              <Separator />
              <div className="space-y-3">
                <p className="text-xs font-medium text-muted-foreground">
                  Registro de viagem
                </p>
                {agendamento.checkinEm && (
                  <RegistroCheck
                    titulo="Saída"
                    quando={agendamento.checkinEm}
                    km={agendamento.kmSaida}
                    fotoUrl={agendamento.fotoSaidaUrl}
                    observacoes={agendamento.obsSaida}
                  />
                )}
                {agendamento.checkoutEm && (
                  <RegistroCheck
                    titulo="Retorno"
                    quando={agendamento.checkoutEm}
                    km={agendamento.kmRetorno}
                    fotoUrl={agendamento.fotoRetornoUrl}
                    observacoes={agendamento.obsRetorno}
                    kmRodados={
                      agendamento.kmSaida !== undefined &&
                      agendamento.kmRetorno !== undefined
                        ? agendamento.kmRetorno - agendamento.kmSaida
                        : undefined
                    }
                  />
                )}
              </div>
            </>
          )}
        </div>

        {(acoes.length > 0 ||
          podeGerenciar ||
          podeCancelarPropria ||
          podeExcluirReserva) && (
          <>
            <Separator />
            <div className="flex flex-wrap gap-2">
              {temComprovante && (
                <Button
                  size="sm"
                  onClick={() => setComprovanteAberto(true)}
                  className="bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <BadgeCheck className="size-4" />
                  Mostrar na portaria
                </Button>
              )}
              {acoes.map((s) => {
                const Icon = ICONES_STATUS[s];
                const variant =
                  s === "cancelado"
                    ? "outline"
                    : s === "concluido"
                      ? "secondary"
                      : "default";
                const exigeCheck =
                  REGISTRO_PAINEL_ATIVO &&
                  (s === "em_andamento" || s === "concluido");
                return (
                  <Button
                    key={s}
                    size="sm"
                    variant={variant}
                    disabled={s === "cancelado" && processandoCancel}
                    onClick={() => {
                      if (s === "em_andamento") {
                        setTipoCheck("saida");
                      } else if (s === "concluido") {
                        setTipoCheck("retorno");
                      } else if (s === "cancelado") {
                        // Vai pelo cancelar() para aguardar a resposta do servidor
                        // e mostrar erro caso o estado já tenha mudado.
                        void aoCancelar();
                      } else {
                        alterarStatus(agendamento.id, s);
                        if (s === "confirmado") {
                          // Sino: avisa solicitante e motorista (exceto quem
                          // está confirmando).
                          notificarReservaConfirmada(
                            { ...agendamento, status: "confirmado" },
                            veiculo,
                            usuarioAtual.id,
                          );
                        }
                        onClose();
                      }
                    }}
                    className={
                      s === "cancelado"
                        ? "text-destructive hover:text-destructive"
                        : ""
                    }
                  >
                    <Icon className="size-4" />
                    {rotuloAcaoStatus(s)}
                    {exigeCheck && (
                      <Camera className="size-3.5 ml-0.5 opacity-70" />
                    )}
                  </Button>
                );
              })}
              {podeGerenciar && podeEditarDados && onEditar && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onEditar(agendamento)}
                >
                  <Pencil className="size-4" />
                  Editar
                </Button>
              )}
              {podeCancelarPropria && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={aoCancelar}
                  disabled={processandoCancel}
                  className="text-destructive border-destructive/40 hover:text-destructive"
                >
                  <XCircle className="size-4" />
                  Cancelar reserva
                </Button>
              )}
              {podeExcluirReserva && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={aoExcluir}
                  className="text-destructive hover:text-destructive ml-auto"
                >
                  <Trash2 className="size-4" />
                  Excluir
                </Button>
              )}
            </div>
            {acoes.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Reserva{" "}
                {rotuloStatusAgendamento(agendamento.status).toLowerCase()} —
                sem ações de status disponíveis.
              </p>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
    <CheckInOutDialog
      agendamento={tipoCheck ? agendamento : null}
      tipo={tipoCheck}
      onClose={() => setTipoCheck(null)}
      onConcluido={() => {
        setTipoCheck(null);
        onClose();
      }}
    />
    <ComprovanteViagem
      agendamento={comprovanteAberto ? agendamento : null}
      veiculo={veiculo}
      motorista={motorista ?? null}
      solicitante={solicitante}
      onClose={() => setComprovanteAberto(false)}
    />
    <Dialog open={cancelAberto} onOpenChange={(o) => !o && setCancelAberto(false)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Cancelar esta reserva?</DialogTitle>
          <DialogDescription>
            {NOTIFICACOES_EMAIL_ATIVAS
              ? "Solicitante, motorista e passageiros usuários serão notificados por email."
              : "Avise os envolvidos pelo telefone exibido na reserva, se necessário."}{" "}
            A reserva fica registrada como cancelada, com o motivo.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <label htmlFor="motivo-cancel" className="text-sm font-medium">
            Motivo
          </label>
          <Textarea
            id="motivo-cancel"
            value={motivoCancel}
            onChange={(e) => setMotivoCancel(e.target.value)}
            placeholder="Ex.: reunião desmarcada"
            rows={3}
          />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setCancelAberto(false)}>
            Voltar
          </Button>
          <Button
            variant="destructive"
            onClick={() => void confirmarCancelamento()}
            disabled={processandoCancel || motivoCancel.trim().length < 3}
          >
            Cancelar reserva
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}

function RegistroCheck({
  titulo,
  quando,
  km,
  fotoUrl,
  observacoes,
  kmRodados,
}: {
  titulo: string;
  quando: string;
  km?: number;
  fotoUrl?: string;
  observacoes?: string;
  kmRodados?: number;
}) {
  const dt = new Date(quando);
  const dataStr = formatDataExtenso(dt);
  const horaStr = formatHora(quando);
  return (
    <div className="rounded-md border bg-card p-3">
      <div className="flex items-start gap-3">
        {fotoUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={fotoUrl}
            alt={`Foto do painel — ${titulo.toLowerCase()}`}
            className="size-16 rounded object-cover ring-1 ring-border shrink-0"
          />
        ) : (
          <div className="size-16 rounded bg-muted flex items-center justify-center shrink-0">
            <Camera className="size-5 text-muted-foreground" />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium">{titulo}</span>
            {km !== undefined && (
              <Badge variant="secondary" className="font-mono gap-1">
                <Gauge className="size-3" />
                {km.toLocaleString("pt-BR")} km
              </Badge>
            )}
            {kmRodados !== undefined && kmRodados > 0 && (
              <Badge variant="outline" className="font-mono">
                +{kmRodados.toLocaleString("pt-BR")} km rodados
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            {dataStr} · {horaStr}
          </p>
          {observacoes && (
            <p className="text-xs text-foreground/80 mt-1.5 whitespace-pre-line">
              {observacoes}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Bloco padrão de pessoa na reserva (solicitante, motorista, passageiro):
 * nome → cargo → celular, de cima para baixo. O celular vem com botão de
 * copiar (facilita ligar a partir do computador) e o número é selecionável.
 */
function PessoaInfo({ usuario }: { usuario: Usuario }) {
  return (
    <div className="min-w-0">
      <span className="block text-sm truncate">{usuario.nome}</span>
      {usuario.cargo && (
        <span className="block text-xs text-muted-foreground truncate">
          {usuario.cargo}
        </span>
      )}
      {usuario.telefone && <TelefoneCopiavel telefone={usuario.telefone} />}
    </div>
  );
}

/** Número de telefone selecionável + botão "copiar" com confirmação visual. */
function TelefoneCopiavel({ telefone }: { telefone: string }) {
  const [copiado, setCopiado] = useState(false);
  const formatado = formatTelefone(telefone);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(formatado);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    } catch {
      // Sem permissão de clipboard: o `select-all` deixa copiar manualmente.
    }
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <span className="select-all font-medium tabular-nums">{formatado}</span>
      <button
        type="button"
        onClick={copiar}
        title="Copiar número"
        aria-label="Copiar número"
        className="inline-flex items-center gap-0.5 text-muted-foreground hover:text-primary transition-colors"
      >
        {copiado ? (
          <>
            <Check className="size-3.5 text-emerald-600" />
            <span className="text-[10px] text-emerald-600">copiado</span>
          </>
        ) : (
          <Copy className="size-3.5" />
        )}
      </button>
    </span>
  );
}

function Row({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="size-4 text-muted-foreground mt-0.5 shrink-0" />
      <div className="flex-1">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-sm">{children}</div>
      </div>
    </div>
  );
}
