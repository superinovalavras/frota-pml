"use client";

import { useMemo, useState } from "react";
import { Plus, Search, Filter, Sun, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAgendamentos } from "@/lib/store/agendamentos-context";
import { useVeiculos } from "@/lib/store/veiculos-context";
import { usePerfil } from "@/lib/perfil-context";
import { useAcesso } from "@/lib/store/acesso-context";
import { useReservasParaAprovar } from "@/lib/store/reservas-pendentes";
import { formatHora, formatDataCurta } from "@/lib/formatters";
import { StatusChip } from "@/components/status-chip";
import { Placa } from "@/components/placa";
import { PageHeader } from "@/components/page-header";
import { ReguaReserva } from "@/components/reservas/regua-reserva";
import { AgendamentoForm } from "./agendamento-form";
import { AgendamentoDetalhe } from "@/components/agenda/agendamento-detalhe";
import type { Agendamento } from "@/lib/mock/types";

const STATUS_FILTROS: { valor: string; label: string }[] = [
  { valor: "todos", label: "Todos os status" },
  { valor: "pendente", label: "Pendentes" },
  { valor: "confirmado", label: "Confirmados" },
  { valor: "em_andamento", label: "Em andamento" },
  { valor: "concluido", label: "Concluídos" },
  { valor: "cancelado", label: "Cancelados" },
];

const ESCOPOS: { valor: string; label: string }[] = [
  { valor: "todos", label: "Todas as reservas" },
  { valor: "minhas", label: "Minhas reservas" },
  { valor: "como_motorista", label: "Onde sou motorista" },
];
const ESCOPO_APROVAR = { valor: "aprovar", label: "Aguardando minha aprovação" };

interface Props {
  /** Dentro da tela de Reservas: sem o título próprio. */
  embutido?: boolean;
  escopoInicial?: string;
}

