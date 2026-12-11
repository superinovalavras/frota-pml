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
import { formatHora } from "@/lib/formatters";
import { StatusChip } from "@/components/status-chip";
import { Placa } from "@/components/placa";
import { PageHeader } from "@/components/page-header";
import { ReguaReserva } from "@/components/reservas/regua-reserva";
import { AgendamentoForm } from "./agendamento-form";
import { AgendamentoDetalhe } from "@/components/agenda/agendamento-detalhe";
import type { Agendamento, Veiculo } from "@/lib/mock/types";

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
const ESCOPO_APROVAR = { valor: "aprovar", label: "Para eu confirmar" };

interface Props {
  /** Dentro da tela de Reservas: sem o título próprio. */
  embutido?: boolean;
  escopoInicial?: string;
  /** Reserva a abrir assim que carregar (link vindo do Início: ?abrir=id). */
  abrirId?: string;
}

export function AgendamentosScreen({ embutido, escopoInicial, abrirId }: Props = {}) {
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
  // Abre a reserva do link quando ela chegar do banco (ajuste de estado
  // durante a renderização, sem efeito).
  const [abrirPendente, setAbrirPendente] = useState(abrirId ?? null);
  if (abrirPendente) {
    const alvo = agendamentos.find((a) => a.id === abrirPendente);
    if (alvo) {
      setAbrirPendente(null);
      setDetalhe(alvo);
    }
  }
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
        return a.status === "pendente" && !!v && podeNoVeiculo("frota.reservas_aprovar", v);
      });
    }
    // Busca também pelo carro: placa (com ou sem traço), marca e modelo.
    const termo = normalizar(busca.trim());
    if (termo) {
      lista = lista.filter((a) => {
        const v = veiculos.find((x) => x.id === a.veiculoId);
        return normalizar(
          [a.destino, a.finalidade, a.observacoes, v?.placa, v?.marca, v?.modelo]
            .filter(Boolean)
            .join(" "),
        ).includes(termo);
      });
    }
    return lista;
  }, [
    agendamentos,
    veiculosVisiveis,
    filtroStatus,
    filtroEscopo,
    busca,
    usuario.id,
    podeNoVeiculo,
    veiculos,
  ]);

  // Próximas (ainda não acabaram ou estão em viagem), da mais perto para a
  // mais longe; depois as anteriores, da mais recente para a mais antiga.
  // Cada bloco é agrupado por dia.
  const [agora] = useState(() => new Date());
  const blocos = useMemo(() => {
    const t = agora.getTime();
    const ehProxima = (a: Agendamento) =>
      a.status === "em_andamento" || new Date(a.fim).getTime() >= t;
    const proximas = filtrados
      .filter(ehProxima)
      .sort((a, b) => a.inicio.localeCompare(b.inicio));
    const anteriores = filtrados
      .filter((a) => !ehProxima(a))
      .sort((a, b) => b.inicio.localeCompare(a.inicio));
    return [
      { chave: "proximas", titulo: "Próximas", dias: porDia(proximas, agora) },
      { chave: "anteriores", titulo: "Anteriores", dias: porDia(anteriores, agora) },
    ].filter((b) => b.dias.length > 0);
  }, [filtrados, agora]);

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
            placeholder="Buscar destino, placa ou carro"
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

      {filtrados.length === 0 ? (
        <Card className="p-0">
          <div className="py-16 px-4 text-center">
            <p className="font-semibold">Nenhuma reserva encontrada.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Mude os filtros ou peça uma nova reserva.
            </p>
          </div>
        </Card>
      ) : (
        blocos.map((bloco) => (
          <section key={bloco.chave} aria-labelledby={`bloco-${bloco.chave}`}>
            <h2
              id={`bloco-${bloco.chave}`}
              className="mb-2 flex items-center gap-2 text-lg font-bold"
            >
              <span className="h-5 w-1 rounded-full bg-primary" aria-hidden />
              {bloco.titulo}
            </h2>
            <Card className="gap-0 overflow-hidden p-0">
              {bloco.dias.map((dia) => (
                <div key={dia.chave}>
                  <h3 className="border-b bg-muted/50 px-3 py-2 text-sm font-semibold text-foreground/80 sm:px-4">
                    {dia.rotulo}
                  </h3>
                  <ul className="divide-y border-b last:border-b-0">
                    {dia.itens.map((a) => (
                      <ItemReserva
                        key={a.id}
                        a={a}
                        veiculo={veiculos.find((v) => v.id === a.veiculoId)}
                        onAbrir={() => setDetalhe(a)}
                      />
                    ))}
                  </ul>
                </div>
              ))}
            </Card>
          </section>
        ))
      )}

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

