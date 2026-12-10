"use client";

import { Fragment, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Monitor, Smartphone, UserCog } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  batidasValidas,
  formatarDuracao,
  formatarHoraBatida,
  formatarMinutoDoDia,
  formatarSaldo,
  minutoDoDia,
  ROTULO_BATIDA,
  type ResumoDia,
} from "@/lib/data/ponto";

function nomeDoMes(mes: string) {
  const t = new Date(`${mes}-15T12:00:00Z`).toLocaleDateString("pt-BR", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function rotuloDia(dia: string) {
  const d = new Date(`${dia}T12:00:00Z`);
  const sem = d.toLocaleDateString("pt-BR", { timeZone: "UTC", weekday: "short" }).replace(".", "");
  return { num: String(d.getUTCDate()).padStart(2, "0"), sem };
}

/** "12:00–13:05" do primeiro intervalo (+ quantos mais houver). */
function textoIntervalo(r: ResumoDia): string {
  const v = batidasValidas(r.batidas);
  const ini = v.findIndex((b) => b.tipo === "intervalo_inicio");
  if (ini < 0) return "—";
  const fim = v[ini + 1]?.tipo === "intervalo_fim" ? v[ini + 1] : null;
  const mais = v.filter((b) => b.tipo === "intervalo_inicio").length - 1;
  const base = `${formatarHoraBatida(v[ini].hora)}–${fim ? formatarHoraBatida(fim.hora) : "…"}`;
  return mais > 0 ? `${base} +${mais}` : base;
}

const MARCA: Partial<Record<ResumoDia["situacao"], { texto: string; classe: string }>> = {
  falta: { texto: "Falta", classe: "bg-destructive/10 text-destructive" },
  aberto: {
    texto: "Não fechou",
    classe: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200",
  },
  hoje: { texto: "Hoje", classe: "bg-primary/10 text-primary" },
};

/** Espelho do mês: uma linha por dia, com as batidas ao clicar. */
export function MesPonto({
  mes,
  dias,
  lendo,
  erro,
  podeAvancar,
  onMes,
}: {
  mes: string;
  /** Do dia 1 até hoje (ou o fim do mês), em ordem. */
  dias: ResumoDia[];
  lendo: boolean;
  erro: string | null;
  podeAvancar: boolean;
  onMes: (passo: number) => void;
}) {
  const [aberto, setAberto] = useState<string | null>(null);
  const contam = dias.filter((d) => d.situacao !== "antes");
  const trabalhado = contam.reduce((s, d) => s + d.trabalhado, 0);
  const saldo = contam.reduce((s, d) => s + (d.saldo ?? 0), 0);
  const faltas = dias.filter((d) => d.situacao === "falta").length;
  const naoFechados = dias.filter((d) => d.situacao === "aberto").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" aria-label="Mês anterior" onClick={() => onMes(-1)}>
            <ChevronLeft />
          </Button>
          <h3 className="min-w-40 text-center font-semibold">{nomeDoMes(mes)}</h3>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Próximo mês"
            disabled={!podeAvancar}
            onClick={() => onMes(1)}
          >
            <ChevronRight />
          </Button>
        </div>
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <div className="flex gap-1.5">
            <dt className="text-muted-foreground">Trabalhado</dt>
            <dd className="font-semibold tabular-nums">{formatarDuracao(trabalhado)}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-muted-foreground">Saldo</dt>
            <dd
              className={cn(
                "font-semibold tabular-nums",
                saldo > 0 && "text-emerald-700 dark:text-emerald-400",
                saldo < 0 && "text-destructive",
              )}
            >
              {formatarSaldo(saldo)}
            </dd>
          </div>
          {faltas > 0 && (
            <div className="flex gap-1.5">
              <dt className="text-muted-foreground">Faltas</dt>
              <dd className="font-semibold tabular-nums text-destructive">{faltas}</dd>
            </div>
          )}
          {naoFechados > 0 && (
            <div className="flex gap-1.5">
              <dt className="text-muted-foreground">Sem fechar</dt>
              <dd className="font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                {naoFechados}
              </dd>
            </div>
          )}
        </dl>
      </div>

      {erro ? (
        <p className="text-sm text-destructive">Não deu para ler o mês: {erro}</p>
      ) : dias.length === 0 ? (
        <p className="text-sm text-muted-foreground">{lendo ? "Lendo o mês…" : "Nada neste mês."}</p>
      ) : (
        <div className={cn("overflow-x-auto", lendo && "opacity-60")}>
          <table className="w-full min-w-[34rem] text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-2 font-medium">Dia</th>
                <th className="px-2 py-2 font-medium">Entrada</th>
                <th className="px-2 py-2 font-medium">Intervalo</th>
                <th className="px-2 py-2 font-medium">Saída</th>
                <th className="px-2 py-2 text-right font-medium">Total</th>
                <th className="py-2 pl-2 text-right font-medium">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {dias.map((d) => {
                const { num, sem } = rotuloDia(d.dia);
                const marca = MARCA[d.situacao];
                const temBatida = d.batidas.length > 0;
                const expandido = aberto === d.dia;
                const apagado = d.situacao === "folga" || d.situacao === "antes";
                return (
                  <Fragment key={d.dia}>
                    <tr
                      className={cn(
                        "border-b tabular-nums",
                        apagado && "text-muted-foreground",
                        temBatida && "cursor-pointer hover:bg-muted/60",
                        expandido && "bg-muted/60",
                      )}
                      onClick={temBatida ? () => setAberto(expandido ? null : d.dia) : undefined}
                    >
                      <td className="py-2 pr-2">
                        <button
                          type="button"
                          disabled={!temBatida}
                          aria-expanded={temBatida ? expandido : undefined}
                          className="flex items-center gap-2 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
                          onClick={(e) => {
                            e.stopPropagation();
                            setAberto(expandido ? null : d.dia);
                          }}
                        >
                          <span className="w-5 font-semibold">{num}</span>
                          <span className="w-8 text-xs text-muted-foreground">{sem}</span>
                          {marca && (
                            <Badge className={cn("font-medium", marca.classe)}>{marca.texto}</Badge>
                          )}
                          {temBatida && (
                            <ChevronDown
                              className={cn(
                                "size-3.5 text-muted-foreground transition-transform",
                                expandido && "rotate-180",
                              )}
                            />
                          )}
                        </button>
                      </td>
                      <td className="px-2 py-2">{d.entrada ? formatarHoraBatida(d.entrada) : "—"}</td>
                      <td className="px-2 py-2">{textoIntervalo(d)}</td>
                      <td className="px-2 py-2">{d.saida ? formatarHoraBatida(d.saida) : "—"}</td>
                      <td className="px-2 py-2 text-right">
                        {temBatida ? formatarDuracao(d.trabalhado) : "—"}
                      </td>
                      <td
                        className={cn(
                          "py-2 pl-2 text-right font-medium",
                          d.saldo !== null && d.saldo > 0 && "text-emerald-700 dark:text-emerald-400",
                          d.saldo !== null && d.saldo < 0 && "text-destructive",
                        )}
                      >
                        {d.saldo === null ? "—" : formatarSaldo(d.saldo)}
                      </td>
                    </tr>
                    {expandido && (
                      <tr className="border-b bg-muted/30">
                        <td colSpan={6} className="px-2 py-3">
                          <ol className="flex flex-wrap gap-x-6 gap-y-2">
                            {d.batidas.map((b) => (
                              <li
                                key={b.id}
                                className={cn(
                                  "flex items-center gap-2",
                                  b.desfeitaEm && "text-muted-foreground line-through",
                                )}
                              >
                                <span className="font-semibold tabular-nums">
                                  {formatarMinutoDoDia(minutoDoDia(b.hora))}
                                </span>
                                <span>{ROTULO_BATIDA[b.tipo]}</span>
                                {b.origem === "gestor" ? (
                                  <UserCog className="size-3.5" aria-label="Lançada pelo gestor" />
                                ) : b.origem === "celular" ? (
                                  <Smartphone className="size-3.5 text-muted-foreground" aria-label="Pelo celular" />
                                ) : (
                                  <Monitor className="size-3.5 text-muted-foreground" aria-label="Pelo computador" />
                                )}
                              </li>
                            ))}
                          </ol>
                          {d.situacao === "aberto" && (
                            <p className="mt-2 text-xs text-muted-foreground">
                              O ponto ficou aberto. Só o gestor pode pôr o horário de saída; as
                              horas contam só até a última batida.
                            </p>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
