"use client";

import { cn } from "@/lib/utils";
import {
  formatarDuracao,
  formatarSaldo,
  type ResumoDia,
} from "@/lib/data/ponto";

const SIGLA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function sigla(dia: string) {
  return SIGLA[new Date(`${dia}T12:00:00Z`).getUTCDay()];
}

/** Semana de segunda a sexta: uma barra por dia contra a meta. */
export function SemanaPonto({
  dias,
  jornadaMin,
  fimDeSemana,
}: {
  /** Segunda a sexta, em ordem. */
  dias: ResumoDia[];
  jornadaMin: number;
  /** Sábado e domingo, só se tiveram batida. */
  fimDeSemana: ResumoDia[];
}) {
  const todos = [...dias, ...fimDeSemana];
  const total = todos.reduce((s, d) => s + d.trabalhado, 0);
  const meta = jornadaMin * dias.length;
  const saldo = todos.reduce((s, d) => s + (d.saldo ?? 0), 0);
  const topo = Math.max(jornadaMin * 1.25, ...todos.map((d) => d.trabalhado));
  const altura = (m: number) => `${Math.min(100, (m / topo) * 100)}%`;

  return (
    <div className="space-y-4">
      <dl className="flex flex-wrap gap-x-8 gap-y-2">
        <div>
          <dt className="text-xs text-muted-foreground">Na semana</dt>
          <dd className="text-xl font-bold tabular-nums">
            {formatarDuracao(total)}{" "}
            <span className="text-sm font-normal text-muted-foreground">
              de {formatarDuracao(meta)}
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Saldo da semana</dt>
          <dd
            className={cn(
              "text-xl font-bold tabular-nums",
              saldo > 0 && "text-emerald-700 dark:text-emerald-400",
              saldo < 0 && "text-destructive",
            )}
          >
            {formatarSaldo(saldo)}
          </dd>
        </div>
      </dl>

      <ol
        className="grid gap-2 sm:gap-4"
        style={{ gridTemplateColumns: `repeat(${todos.length}, minmax(0, 1fr))` }}
      >
        {todos.map((d) => (
            <li key={d.dia} className="flex flex-col items-center gap-1.5">
              <div
                className="relative flex h-28 w-full max-w-14 items-end overflow-hidden rounded-md bg-muted"
                title={`${sigla(d.dia)}: ${formatarDuracao(d.trabalhado)}`}
              >
                {/* Meta do dia */}
                <div
                  className="absolute inset-x-0 z-10 border-t-2 border-dashed border-foreground/45"
                  style={{ bottom: altura(jornadaMin) }}
                  aria-hidden
                />
                <div
                  className={cn(
                    "w-full rounded-t-sm",
                    d.situacao === "hoje" ? "bg-primary/70" : "bg-primary",
                    d.situacao === "aberto" && "bg-amber-500",
                  )}
                  style={{ height: altura(d.trabalhado) }}
                />
              </div>
              <span
                className={cn(
                  "text-xs font-medium capitalize",
                  d.situacao === "hoje" ? "text-primary" : "text-muted-foreground",
                )}
              >
                {sigla(d.dia)}
              </span>
              <span className="text-xs tabular-nums">
                {d.situacao === "futuro"
                  ? "—"
                  : d.situacao === "falta"
                    ? "falta"
                    : formatarDuracao(d.trabalhado)}
              </span>
            </li>
        ))}
      </ol>
      <p className="text-xs text-muted-foreground">
        A linha tracejada é a meta do dia ({formatarDuracao(jornadaMin)}). O saldo de hoje entra
        quando você fechar o ponto.
      </p>
    </div>
  );
}
