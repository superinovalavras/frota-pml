"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Sun,
  MousePointerClick,
  Car,
  IdCard,
  Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { usePerfil } from "@/lib/perfil-context";
import { useVeiculos } from "@/lib/store/veiculos-context";
import { useUsuarios } from "@/lib/store/usuarios-context";
import { useAgendamentos } from "@/lib/store/agendamentos-context";
import { useSuperintendencias } from "@/lib/store/superintendencias-context";
import { useAcesso } from "@/lib/store/acesso-context";
import {
  formatHora,
  formatTelefone,
  corStatusAgendamento,
  rotuloStatusAgendamento,
} from "@/lib/formatters";
import { formatDuracao } from "@/lib/agendamento-utils";
import { AgendamentoDetalhe } from "./agendamento-detalhe";
import { AgendamentoForm } from "@/components/agendamentos/agendamento-form";
import type {
  Agendamento,
  StatusAgendamento,
  Usuario,
  Veiculo,
} from "@/lib/mock/types";
import { StatusChip } from "@/components/status-chip";
import { Segmentado } from "@/components/segmentado";
import {
  VISUAL_VEICULO,
} from "@/lib/status-visual";
import { Indicador } from "@/components/indicador";

const HORA_INICIO = 6;
const HORA_FIM = 20;
const ALTURA_HORA = 56;
const TOTAL_MINUTOS = (HORA_FIM - HORA_INICIO + 1) * 60;
/** Altura total da grade de horas (px) — usada pelo bloco de "dia todo". */
const ALTURA_GRADE = (HORA_FIM - HORA_INICIO + 1) * ALTURA_HORA;

const DIAS_SEMANA = [
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
  "Domingo",
];