/** Minúsculas, sem traço nem espaço: acha "abc1d23" em "ABC-1D23". */
const normalizar = (s: string) => s.toLowerCase().replace(/[\s-]/g, "");

function chaveDia(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** "Hoje", "Amanhã", "Ontem" ou "sáb., 06/12" (com o ano se não for o atual). */
function rotuloDia(iso: string, agora: Date): string {
  const desloca = (n: number) => {
    const x = new Date(agora);
    x.setDate(x.getDate() + n);
    return chaveDia(x.toISOString());
  };
  const k = chaveDia(iso);
  if (k === chaveDia(agora.toISOString())) return "Hoje";
  if (k === desloca(1)) return "Amanhã";
  if (k === desloca(-1)) return "Ontem";
  const d = new Date(iso);
  const txt = d.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    ...(d.getFullYear() !== agora.getFullYear() ? { year: "numeric" } : {}),
  });
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}

/** Agrupa reservas já ordenadas em dias, mantendo a ordem. */
function porDia(lista: Agendamento[], agora: Date) {
  const dias: { chave: string; rotulo: string; itens: Agendamento[] }[] = [];
  for (const a of lista) {
    const k = chaveDia(a.inicio);
    const ultimo = dias[dias.length - 1];
    if (ultimo?.chave === k) ultimo.itens.push(a);
    else dias.push({ chave: k, rotulo: rotuloDia(a.inicio, agora), itens: [a] });
  }
  return dias;
}

/**
 * Uma reserva da lista: hora grande à esquerda (como na Portaria), destino
 * e situação, e o carro (modelo + placa) embaixo. O resto fica no detalhe.
 */
function ItemReserva({
  a,
  veiculo,
  onAbrir,
}: {
  a: Agendamento;
  veiculo: Veiculo | undefined;
  onAbrir: () => void;
}) {
  const modelo = veiculo
    ? [veiculo.marca, veiculo.modelo].filter(Boolean).join(" ")
    : "";
  return (
    <li>
      <button
        type="button"
        onClick={onAbrir}
        className="flex w-full items-center gap-3 px-3 py-3.5 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50 sm:gap-4 sm:px-4"
      >
        <span className="block w-16 shrink-0 sm:w-20">
          {a.diaTodo ? (
            <span className="flex items-center gap-1 text-base font-bold">
              <Sun className="size-4" aria-hidden />
              Dia todo
            </span>
          ) : (
            <>
              <span className="block text-2xl leading-tight font-extrabold tabular-nums">
                {formatHora(a.inicio)}
              </span>
              <span className="block text-xs font-semibold text-foreground/70 tabular-nums">
                até {formatHora(a.fim)}
              </span>
            </>
          )}
        </span>
        <span className="block min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="truncate text-base font-semibold">
              {a.destino || "—"}
            </span>
            <StatusChip agendamento={a.status} tamanho="sm" />
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.9375rem] text-foreground/80">
            {modelo && <span className="truncate">{modelo}</span>}
            {veiculo && <Placa placa={veiculo.placa} tamanho="sm" />}
          </span>
        </span>
        <ReguaReserva
          status={a.status}
          variante="compacta"
          className="hidden md:inline-flex"
        />
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </button>
    </li>
  );
}
