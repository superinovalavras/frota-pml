"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowUpFromDot, Car, MapPin, Mail, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useVeiculos } from "@/lib/store/veiculos-context";
import { useUsuarios } from "@/lib/store/usuarios-context";
import { useAgendamentos } from "@/lib/store/agendamentos-context";
import { usePerfil } from "@/lib/perfil-context";
import { useAcesso } from "@/lib/store/acesso-context";
import {
  detectarConflito,
  inputLocalParaIso,
  isoParaInputLocal,
  intervaloDiaTodo,
  dataIsoDeIso,
  podeDirigirVeiculo,
} from "@/lib/agendamento-utils";
import { formatHora, formatTelefone } from "@/lib/formatters";
import { NOTIFICACOES_EMAIL_ATIVAS } from "@/lib/flags";
import { notificarMotoristaDesignado } from "@/lib/notificar-eventos";
import type { Agendamento, Passageiro, Veiculo } from "@/lib/mock/types";
import { PassageirosSection } from "./passageiros-section";

interface Props {
  aberto: boolean;
  agendamento: Agendamento | null;
  inicialVeiculoId?: string;
  inicialInicio?: string;
  inicialFim?: string;
  onClose: () => void;
}

const SEM_VALOR = "_none";
const MOTORISTA_EU = "_eu";