function startOfWeek(d: Date): Date {
  const date = new Date(d);
  const day = date.getDay();
  const diff = (day === 0 ? -6 : 1) - day;
  date.setDate(date.getDate() + diff);
  date.setHours(0, 0, 0, 0);
  return date;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** A reserva ocupa o dia `dia`? (interseção do intervalo [início,fim] com o dia)
 *  Assim reservas de vários dias aparecem em TODAS as colunas que atravessam. */
function ocupaDia(a: Agendamento, dia: Date): boolean {
  const ds = new Date(dia);
  ds.setHours(0, 0, 0, 0);
  const dsMs = ds.getTime();
  const deMs = dsMs + 86_400_000;
  const iniMs = new Date(a.inicio).getTime();
  const fimMs = new Date(a.fim).getTime();
  return iniMs < deMs && fimMs > dsMs;
}

function pad(n: number): string {
  return n.toString().padStart(2, "0");
}

function dataParaInputLocal(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDataHoraTooltip(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dataStr = d.toLocaleDateString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
  const horaStr = d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${dataStr} · ${horaStr}`;
}

export function AgendaSemanal({
  escopoInicial = "todas",
}: {
  /** Quem não aprova nada começa em "minhas". */
  escopoInicial?: "todas" | "minhas";
} = {}) {
  const { usuario } = usePerfil();
  const { visiveis: visiveisPara } = useAcesso();
  const { veiculos } = useVeiculos();
  const { agendamentos } = useAgendamentos();
  const { buscarPorId: buscarUsuario } = useUsuarios();

  const [referencia, setReferencia] = useState<Date>(new Date());
  // Celular: qual dia da semana (0 = segunda) aparece na visão de um dia.
  const [diaIdx, setDiaIdx] = useState<number>(
    () => (new Date().getDay() + 6) % 7,
  );
  const [veiculoSelecionado, setVeiculoSelecionado] = useState<string>("todos");
  const [filtroEscopo, setFiltroEscopo] = useState<"todas" | "minhas">(escopoInicial);
  const [detalhe, setDetalhe] = useState<Agendamento | null>(null);
  const [criando, setCriando] = useState(false);
  const [editando, setEditando] = useState<Agendamento | null>(null);
  const [prefillInicio, setPrefillInicio] = useState<string | undefined>();
  const [prefillFim, setPrefillFim] = useState<string | undefined>();

  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  const inicioSemana = useMemo(() => startOfWeek(referencia), [referencia]);

  const dias = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(inicioSemana);
      d.setDate(d.getDate() + i);
      return d;
    });
  }, [inicioSemana]);

  const veiculosVisiveis = useMemo(
    () => visiveisPara(veiculos),
    [veiculos, visiveisPara],
  );

  const agendamentosFiltrados = useMemo(() => {
    const idsVisiveis = new Set(veiculosVisiveis.map((v) => v.id));
    return agendamentos.filter((a) => {
      // Sempre mostra as reservas em que SOU solicitante ou motorista, mesmo
      // que o veículo seja de outra secretaria (ex.: servidor com CNH
      // designado para dirigir carro de outra área).
      const ehMinha =
        a.solicitanteId === usuario.id || a.motoristaId === usuario.id;
      if (!idsVisiveis.has(a.veiculoId) && !ehMinha) return false;
      if (veiculoSelecionado !== "todos" && a.veiculoId !== veiculoSelecionado)
        return false;
      if (filtroEscopo === "minhas") {
        if (a.solicitanteId !== usuario.id && a.motoristaId !== usuario.id)
          return false;
      }
      return true;
    });
  }, [
    agendamentos,
    veiculosVisiveis,
    veiculoSelecionado,
    filtroEscopo,
    usuario.id,
  ]);

  const agendamentosNaSemana = useMemo(() => {
    const ini = inicioSemana.getTime();
    const fim = new Date(inicioSemana);
    fim.setDate(fim.getDate() + 7);
    const fimMs = fim.getTime();
    return agendamentosFiltrados.filter((a) => {
      // Interseção com a semana: pega também reservas que começaram antes e
      // continuam dentro da semana visível (reservas de vários dias).
      const iniA = new Date(a.inicio).getTime();
      const fimA = new Date(a.fim).getTime();
      return iniA < fimMs && fimA > ini;
    });
  }, [agendamentosFiltrados, inicioSemana]);

  function navegar(deltaDias: number) {
    const d = new Date(referencia);
    d.setDate(d.getDate() + deltaDias);
    setReferencia(d);
  }

  function aoClicarSlotVazio(dia: Date, e: React.MouseEvent) {
    // EventoBloco já chama stopPropagation, mas se o clique pegar em algum filho
    // interno do bloco (avatar, texto), garantimos não abrir "novo agendamento".
    const alvo = e.target as HTMLElement;
    if (alvo.closest("[data-evento-bloco]")) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const y = e.clientY - rect.top;
    const minutosTotal = Math.floor((y / ALTURA_HORA) * 60);
    const horaClicada = HORA_INICIO + Math.floor(minutosTotal / 60);
    let minClicado = Math.round((minutosTotal % 60) / 15) * 15;
    let horaFinal = horaClicada;
    if (minClicado === 60) {
      horaFinal += 1;
      minClicado = 0;
    }
    if (horaFinal > HORA_FIM) horaFinal = HORA_FIM;

    const inicio = new Date(dia);
    inicio.setHours(horaFinal, minClicado, 0, 0);
    const fim = new Date(inicio);
    fim.setHours(fim.getHours() + 1);

    setPrefillInicio(dataParaInputLocal(inicio));
    setPrefillFim(dataParaInputLocal(fim));
    setCriando(true);
  }

  function fecharForm() {
    setCriando(false);
    setEditando(null);
    setPrefillInicio(undefined);
    setPrefillFim(undefined);
  }

  const fimSemana = new Date(inicioSemana);
  fimSemana.setDate(fimSemana.getDate() + 6);

  const horas = Array.from(
    { length: HORA_FIM - HORA_INICIO + 1 },
    (_, i) => HORA_INICIO + i,
  );

  const hoje = new Date();
  const minutosAgora =
    (hoje.getHours() - HORA_INICIO) * 60 + hoje.getMinutes();
  const mostrarLinhaAgora =
    minutosAgora >= 0 && minutosAgora <= TOTAL_MINUTOS;

  const totalSemana = agendamentosNaSemana.length;

  return (
    <TooltipProvider delayDuration={150}>
      <div className="space-y-3 pb-4">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 md:px-6 pt-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="icon"
              onClick={() => navegar(-7)}
              aria-label="Semana anterior"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => navegar(7)}
              aria-label="Próxima semana"
            >
              <ChevronRight className="size-4" />
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setReferencia(new Date());
                setDiaIdx((new Date().getDay() + 6) % 7);
              }}
            >
              <CalendarDays className="size-4" />
              Hoje
            </Button>
            <div className="ml-1 text-base font-semibold">
              {inicioSemana.toLocaleDateString("pt-BR", {
                day: "2-digit",
                month: "short",
              })}{" "}
              —{" "}
              {fimSemana.toLocaleDateString("pt-BR", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}
            </div>
            {totalSemana > 0 && (
              <Badge variant="secondary" className="ml-1">
                {totalSemana} reserva{totalSemana === 1 ? "" : "s"}
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Segmentado
              rotulo="De quem são as reservas"
              valor={filtroEscopo}
              onChange={setFiltroEscopo}
              opcoes={[
                { valor: "minhas", rotulo: "Minhas" },
                { valor: "todas", rotulo: "Todas" },
              ]}
            />
            <FiltroVeiculo
              veiculos={veiculosVisiveis}
              valor={veiculoSelecionado}
              onChange={setVeiculoSelecionado}
            />
          </div>
        </div>

        <div className="hidden md:flex items-center gap-2 text-sm text-muted-foreground px-6">
          <MousePointerClick className="size-4" aria-hidden />
          Dica: clique em um horário vazio para criar uma reserva já com o
          horário preenchido. Passe o mouse sobre uma reserva para ver detalhes.
        </div>

        {/* Celular: um dia por vez (a grade de 7 colunas não cabe). */}
        <AgendaDiaCelular
          dias={dias}
          diaIdx={diaIdx}
          onDiaIdx={setDiaIdx}
          hoje={hoje}
          agendamentos={agendamentosNaSemana}
          veiculos={veiculos}
          horas={horas}
          mostrarLinhaAgora={mostrarLinhaAgora}
          minutosAgora={minutosAgora}
          onSelect={setDetalhe}
          onClickVazio={aoClicarSlotVazio}
          buscarUsuario={buscarUsuario}
        />

        {/* Calendário — sem scroll interno; rola junto com a página */}
        <Card className="hidden md:block mx-6 p-0 overflow-hidden">

          {/* Cabeçalho dos dias — responsivo: os 7 dias cabem na tela do
              celular (rótulo abreviado, números menores). */}
          <div className="grid grid-cols-[60px_repeat(7,1fr)] border-b bg-muted/30">
            <div className="border-r" />
            {dias.map((dia, i) => {
              const ehHoje = isSameDay(dia, hoje);
              const qtd = agendamentosNaSemana.filter((a) =>
                ocupaDia(a, dia),
              ).length;
              return (
                <div
                  key={i}
                  className={cn(
                    "px-2 py-3 text-center border-r last:border-r-0",
                    ehHoje && "bg-primary/5",
                  )}
                >
                  <div className="text-sm font-semibold text-muted-foreground truncate">
                    {DIAS_SEMANA[i]}
                  </div>
                  <div
                    className={cn(
                      "text-lg font-bold inline-flex items-center justify-center min-w-8 h-8 px-1 rounded-full",
                      ehHoje && "bg-primary text-primary-foreground",
                    )}
                  >
                    {dia.getDate().toString().padStart(2, "0")}
                  </div>
                  {qtd > 0 && (
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {qtd} reserva{qtd === 1 ? "" : "s"}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Grade horária — sem scroll interno */}
          <div className="relative grid grid-cols-[60px_repeat(7,1fr)]">
            <div className="border-r">
              {horas.map((h) => (
                <div
                  key={h}
                  className="text-xs text-muted-foreground px-2 text-right relative -top-2"
                  style={{ height: ALTURA_HORA }}
                >
                  {h.toString().padStart(2, "0")}:00
                </div>
              ))}
            </div>

            {dias.map((dia, i) => {
              const agsDoDia = agendamentosNaSemana.filter((a) =>
                ocupaDia(a, dia),
              );
              const ehHoje = isSameDay(dia, hoje);
              return (
                <DiaColuna
                  key={i}
                  dia={dia}
                  agendamentos={agsDoDia}
                  veiculos={veiculos}
                  horas={horas}
                  destacado={ehHoje}
                  mostrarLinhaAgora={ehHoje && mostrarLinhaAgora}
                  minutosAgora={minutosAgora}
                  onSelect={setDetalhe}
                  onClickVazio={aoClicarSlotVazio}
                  buscarUsuario={buscarUsuario}
                />
              );
            })}
          </div>
        </Card>

        <AgendamentoDetalhe
          agendamento={detalhe}
          onClose={() => setDetalhe(null)}
          onEditar={(a) => {
            setDetalhe(null);
            setEditando(a);
          }}
        />

        <AgendamentoForm
          aberto={criando || editando !== null}
          agendamento={editando}
          inicialInicio={prefillInicio}
          inicialFim={prefillFim}
          onClose={fecharForm}
        />
      </div>
    </TooltipProvider>
  );
}

function DiaColuna({
  dia,
  agendamentos,
  veiculos,
  horas,
  destacado,
  mostrarLinhaAgora,
  minutosAgora,
  onSelect,
  onClickVazio,
  buscarUsuario,
}: {
  dia: Date;
  agendamentos: Agendamento[];
  veiculos: Veiculo[];
  horas: number[];
  destacado: boolean;
  mostrarLinhaAgora: boolean;
  minutosAgora: number;
  onSelect: (a: Agendamento) => void;
  onClickVazio: (dia: Date, e: React.MouseEvent) => void;
  buscarUsuario: (id: string) => Usuario | undefined;
}) {
  // Segmento de cada reserva NESTE dia (recorta o intervalo à coluna do dia):
  //  - "cheia": ocupa a coluna inteira (dia todo, ou um dia do meio de uma
  //    reserva de vários dias) → vira uma faixa vertical cheia;
  //  - "parcial": só um pedaço do dia (dia de início/fim de uma multi-dia,
  //    ou uma reserva normal com horário) → bloco posicionado.
  const dayStart = new Date(dia);
  dayStart.setHours(0, 0, 0, 0);
  const dayStartMs = dayStart.getTime();
  const dayEndMs = dayStartMs + 86_400_000;
  const grid6amMs = dayStartMs + HORA_INICIO * 3_600_000;
  const gridTotalMin = (HORA_FIM - HORA_INICIO + 1) * 60;
  const clampMin = (v: number) => Math.max(0, Math.min(gridTotalMin, v));

  const segmentos = agendamentos.map((a) => {
    const iniMs = new Date(a.inicio).getTime();
    const fimMs = new Date(a.fim).getTime();
    const cheia = !!a.diaTodo || (iniMs <= dayStartMs && fimMs >= dayEndMs);
    const continuaAntes = iniMs < dayStartMs;
    const continuaDepois = fimMs > dayEndMs;
    const segIniMin = clampMin((Math.max(iniMs, grid6amMs) - grid6amMs) / 60_000);
    const segFimMin = clampMin((Math.min(fimMs, dayEndMs) - grid6amMs) / 60_000);
    return { a, cheia, continuaAntes, continuaDepois, segIniMin, segFimMin };
  });

  const cheias = segmentos.filter((s) => s.cheia);
  const parciais = segmentos.filter((s) => !s.cheia);
  const temParciais = parciais.length > 0;
  const nAll = cheias.length;
  // Faixas lado a lado: uma por reserva "cheia" + (se houver) uma para as
  // parciais. Assim nada se sobrepõe.
  const totalFaixas = nAll + (temParciais ? 1 : 0);
  const larguraFaixa = totalFaixas > 0 ? 100 / totalFaixas : 100;

  // Rótulo de horário considerando continuação em outros dias.
  const rotuloSeg = (s: (typeof segmentos)[number]): string => {
    if (s.cheia) return s.a.diaTodo ? "Dia todo" : "Vários dias";
    if (s.continuaDepois) return `${formatHora(s.a.inicio)} →`;
    if (s.continuaAntes) return `→ ${formatHora(s.a.fim)}`;
    return `${formatHora(s.a.inicio)}–${formatHora(s.a.fim)}`;
  };

  return (
    <div
      onClick={(e) => onClickVazio(dia, e)}
      className={cn(
        "relative border-r last:border-r-0 cursor-pointer hover:bg-foreground/[0.015] transition-colors",
        destacado && "bg-primary/5",
      )}
    >
      {horas.map((h) => (
        <div
          key={h}
          className="border-b border-dashed border-border/60"
          style={{ height: ALTURA_HORA }}
        />
      ))}

      {mostrarLinhaAgora && (
        <div
          className="absolute left-0 right-0 z-10 pointer-events-none"
          style={{ top: (minutosAgora / 60) * ALTURA_HORA }}
        >
          <div className="relative h-0.5 bg-st-indisponivel-borda shadow-sm">
            <div className="absolute -left-1.5 -top-[5px] size-3 rounded-full bg-st-indisponivel-borda ring-2 ring-background" />
            <div className="absolute right-1 -top-3.5 text-xs font-semibold text-st-indisponivel bg-background px-1 rounded">
              agora
            </div>
          </div>
        </div>
      )}

      {/* Reservas que ocupam a coluna inteira (dia todo / dia do meio de uma
          reserva de vários dias). */}
      {cheias.map((s, idx) => (
        <EventoCard
          key={s.a.id}
          agendamento={s.a}
          veiculos={veiculos}
          buscarUsuario={buscarUsuario}
          altura={ALTURA_GRADE}
          rotuloHora={rotuloSeg(s)}
          estiloDiaTodo
          posStyle={{
            left: `calc(${idx * larguraFaixa}% + 2px)`,
            width: `calc(${larguraFaixa}% - 4px)`,
            top: 0,
            height: ALTURA_GRADE,
          }}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(s.a);
          }}
        />
      ))}

      {/* Reservas parciais (com horário) — na faixa restante à direita. */}
      <div
        className="absolute inset-y-0"
        style={{ left: `${nAll * larguraFaixa}%`, right: 0 }}
      >
        {parciais.map((s) => {
          const top = (s.segIniMin / 60) * ALTURA_HORA;
          const altura = Math.max(
            24,
            ((s.segFimMin - s.segIniMin) / 60) * ALTURA_HORA,
          );
          return (
            <EventoCard
              key={s.a.id}
              agendamento={s.a}
              veiculos={veiculos}
              buscarUsuario={buscarUsuario}
              altura={altura}
              rotuloHora={rotuloSeg(s)}
              posClass="left-1 right-1"
              posStyle={{ top, height: altura }}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(s.a);
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

/**
 * Bloco de reserva na agenda. A foto do veículo vira o FUNDO (object-cover),
 * adaptando-se a qualquer tamanho — de uma reserva de 1h até "dia todo".
 * Sem foto, mantém o fundo colorido do status. A borda esquerda sempre
 * indica o status.
 */
function EventoCard({
  agendamento: a,
  veiculos,
  buscarUsuario,
  altura,
  posClass,
  posStyle,
  onClick,
  rotuloHora,
  estiloDiaTodo,
}: {
  agendamento: Agendamento;
  veiculos: Veiculo[];
  buscarUsuario: (id: string) => Usuario | undefined;
  /** Altura do bloco (px) — decide quantas infos cabem. */
  altura: number;
  /** Classes de posição (ex.: "left-1 right-1" para reservas com horário). */
  posClass?: string;
  /** Estilo de posição (top/height; para dia todo também left/width). */
  posStyle: React.CSSProperties;
  onClick: (e: React.MouseEvent) => void;
  /** Rótulo de horário já calculado (ex.: "08:00 →" para reserva que segue). */
  rotuloHora?: string;
  /** Força o visual de "coluna cheia" (dia todo / dia do meio de multi-dia). */
  estiloDiaTodo?: boolean;
}) {
  const veiculo = veiculos.find((v) => v.id === a.veiculoId);
  const motorista = (a.motoristaId ? buscarUsuario(a.motoristaId) : null) ?? null;
  const solicitante = buscarUsuario(a.solicitanteId);
  const foto = veiculo?.fotoUrl;
  const isDiaTodo = estiloDiaTodo ?? !!a.diaTodo;
  // Reserva que atravessa mais de um dia (retirada e devolução em datas diferentes).
  const multiDia = a.inicio.slice(0, 10) !== a.fim.slice(0, 10);
  const nomeVeic = veiculo
    ? `${veiculo.placa} · ${veiculo.modelo}`
    : "Veículo removido";
  const tempo =
    rotuloHora ??
    (isDiaTodo ? "Dia todo" : `${formatHora(a.inicio)}–${formatHora(a.fim)}`);
  // Com foto + horário: texto embaixo (sobre o degradê). Caso contrário, topo.
  const alinhar = !foto || isDiaTodo ? "justify-start" : "justify-end";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          data-evento-bloco
          onClick={onClick}
          className={cn(
            "absolute rounded-md border-l-4 overflow-hidden text-left outline-none",
            "shadow-sm hover:shadow-md hover:z-20 hover:ring-2 hover:ring-primary/30 focus-visible:z-20 focus-visible:ring-3 focus-visible:ring-ring/60 transition-all cursor-pointer",
            posClass,
            corStatusAgendamento(a.status),
            foto && "text-white",
          )}
          style={posStyle}
        >
          {foto && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={foto}
                alt={nomeVeic}
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div
                className={cn(
                  "absolute inset-0",
                  isDiaTodo
                    ? "bg-gradient-to-b from-black/75 to-transparent"
                    : "bg-gradient-to-t from-black/75 to-transparent",
                )}
              />
            </>
          )}

          <div
            className={cn(
              "relative h-full flex flex-col gap-0.5 px-1.5 py-1",
              alinhar,
            )}
          >
            <div
              className={cn(
                "leading-tight truncate flex items-center gap-1",
                isDiaTodo
                  ? "text-sm font-semibold"
                  : "text-xs font-semibold",
              )}
            >
              {isDiaTodo && <Sun className="size-3 shrink-0" />}
              {tempo}
            </div>

            <div className="text-[13px] font-bold leading-tight truncate">
              {a.destino}
            </div>

            {altura > 60 && (
              <div className="flex items-center gap-1 text-xs opacity-90 leading-tight truncate">
                <Car className="size-3 shrink-0" />
                <span className="truncate">{nomeVeic}</span>
              </div>
            )}

            {(isDiaTodo || multiDia) && (
              <div className="flex items-center gap-1 text-xs opacity-90 leading-tight truncate">
                <Clock className="size-3 shrink-0" />
                {multiDia
                  ? `Devolve ${a.fim.slice(8, 10)}/${a.fim.slice(5, 7)} ${a.fim.slice(11, 16)}`
                  : `Volta ${formatHora(a.fim)}`}
              </div>
            )}

            {altura > 88 && solicitante && (
              <div className="flex items-center gap-1 text-xs italic opacity-90 leading-tight truncate">
                <IdCard className="size-3 shrink-0" />
                <span className="truncate">{solicitante.nome}</span>
              </div>
            )}
          </div>
        </button>
      </TooltipTrigger>
      <TooltipContentRico
        agendamento={a}
        veiculo={veiculo}
        motorista={motorista}
        solicitante={solicitante}
      />
    </Tooltip>
  );
}

function TooltipContentRico({
  agendamento: a,
  veiculo,
  motorista,
  solicitante,
}: {
  agendamento: Agendamento;
  veiculo: Veiculo | undefined;
  motorista: Usuario | null;
  solicitante: Usuario | undefined;
}) {
  const nomeVeiculo = veiculo
    ? `${[veiculo.marca, veiculo.modelo].filter(Boolean).join(" ")} · ${veiculo.placa}`
    : "Veículo removido";

  const horarioStr = a.diaTodo
    ? `${new Date(a.inicio).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" })} · dia todo`
    : `${formatDataHoraTooltip(a.inicio)} → ${formatHora(a.fim)} (${formatDuracao(a.inicio, a.fim)})`;

  return (
    <TooltipContent
      side="right"
      align="start"
      sideOffset={8}
      collisionPadding={12}
      className="max-w-[280px] px-3 py-2 text-xs leading-snug"
    >
      <div className="space-y-1.5">
        <div>
          <div className="font-semibold leading-tight">{a.destino}</div>
          <div className="opacity-75 mt-0.5">
            {rotuloStatusAgendamento(a.status)}
          </div>
        </div>
        <div className="border-t border-background/20 pt-1.5 space-y-1">
          <div className="flex items-start gap-1.5">
            <Clock className="size-3 opacity-70 mt-0.5 shrink-0" />
            <span className="break-words">{horarioStr}</span>
          </div>
          <div className="flex items-start gap-1.5">
            <Car className="size-3 opacity-70 mt-0.5 shrink-0" />
            <span className="break-words">{nomeVeiculo}</span>
          </div>
          <div className="flex items-start gap-1.5">
            <IdCard className="size-3 opacity-70 mt-0.5 shrink-0" />
            <span className="break-words">
              {motorista?.nome ?? "Motorista não designado"}
            </span>
          </div>
        </div>
        <div className="border-t border-background/20 pt-1.5 opacity-75 text-xs">
          Solicitante: {solicitante?.nome ?? "—"}
          {solicitante?.telefone
            ? ` · ${formatTelefone(solicitante.telefone)}`
            : ""}{" "}
          · clique para ver tudo
        </div>
      </div>
    </TooltipContent>
  );
}

function FiltroVeiculo({
  veiculos,
  valor,
  onChange,
}: {
  veiculos: Veiculo[];
  valor: string;
  onChange: (v: string) => void;
}) {
  const { buscarPorId: buscarSuperintendencia } = useSuperintendencias();
  return (
    <select
      value={valor}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Filtrar por veículo"
      className="h-11 sm:h-10 w-full sm:w-auto sm:max-w-[240px] rounded-lg border border-input bg-card px-3 text-sm"
    >
      <option value="todos">Filtrar por veículo</option>
      {veiculos.map((v) => {
        const lotacao = v.superintendenciaId
          ? buscarSuperintendencia(v.superintendenciaId)?.sigla
          : "Frota geral";
        return (
          <option key={v.id} value={v.id}>
            {v.placa} — {v.modelo} ({lotacao})
          </option>
        );
      })}
    </select>
  );
}

export function LegendaStatus() {
  const itens: StatusAgendamento[] = [
    "confirmado",
    "em_andamento",
    "concluido",
    "cancelado",
  ];
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 md:px-6 pb-4">
      <span className="text-sm text-muted-foreground">O que cada cor quer dizer:</span>
      {itens.map((s) => (
        <StatusChip key={s} agendamento={s} tamanho="sm" />
      ))}
    </div>
  );
}

export function ResumoFrota() {
  const { visiveis: visiveisPara } = useAcesso();
  const { veiculos } = useVeiculos();
  const visiveis = visiveisPara(veiculos);

  const contagem = visiveis.reduce(
    (acc, v) => {
      acc[v.status] = (acc[v.status] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  // Rótulos no plural, como a pessoa conta os carros no pátio.
  const itens = [
    { status: "disponivel", rotulo: "Livres agora" },
    { status: "em_uso", rotulo: "Em uso" },
    { status: "manutencao", rotulo: "Em manutenção" },
    { status: "indisponivel", rotulo: "Indisponíveis" },
  ] as const;

  return (
    <section
      aria-label="Situação dos veículos agora"
      className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-4 md:px-6 pb-2"
    >
      {itens.map((i) => {
        const { tom, icone } = VISUAL_VEICULO[i.status];
        return (
          <Indicador
            key={i.status}
            valor={contagem[i.status] ?? 0}
            rotulo={i.rotulo}
            tom={tom}
            icone={icone}
          />
        );
      })}
    </section>
  );
}

/**
 * Celular (abaixo de md): como no calendário do iPhone, mostra só UM dia com a
 * grade de horas. A faixa da semana no topo troca o dia com um toque; tocar
 * num horário vazio abre a nova reserva já com o horário.
 */
function AgendaDiaCelular({
  dias,
  diaIdx,
  onDiaIdx,
  hoje,
  agendamentos,
  veiculos,
  horas,
  mostrarLinhaAgora,
  minutosAgora,
  onSelect,
  onClickVazio,
  buscarUsuario,
}: {
  dias: Date[];
  diaIdx: number;
  onDiaIdx: (i: number) => void;
  hoje: Date;
  agendamentos: Agendamento[];
  veiculos: Veiculo[];
  horas: number[];
  mostrarLinhaAgora: boolean;
  minutosAgora: number;
  onSelect: (a: Agendamento) => void;
  onClickVazio: (dia: Date, e: React.MouseEvent) => void;
  buscarUsuario: (id: string) => Usuario | undefined;
}) {
  const dia = dias[diaIdx];
  const doDia = agendamentos.filter((a) => ocupaDia(a, dia));
  const ehHoje = isSameDay(dia, hoje);
  return (
    <div className="space-y-3 md:hidden">
      {/* Faixa da semana: um toque troca o dia mostrado. */}
      <div
        role="tablist"
        aria-label="Dia da semana"
        className="grid grid-cols-7 gap-1 px-4"
      >
        {dias.map((d, i) => {
          const sel = i === diaIdx;
          const hojeD = isSameDay(d, hoje);
          const tem = agendamentos.some((a) => ocupaDia(a, d));
          return (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={sel}
              aria-label={d.toLocaleDateString("pt-BR", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
              onClick={() => onDiaIdx(i)}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-center outline-none transition-colors",
                "focus-visible:ring-3 focus-visible:ring-ring/50",
                sel
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted/60",
              )}
            >
              <span
                className={cn(
                  "text-xs font-semibold",
                  sel ? "text-primary-foreground/80" : "text-muted-foreground",
                )}
              >
                {DIAS_SEMANA[i].slice(0, 3)}
              </span>
              <span
                className={cn(
                  "text-base font-bold tabular-nums",
                  !sel && hojeD && "text-primary underline underline-offset-4",
                )}
              >
                {d.getDate().toString().padStart(2, "0")}
              </span>
              <span
                aria-hidden
                className={cn(
                  "size-1.5 rounded-full",
                  tem
                    ? sel
                      ? "bg-primary-foreground"
                      : "bg-primary"
                    : "bg-transparent",
                )}
              />
            </button>
          );
        })}
      </div>

      <div className="flex items-baseline gap-2 px-4">
        <h2 className="text-base font-bold first-letter:uppercase">
          {dia.toLocaleDateString("pt-BR", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </h2>
        <span className="text-sm text-muted-foreground">
          {doDia.length === 0
            ? "sem reservas"
            : `${doDia.length} reserva${doDia.length === 1 ? "" : "s"}`}
        </span>
      </div>

      <Card className="mx-4 p-0 overflow-hidden">
        <div className="relative grid grid-cols-[52px_1fr]">
          <div className="border-r">
            {horas.map((h) => (
              <div
                key={h}
                className="text-xs text-muted-foreground px-2 text-right relative -top-2"
                style={{ height: ALTURA_HORA }}
              >
                {h.toString().padStart(2, "0")}:00
              </div>
            ))}
          </div>
          <DiaColuna
            dia={dia}
            agendamentos={doDia}
            veiculos={veiculos}
            horas={horas}
            destacado={false}
            mostrarLinhaAgora={ehHoje && mostrarLinhaAgora}
            minutosAgora={minutosAgora}
            onSelect={onSelect}
            onClickVazio={onClickVazio}
            buscarUsuario={buscarUsuario}
          />
        </div>
      </Card>
      <p className="px-4 text-sm text-muted-foreground">
        Toque num horário vazio para reservar já com a hora preenchida.
      </p>
    </div>
  );
}