export function AgendamentosScreen({ embutido, escopoInicial }: Props = {}) {
  const { agendamentos } = useAgendamentos();
  const { veiculos } = useVeiculos();
  const { usuario } = usePerfil();
  const { visiveis: visiveisPara, podeNoVeiculo } = useAcesso();
  const paraAprovar = useReservasParaAprovar();
  const escopos = paraAprovar.length > 0 || escopoInicial === "aprovar"
    ? [...ESCOPOS, ESCOPO_APROVAR]
    : ESCOPOS;

  const [criando, setCriando] = useState(false);
  const [editando, setEditando] = useState<Agendamento | null>(null);
  const [detalhe, setDetalhe] = useState<Agendamento | null>(null);
  const [filtroStatus, setFiltroStatus] = useState<string>("todos");
  const [filtroEscopo, setFiltroEscopo] = useState<string>(
    escopoInicial ?? "todos",
  );
  const [busca, setBusca] = useState<string>("");

  const veiculosVisiveis = useMemo(
    () => visiveisPara(veiculos),
    [veiculos, visiveisPara],
  );

  const filtrados = useMemo(() => {
    const idsVisiveis = new Set(veiculosVisiveis.map((v) => v.id));
    // Inclui reservas onde sou solicitante/motorista mesmo que o veículo seja
    // de outra secretaria (motorista designado para carro de outra área).
    let lista = agendamentos.filter(
      (a) =>
        idsVisiveis.has(a.veiculoId) ||
        a.solicitanteId === usuario.id ||
        a.motoristaId === usuario.id,
    );

    if (filtroStatus !== "todos") {
      lista = lista.filter((a) => a.status === filtroStatus);
    }
    if (filtroEscopo === "minhas") {
      lista = lista.filter((a) => a.solicitanteId === usuario.id);
    } else if (filtroEscopo === "como_motorista") {
      lista = lista.filter((a) => a.motoristaId === usuario.id);
    } else if (filtroEscopo === "aprovar") {
      lista = lista.filter((a) => {
        const v = veiculosVisiveis.find((x) => x.id === a.veiculoId);
        return a.status === "pendente" && !!v && podeNoVeiculo("reservas_aprovar", v);
      });
    }
    const termo = busca.trim().toLowerCase();
    if (termo) {
      lista = lista.filter((a) =>
        [a.destino, a.finalidade, a.observacoes ?? ""].some((v) =>
          v.toLowerCase().includes(termo),
        ),
      );
    }
    return lista.sort(
      (a, b) => new Date(b.inicio).getTime() - new Date(a.inicio).getTime(),
    );
  }, [
    agendamentos,
    veiculosVisiveis,
    filtroStatus,
    filtroEscopo,
    busca,
    usuario.id,
    podeNoVeiculo,
  ]);

  return (
    <div className={embutido ? "px-4 md:px-6 pb-6 pt-2 space-y-4" : "p-4 md:p-6 space-y-6"}>
      {!embutido && (
        <PageHeader
          titulo="Reservas"
          descricao="Lista de reservas. Use os filtros para achar o que procura."
          acao={
            <Button size="lg" onClick={() => setCriando(true)}>
              <Plus />
              Nova reserva
            </Button>
          }
        />
      )}

      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar destino, finalidade…"
            aria-label="Buscar reserva"
            className="h-11 sm:h-10 pl-9"
          />
        </div>
        <Select value={filtroStatus} onValueChange={setFiltroStatus}>
          <SelectTrigger className="w-[180px] !h-11 sm:!h-10" aria-label="Filtrar por situação">
            <Filter className="size-4 mr-1" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_FILTROS.map((s) => (
              <SelectItem key={s.valor} value={s.valor}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filtroEscopo} onValueChange={setFiltroEscopo}>
          <SelectTrigger className="w-[240px] !h-11 sm:!h-10" aria-label="De quem são as reservas">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {escopos.map((s) => (
              <SelectItem key={s.valor} value={s.valor}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card className="p-0 overflow-hidden">
        {filtrados.length === 0 ? (
          <div className="py-16 px-4 text-center">
            <p className="font-semibold">Nenhuma reserva encontrada.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Mude os filtros ou peça uma nova reserva.
            </p>
          </div>
        ) : (
          <ul className="divide-y">
            {filtrados.map((a) => {
              const veiculo = veiculos.find((v) => v.id === a.veiculoId);
              const inicio = new Date(a.inicio);
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => setDetalhe(a)}
                    className="flex w-full items-center gap-3 px-3 py-3 sm:px-4 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50"
                  >
                    <div className="relative flex size-14 shrink-0 flex-col items-center justify-center rounded-xl bg-primary/8 text-primary">
                      <span className="text-xs font-bold uppercase">
                        {inicio
                          .toLocaleDateString("pt-BR", { month: "short" })
                          .replace(".", "")}
                      </span>
                      <span className="text-xl font-extrabold leading-none">
                        {inicio.getDate().toString().padStart(2, "0")}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-base font-semibold">
                          {a.destino}
                        </span>
                        <StatusChip
                          agendamento={a.status}
                          tamanho="sm"
                          className="hidden sm:inline-flex"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          {a.diaTodo ? (
                            <>
                              <Sun className="size-4" aria-hidden />
                              {formatDataCurta(inicio)} · dia todo
                            </>
                          ) : (
                            `${formatDataCurta(inicio)} · ${formatHora(a.inicio)}–${formatHora(a.fim)}`
                          )}
                        </span>
                        {veiculo && <Placa placa={veiculo.placa} tamanho="sm" />}
                        <StatusChip
                          agendamento={a.status}
                          tamanho="sm"
                          className="sm:hidden"
                        />
                      </div>
                    </div>
                    <ReguaReserva
                      status={a.status}
                      variante="compacta"
                      className="hidden md:inline-flex"
                    />
                    <ChevronRight
                      className="size-5 shrink-0 text-muted-foreground"
                      aria-hidden
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <AgendamentoForm
        aberto={criando || editando !== null}
        agendamento={editando}
        onClose={() => {
          setCriando(false);
          setEditando(null);
        }}
      />

      <AgendamentoDetalhe
        agendamento={detalhe}
        onClose={() => setDetalhe(null)}
        onEditar={(a) => {
          setDetalhe(null);
          setEditando(a);
        }}
      />
    </div>
  );
}