export function AgendamentoForm({
  aberto,
  agendamento,
  inicialVeiculoId,
  inicialInicio,
  inicialFim,
  onClose,
}: Props) {
  const editando = agendamento !== null;
  const { veiculos } = useVeiculos();
  const {
    usuarios,
    motoristasDisponiveis,
    buscarPorId: buscarUsuario,
  } = useUsuarios();
  const { agendamentos, criar, salvar, recarregar: recarregarAgendamentos } = useAgendamentos();
  const { usuario: usuarioAtual } = usePerfil();

  const acesso = useAcesso();
  const ehMaster = usuarioAtual.perfil === "master";
  // Agenda em nome de outra pessoa: o Master (qualquer um) e quem é
  // responsável ou tem "reservar por outra pessoa" (colegas da unidade e
  // abaixo — migration 0023). Os demais agendam sempre em si mesmos.
  const solicitantesPossiveis = useMemo(
    () =>
      ehMaster
        ? usuarios
        : usuarios.filter(
            (u) =>
              u.id === usuarioAtual.id ||
              (u.ativo !== false &&
                acesso.pode("reservas_por_outro", u.secretariaId, u.superintendenciaId)),
          ),
    [ehMaster, usuarios, usuarioAtual.id, acesso],
  );
  const podeEscolherSolicitante = solicitantesPossiveis.length > 1;

  const [solicitanteId, setSolicitanteId] = useState<string>(usuarioAtual.id);
  const [veiculoId, setVeiculoId] = useState<string>("");
  const [diaTodo, setDiaTodo] = useState<boolean>(false);
  const [data, setData] = useState<string>(""); // início (diaTodo)
  const [dataFim, setDataFim] = useState<string>(""); // fim do intervalo (diaTodo)
  const [inicio, setInicio] = useState<string>("");
  const [fim, setFim] = useState<string>("");
  const [localPartida, setLocalPartida] = useState<string>("");
  const [mesmoLocalDevolucao, setMesmoLocalDevolucao] = useState<boolean>(true);
  const [localDevolucao, setLocalDevolucao] = useState<string>("");
  const [destino, setDestino] = useState<string>("");
  const [finalidade, setFinalidade] = useState<string>("");
  const [motoristaId, setMotoristaId] = useState<string>(MOTORISTA_EU);
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [observacoes, setObservacoes] = useState<string>("");
  const [erro, setErro] = useState<string | null>(null);
  const [processando, setProcessando] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    if (agendamento) {
      setSolicitanteId(agendamento.solicitanteId);
      setVeiculoId(agendamento.veiculoId);
      setDiaTodo(!!agendamento.diaTodo);
      setData(dataIsoDeIso(agendamento.inicio));
      setDataFim(dataIsoDeIso(agendamento.fim));
      setInicio(isoParaInputLocal(agendamento.inicio));
      setFim(isoParaInputLocal(agendamento.fim));
      setLocalPartida(agendamento.localPartida ?? "");
      setLocalDevolucao(agendamento.localDevolucao ?? "");
      setMesmoLocalDevolucao(
        !agendamento.localDevolucao ||
          agendamento.localDevolucao === agendamento.localPartida,
      );
      setDestino(agendamento.destino);
      setFinalidade(agendamento.finalidade);
      // Resolver motoristaId inicial:
      // - null → "sem motorista designado": se o solicitante tem CNH, é "eu"; senão "_none"
      // - igual ao solicitante → "eu"
      // - outro id → próprio id
      if (agendamento.motoristaId === null) {
        setMotoristaId(usuarioAtual.cnhCategoria ? MOTORISTA_EU : SEM_VALOR);
      } else if (agendamento.motoristaId === agendamento.solicitanteId) {
        setMotoristaId(MOTORISTA_EU);
      } else {
        setMotoristaId(agendamento.motoristaId);
      }
      setPassageiros(agendamento.passageiros ?? []);
      setObservacoes(agendamento.observacoes ?? "");
    } else {
      setSolicitanteId(usuarioAtual.id);
      setVeiculoId(inicialVeiculoId ?? "");
      setDiaTodo(false);
      setData(inicialInicio ? dataIsoDeIso(inicialInicio) : "");
      setDataFim(inicialInicio ? dataIsoDeIso(inicialInicio) : "");
      setInicio(inicialInicio ?? "");
      setFim(inicialFim ?? "");
      setLocalPartida("");
      setMesmoLocalDevolucao(true);
      setLocalDevolucao("");
      setDestino("");
      setFinalidade("");
      setMotoristaId(usuarioAtual.cnhCategoria ? MOTORISTA_EU : SEM_VALOR);
      setPassageiros([]);
      setObservacoes("");
    }
    setErro(null);
  }, [
    aberto,
    agendamento,
    inicialVeiculoId,
    inicialInicio,
    inicialFim,
    usuarioAtual.id,
    usuarioAtual.cnhCategoria,
  ]);

  const solicitante = buscarUsuario(solicitanteId) ?? usuarioAtual;
  const veiculosVisiveis = useMemo(
    () =>
      acesso.visiveis(veiculos, solicitante).filter(
        // Não oferece carros em manutenção ou indisponíveis para NOVAS reservas.
        // Exceção: mantém o carro já vinculado a esta reserva (edição), senão o
        // form limparia a seleção ao editar uma reserva de um carro que ficou
        // indisponível depois.
        (v) =>
          (v.status !== "manutencao" && v.status !== "indisponivel") ||
          v.id === agendamento?.veiculoId,
      ),
    [acesso, veiculos, solicitante, agendamento?.veiculoId],
  );
  const veiculo = veiculos.find((v) => v.id === veiculoId);
  // Quem gere o veículo escolhido já cria a reserva confirmada. Sem veículo
  // escolhido ainda, o texto assume o caso de quem gere alguma unidade.
  const ehGestorOuMaster = veiculo
    ? acesso.podeNoVeiculo("reservas_aprovar", veiculo)
    : acesso.frotaGeral || acesso.temAlguma("reservas_aprovar");

  // Se o veículo selecionado deixou de ser visível (trocou solicitante), limpa
  // e avisa — para o usuário não salvar uma reserva sem veículo sem perceber.
  useEffect(() => {
    if (!aberto || !veiculoId) return;
    if (!veiculosVisiveis.some((v) => v.id === veiculoId)) {
      setVeiculoId("");
      setErro(
        "O veículo selecionado não é visível para o novo solicitante — escolha outro veículo.",
      );
    }
  }, [aberto, veiculoId, veiculosVisiveis]);

  // Calcula intervalo final em função de diaTodo
  const intervalo = useMemo(() => {
    if (diaTodo && data) {
      // Intervalo de dias: do 00:00 da data inicial ao 23:59 da data final.
      // Sem data final (ou anterior à inicial), vira um único dia.
      const dFim = dataFim && dataFim >= data ? dataFim : data;
      return {
        inicio: intervaloDiaTodo(data).inicio,
        fim: intervaloDiaTodo(dFim).fim,
      };
    }
    return {
      inicio: inputLocalParaIso(inicio),
      fim: inputLocalParaIso(fim),
    };
  }, [diaTodo, data, dataFim, inicio, fim]);

  const conflito = useMemo(() => {
    if (!veiculoId || !intervalo.inicio || !intervalo.fim) return null;
    return detectarConflito(
      agendamentos,
      veiculoId,
      intervalo.inicio,
      intervalo.fim,
      agendamento?.id,
    );
  }, [agendamentos, veiculoId, intervalo, agendamento]);

  // Quem é o solicitante da reserva conflitante (para mostrar contato e
  // calcular hierarquia).
  const conflitoSolicitante = useMemo(
    () => (conflito ? buscarUsuario(conflito.solicitanteId) ?? null : null),
    [conflito, buscarUsuario],
  );

  // Pode substituir o conflito? (Apenas criação — edição não substitui.)
  // Regras (espelham o servidor):
  //  - Master sempre pode.
  //  - Caso contrário: a nova solicitante precisa ter hierarquia ESTRITAMENTE
  //    menor (= maior prioridade) que o solicitante existente, e o usuário
  //    atual precisa ser o próprio novo solicitante OU quem gere o veículo.
  const podeSubstituir = useMemo(() => {
    if (editando) return false;
    if (!conflito || !conflitoSolicitante) return false;
    if (usuarioAtual.perfil === "master") return true;
    if (solicitante.hierarquia >= conflitoSolicitante.hierarquia) return false;
    if (usuarioAtual.id === solicitante.id) return true;
    if (veiculo && acesso.podeNoVeiculo("reservas_editar", veiculo)) return true;
    return false;
  }, [
    editando,
    conflito,
    conflitoSolicitante,
    solicitante,
    usuarioAtual,
    veiculo,
    acesso,
  ]);

  const possoMeMesmoDirigir =
    !!veiculo && podeDirigirVeiculo(solicitante, veiculo);

  // Excluir solicitante e motorista do dropdown de passageiros
  const motoristaIdReal =
    motoristaId === MOTORISTA_EU ? solicitanteId : motoristaId;
  const excluirIdsPassageiros = [solicitanteId, motoristaIdReal].filter(
    (id) => id && id !== SEM_VALOR && id !== MOTORISTA_EU,
  );

  const totalUsuariosNotificar = passageiros.filter(
    (p) => p.tipo === "usuario",
  ).length;

  type DadosBase = {
    solicitanteId: string;
    veiculoId: string;
    inicio: string;
    fim: string;
    diaTodo: boolean;
    localPartida: string;
    localDevolucao: string;
    destino: string;
    finalidade: string;
    motoristaId: string | null;
    passageiros: Passageiro[];
    observacoes: string | undefined;
  };

  function validarECalcular():
    | { ok: true; dadosBase: DadosBase }
    | { ok: false; erro: string } {
    if (!veiculoId) return { ok: false, erro: "Selecione um veículo." };
    if (diaTodo) {
      if (!data) return { ok: false, erro: "Informe a data inicial." };
      if (dataFim && dataFim < data) {
        return {
          ok: false,
          erro: "A data final não pode ser anterior à inicial.",
        };
      }
    } else {
      if (!inicio || !fim) {
        return { ok: false, erro: "Informe o horário de saída e devolução." };
      }
      if (new Date(intervalo.inicio) >= new Date(intervalo.fim)) {
        return { ok: false, erro: "A devolução deve ser posterior à saída." };
      }
    }
    if (!localPartida.trim()) return { ok: false, erro: "Informe o local de partida." };
    if (!destino.trim()) return { ok: false, erro: "Informe o destino." };
    if (!finalidade.trim()) return { ok: false, erro: "Informe a finalidade." };

    // Ocupantes = motorista (1) + passageiros. A checagem roda SEMPRE; se o
    // veículo vier sem "lugares" (dado antigo/cache), assume 5 — assim nunca
    // deixa passar mais gente do que cabe.
    const lugares =
      veiculo?.lugares && veiculo.lugares > 0 ? veiculo.lugares : 5;
    const ocupantes = passageiros.length + 1;
    if (ocupantes > lugares) {
      return {
        ok: false,
        erro: `Este veículo tem ${lugares} lugar${lugares === 1 ? "" : "es"}. Com o motorista e ${passageiros.length} passageiro${passageiros.length === 1 ? "" : "s"} são ${ocupantes} ocupantes. Reduza os passageiros ou escolha outro veículo.`,
      };
    }

    let motoristaResolvido: string | null = null;
    if (motoristaId === MOTORISTA_EU) {
      if (!solicitante.cnhCategoria) {
        return {
          ok: false,
          erro: "Solicitante sem CNH cadastrada. Selecione um motorista do pool.",
        };
      }
      motoristaResolvido = solicitante.id;
    } else if (motoristaId === SEM_VALOR) {
      return {
        ok: false,
        erro: "Selecione um motorista (sem CNH própria, é necessário designar um motorista).",
      };
    } else {
      motoristaResolvido = motoristaId;
    }

    const localDev = mesmoLocalDevolucao
      ? localPartida.trim()
      : localDevolucao.trim() || localPartida.trim();

    return {
      ok: true,
      dadosBase: {
        solicitanteId,
        veiculoId,
        inicio: intervalo.inicio,
        fim: intervalo.fim,
        diaTodo,
        localPartida: localPartida.trim(),
        localDevolucao: localDev,
        destino: destino.trim(),
        finalidade: finalidade.trim(),
        motoristaId: motoristaResolvido,
        passageiros,
        observacoes: observacoes.trim() || undefined,
      },
    };
  }

  function diffPassageirosUsuario(
    antes: Passageiro[],
    depois: Passageiro[],
  ): { adicionadosIds: string[]; removidosIds: string[] } {
    const idsAntes = new Set(
      antes
        .filter(
          (p): p is { tipo: "usuario"; usuarioId: string } =>
            p.tipo === "usuario",
        )
        .map((p) => p.usuarioId),
    );
    const idsDepois = new Set(
      depois
        .filter(
          (p): p is { tipo: "usuario"; usuarioId: string } =>
            p.tipo === "usuario",
        )
        .map((p) => p.usuarioId),
    );
    return {
      adicionadosIds: Array.from(idsDepois).filter((id) => !idsAntes.has(id)),
      removidosIds: Array.from(idsAntes).filter((id) => !idsDepois.has(id)),
    };
  }

  function dispararNotificacaoPassageiros(
    agendamentoId: string,
    adicionadosIds: string[],
    removidosIds: string[],
  ): void {
    if (adicionadosIds.length === 0 && removidosIds.length === 0) return;
    fetch("/api/agendamento/notificar-passageiros", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: agendamentoId, adicionadosIds, removidosIds }),
    }).catch((e) => console.error("Falha ao notificar passageiros", e));
  }

  async function aoSalvar() {
    setErro(null);
    const v = validarECalcular();
    if (!v.ok) {
      setErro(v.erro);
      return;
    }
    if (conflito) {
      setErro(
        `Conflito: este veículo já tem reserva "${conflito.destino}" das ${formatHora(conflito.inicio)} às ${formatHora(conflito.fim)}.`,
      );
      return;
    }

    const statusInicial = ehGestorOuMaster ? "confirmado" : "pendente";
    setProcessando(true);
    try {
      let agendamentoIdSalvo: string;
      let statusSalvo: string;
      if (editando && agendamento) {
        agendamentoIdSalvo = agendamento.id;
        // Mesma regra do banco (migration 0026): trocou carro ou horário de
        // uma reserva confirmada e quem edita não aprova reservas desse
        // carro → ela volta a pendente.
        const mudouCarroOuHorario =
          v.dadosBase.veiculoId !== agendamento.veiculoId ||
          v.dadosBase.inicio.slice(0, 16) !== agendamento.inicio.slice(0, 16) ||
          v.dadosBase.fim.slice(0, 16) !== agendamento.fim.slice(0, 16);
        statusSalvo =
          agendamento.status === "confirmado" && mudouCarroOuHorario && !ehGestorOuMaster
            ? "pendente"
            : agendamento.status;
        await salvar({
          ...agendamento,
          ...v.dadosBase,
          status: statusSalvo as Agendamento["status"],
        });
      } else {
        const novo = await criar({ ...v.dadosBase, status: statusInicial });
        agendamentoIdSalvo = novo.id;
        statusSalvo = statusInicial;
      }

      // Notificação interna: motorista designado (novo ou trocado). Vale
      // mesmo em "pendente" — o motorista fica sabendo desde já.
      const motoristaAntes = agendamento?.motoristaId ?? null;
      if (
        v.dadosBase.motoristaId &&
        v.dadosBase.motoristaId !== v.dadosBase.solicitanteId &&
        v.dadosBase.motoristaId !== motoristaAntes
      ) {
        notificarMotoristaDesignado(
          {
            ...v.dadosBase,
            id: agendamentoIdSalvo,
            status: statusSalvo as Agendamento["status"],
            criadoEm: new Date().toISOString(),
          },
          veiculo,
          solicitante,
          usuarioAtual.id,
        );
      }

      // Só notifica passageiros se a reserva já saiu da fila de aprovação.
      // Reservas em "pendente" podem ser recusadas pelo gestor — avisar
      // passageiros antes disso gera mensagens prematuras.
      if (statusSalvo !== "pendente") {
        const { adicionadosIds, removidosIds } = diffPassageirosUsuario(
          agendamento?.passageiros ?? [],
          passageiros,
        );
        dispararNotificacaoPassageiros(
          agendamentoIdSalvo,
          adicionadosIds,
          removidosIds,
        );
      }

      onClose();
    } catch (e) {
      // criar/salvar já mostraram toast e reverteram o estado local.
      // Mantemos o dialog aberto pra o usuário corrigir/tentar de novo,
      // e exibimos o erro inline também (chamamos a atenção sem depender
      // do toast no canto da tela).
      setErro(
        e instanceof Error
          ? e.message
          : "Falha ao salvar — verifique a conexão e tente novamente.",
      );
    } finally {
      setProcessando(false);
    }
  }

  async function aoSubstituir() {
    setErro(null);
    if (!conflito) return;
    const v = validarECalcular();
    if (!v.ok) {
      setErro(v.erro);
      return;
    }
    setProcessando(true);
    try {
      const resp = await fetch("/api/agendamento/substituir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ existenteId: conflito.id, novo: v.dadosBase }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        novoId?: string;
        erro?: string;
      };
      if (!resp.ok) {
        throw new Error(json.erro ?? `HTTP ${resp.status}`);
      }
      await recarregarAgendamentos();

      // Passageiros do novo agendamento entram como "adicionados" no momento da criação.
      if (json.novoId) {
        const { adicionadosIds } = diffPassageirosUsuario([], passageiros);
        dispararNotificacaoPassageiros(json.novoId, adicionadosIds, []);
        // Motorista da nova reserva também é avisado.
        if (
          v.dadosBase.motoristaId &&
          v.dadosBase.motoristaId !== v.dadosBase.solicitanteId
        ) {
          notificarMotoristaDesignado(
            {
              ...v.dadosBase,
              id: json.novoId,
              status: "confirmado",
              criadoEm: new Date().toISOString(),
            },
            veiculo,
            solicitante,
            usuarioAtual.id,
          );
        }
      }

      onClose();
    } catch (e) {
      setErro(
        e instanceof Error ? e.message : "Falha ao substituir a reserva.",
      );
    } finally {
      setProcessando(false);
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {editando ? "Editar agendamento" : "Novo agendamento"}
          </DialogTitle>
          <DialogDescription>
            {editando
              ? "Edite os detalhes da reserva."
              : ehGestorOuMaster
                ? "A reserva será criada já confirmada."
                : veiculo && veiculo.secretariaId !== solicitante.secretariaId
                  ? "Este veículo é de outra secretaria: a reserva fica pendente até a secretaria dona aprovar."
                  : "A reserva fica pendente. Você mesmo pode confirmá-la depois, na própria reserva."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          {podeEscolherSolicitante && (
            <div className="space-y-2 md:col-span-2">
              <Label>Solicitante</Label>
              <Select value={solicitanteId} onValueChange={setSolicitanteId}>
                <SelectTrigger className="w-full h-auto">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {solicitantesPossiveis.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.nome}
                      {u.cargo ? ` · ${u.cargo}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Veículo com foto */}
          <div className="space-y-2 md:col-span-2">
            <Label>
              Veículo <span className="text-destructive">*</span>
            </Label>
            <Select
              value={veiculoId}
              onValueChange={(v) => {
                setVeiculoId(v);
                setErro(null);
              }}
            >
              <SelectTrigger className="w-full h-auto py-2">
                <SelectValue placeholder="Selecionar veículo..." />
              </SelectTrigger>
              <SelectContent>
                {veiculosVisiveis.length === 0 ? (
                  <SelectItem value={SEM_VALOR} disabled>
                    Nenhum veículo visível para este solicitante
                  </SelectItem>
                ) : (
                  veiculosVisiveis.map((v) => (
                    <SelectItem key={v.id} value={v.id} className="py-2">
                      <VeiculoOption veiculo={v} />
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          {/* Switch dia todo */}
          <div className="md:col-span-2 flex items-center justify-between rounded-md border p-3 bg-muted/20">
            <div>
              <Label htmlFor="af-diatodo" className="cursor-pointer">
                Dia todo
              </Label>
              <p className="text-xs text-muted-foreground">
                Ocupa o(s) dia(s) inteiro(s). Escolha uma data ou um intervalo.
              </p>
            </div>
            <Switch
              id="af-diatodo"
              checked={diaTodo}
              onCheckedChange={(v) => {
                setDiaTodo(v);
                if (v && !data && inicio) {
                  // ao ligar dia todo, herda a data do horário de início
                  const d = dataIsoDeIso(inputLocalParaIso(inicio));
                  setData(d);
                  if (!dataFim) setDataFim(d);
                }
              }}
            />
          </div>

          {/* Datas/horas */}
          {diaTodo ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="af-data">Data inicial</Label>
                <Input
                  id="af-data"
                  type="date"
                  value={data}
                  max={dataFim || undefined}
                  onChange={(e) => {
                    const v = e.target.value;
                    setData(v);
                    // mantém o fim coerente: se estiver vazio ou antes do início
                    if (!dataFim || (v && dataFim < v)) setDataFim(v);
                    setErro(null);
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="af-data-fim">Data final</Label>
                <Input
                  id="af-data-fim"
                  type="date"
                  value={dataFim}
                  min={data || undefined}
                  onChange={(e) => {
                    setDataFim(e.target.value);
                    setErro(null);
                  }}
                />
                <p className="text-[11px] text-muted-foreground">
                  Igual à inicial = um dia só. Depois = reserva de vários dias.
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="af-inicio">Saída (retirada do veículo)</Label>
                <Input
                  id="af-inicio"
                  type="datetime-local"
                  step={300}
                  value={inicio}
                  onChange={(e) => {
                    setInicio(e.target.value);
                    setErro(null);
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="af-fim">Devolução do veículo</Label>
                <Input
                  id="af-fim"
                  type="datetime-local"
                  step={300}
                  value={fim}
                  onChange={(e) => {
                    setFim(e.target.value);
                    setErro(null);
                  }}
                />
              </div>
            </>
          )}

          {conflito && (
            <div
              className={
                podeSubstituir
                  ? "md:col-span-2 flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30 p-3 text-sm"
                  : "md:col-span-2 flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"
              }
            >
              <AlertTriangle
                className={
                  podeSubstituir
                    ? "size-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5"
                    : "size-4 text-destructive shrink-0 mt-0.5"
                }
              />
              <div className="flex-1 min-w-0">
                <p
                  className={
                    podeSubstituir
                      ? "font-medium text-amber-900 dark:text-amber-100"
                      : "font-medium text-destructive"
                  }
                >
                  {podeSubstituir
                    ? "Reserva existente — pode ser substituída"
                    : "Conflito de horário"}
                </p>
                <p className="text-muted-foreground text-xs mt-0.5">
                  Reserva &quot;{conflito.destino}&quot; das{" "}
                  {formatHora(conflito.inicio)} às {formatHora(conflito.fim)}.
                </p>
                {conflitoSolicitante && (
                  <div className="mt-2 text-xs space-y-0.5">
                    <p>
                      <span className="text-muted-foreground">Solicitante: </span>
                      <span className="font-medium">{conflitoSolicitante.nome}</span>
                      {conflitoSolicitante.cargo && (
                        <span className="text-muted-foreground">
                          {" "}
                          · {conflitoSolicitante.cargo}
                        </span>
                      )}
                    </p>
                    {conflitoSolicitante.telefone && (
                      <p className="text-muted-foreground">
                        Tel: {formatTelefone(conflitoSolicitante.telefone)}
                      </p>
                    )}
                    {conflitoSolicitante.email && (
                      <p className="text-muted-foreground">
                        {conflitoSolicitante.email}
                      </p>
                    )}
                  </div>
                )}
                {podeSubstituir && (
                  <p className="mt-2 text-xs text-amber-900 dark:text-amber-100">
                    {NOTIFICACOES_EMAIL_ATIVAS
                      ? "Sua hierarquia é superior. Você pode substituir esta reserva — quem perdeu receberá um email automático explicando o motivo."
                      : "Sua hierarquia é superior. Você pode substituir esta reserva — use o telefone acima para avisar quem fez a reserva original."}
                  </p>
                )}
              </div>
            </div>
          )}

          <Separator className="md:col-span-2" />

          {/* Locais de partida e devolução */}
          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="af-partida" className="flex items-center gap-1">
              <MapPin className="size-3.5" />
              Local de partida (onde o veículo será retirado){" "}
              <span className="text-destructive">*</span>
            </Label>
            <Input
              id="af-partida"
              value={localPartida}
              onChange={(e) => {
                setLocalPartida(e.target.value);
                setErro(null);
              }}
              placeholder="Ex.: Pátio da SDES, Rua X 123"
            />
          </div>

          <div className="md:col-span-2 flex items-center justify-between rounded-md border border-dashed p-2.5 bg-muted/10">
            <Label
              htmlFor="af-mesmolocal"
              className="cursor-pointer text-sm font-normal"
            >
              Devolver no mesmo local da partida
            </Label>
            <Switch
              id="af-mesmolocal"
              checked={mesmoLocalDevolucao}
              onCheckedChange={setMesmoLocalDevolucao}
            />
          </div>

          {!mesmoLocalDevolucao && (
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="af-devolucao" className="flex items-center gap-1">
                <MapPin className="size-3.5" />
                Local de devolução
              </Label>
              <Input
                id="af-devolucao"
                value={localDevolucao}
                onChange={(e) => setLocalDevolucao(e.target.value)}
                placeholder="Ex.: Pátio da Saúde"
              />
            </div>
          )}

          <Separator className="md:col-span-2" />

          {/* Destino e finalidade */}
          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="af-destino">
              Destino <span className="text-destructive">*</span>
            </Label>
            <Input
              id="af-destino"
              value={destino}
              onChange={(e) => {
                setDestino(e.target.value);
                setErro(null);
              }}
              placeholder="Ex.: Centro Administrativo"
            />
          </div>

          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="af-finalidade">
              Finalidade <span className="text-destructive">*</span>
            </Label>
            <Input
              id="af-finalidade"
              value={finalidade}
              onChange={(e) => {
                setFinalidade(e.target.value);
                setErro(null);
              }}
              placeholder="Ex.: Reunião com SETUR"
            />
          </div>

          {/* Motorista */}
          <div className="space-y-2 md:col-span-2">
            <Label>Motorista</Label>
            <Select value={motoristaId} onValueChange={setMotoristaId}>
              <SelectTrigger className="w-full h-auto">
                <SelectValue placeholder="Selecionar..." />
              </SelectTrigger>
              <SelectContent>
                {solicitante.cnhCategoria ? (
                  <SelectItem value={MOTORISTA_EU}>
                    Próprio solicitante — CNH {solicitante.cnhCategoria}
                  </SelectItem>
                ) : (
                  <SelectItem value={SEM_VALOR} disabled>
                    Sem CNH própria — escolha um motorista
                  </SelectItem>
                )}
                {motoristasDisponiveis
                  .filter((m) => m.id !== solicitanteId)
                  // Migration 0026: motorista da secretaria do solicitante
                  // ou da dona do carro (Master e frota geral, livres).
                  .filter(
                    (m) =>
                      ehMaster ||
                      acesso.frotaGeral ||
                      m.id === motoristaId ||
                      m.secretariaId === solicitante.secretariaId ||
                      m.secretariaId === veiculo?.secretariaId,
                  )
                  .map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.nome}
                      {m.cnhCategoria ? ` · CNH ${m.cnhCategoria}` : ""}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            {motoristaId === MOTORISTA_EU &&
              veiculo &&
              !possoMeMesmoDirigir && (
                <p className="text-xs text-destructive flex items-center gap-1">
                  <AlertTriangle className="size-3" />
                  CNH {solicitante.cnhCategoria ?? "ausente"} não habilita o
                  veículo (exige {veiculo.cnhExigida}).
                </p>
              )}
          </div>

          {/* Passageiros */}
          <PassageirosSection
            passageiros={passageiros}
            setPassageiros={setPassageiros}
            excluirIds={excluirIdsPassageiros}
          />

          {/* Aviso de notificação por email — dormente junto com o pipeline */}
          {NOTIFICACOES_EMAIL_ATIVAS && totalUsuariosNotificar > 0 && (
            <div className="md:col-span-2 flex items-start gap-2 rounded-md border border-sky-200 bg-sky-50 dark:border-sky-900 dark:bg-sky-950/30 p-3 text-sm">
              <Mail className="size-4 text-sky-700 dark:text-sky-300 shrink-0 mt-0.5" />
              <div>
                <p className="text-sky-900 dark:text-sky-100 font-medium">
                  {totalUsuariosNotificar} pessoa
                  {totalUsuariosNotificar === 1 ? " do sistema receberá" : "s do sistema receberão"}{" "}
                  notificação por email
                </p>
                <p className="text-xs text-sky-800/80 dark:text-sky-200/80">
                  {editando
                    ? "Quem foi incluído ou removido desde a última versão recebe o aviso correspondente."
                    : "Cada passageiro listado recebe um email com os dados da viagem."}
                </p>
              </div>
            </div>
          )}

          <Separator className="md:col-span-2" />

          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="af-obs">Observações</Label>
            <Textarea
              id="af-obs"
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Detalhes adicionais, contatos, restrições…"
              rows={3}
            />
          </div>
        </div>

        {erro && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
            <AlertTriangle className="size-4 text-destructive shrink-0 mt-0.5" />
            <p className="text-destructive">{erro}</p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={processando}>
            Cancelar
          </Button>
          {conflito && podeSubstituir ? (
            <Button onClick={aoSubstituir} disabled={processando}>
              {processando ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Substituindo…
                </>
              ) : (
                <>
                  <ArrowUpFromDot className="size-4" />
                  Substituir reserva
                </>
              )}
            </Button>
          ) : (
            <Button
              onClick={aoSalvar}
              disabled={!!conflito || processando}
            >
              {processando ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Salvando…
                </>
              ) : editando ? (
                "Salvar alterações"
              ) : (
                "Criar reserva"
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function VeiculoOption({ veiculo: v }: { veiculo: Veiculo }) {
  const nome = [v.marca, v.modelo].filter(Boolean).join(" ") || "Sem nome";
  return (
    <span className="flex items-center gap-2.5 w-full">
      {v.fotoUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={v.fotoUrl}
          alt=""
          className="size-9 rounded-md object-cover ring-1 ring-border shrink-0"
        />
      ) : (
        <span className="size-9 rounded-md bg-muted flex items-center justify-center text-muted-foreground shrink-0">
          <Car className="size-4" />
        </span>
      )}
      <span className="flex flex-col items-start leading-tight min-w-0">
        <span className="text-sm font-medium truncate">{nome}</span>
        <span className="text-[11px] text-muted-foreground truncate">
          {v.placa} · CNH {v.cnhExigida}
          {v.lugares ? ` · ${v.lugares} lugares` : ""}
        </span>
        {v.observacoes?.trim() && (
          <span className="mt-1 flex items-start gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium leading-snug text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            <AlertTriangle className="size-3 shrink-0 mt-px" />
            <span className="whitespace-normal line-clamp-2">
              {v.observacoes}
            </span>
          </span>
        )}
      </span>
    </span>
  );
}
