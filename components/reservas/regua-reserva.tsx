import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StatusAgendamento } from "@/lib/mock/types";

/**
 * Desde a migration 0030 ninguém aprova reserva: ela já nasce confirmada.
 * Pendentes antigas ficam no mesmo primeiro passo ("Reservada").
 */
export const PASSOS_RESERVA = ["Reservada", "Em viagem", "Concluída"] as const;

/**
 * Em que passo a reserva está (0 a 2), só a partir do status.
 * Cancelada e substituída saem da régua (null): o chip já diz o que houve.
 */
export function passoDaReserva(s: StatusAgendamento): number | null {
  switch (s) {
    case "pendente":
    case "confirmado":
      return 0;
    case "em_andamento":
      return 1;
    case "concluido":
      return 2;
    default:
      return null;
  }
}

/**
 * "Em que pé está": régua de 3 passos.
 *  - compacta: 3 tracinhos (cabe na linha da lista);
 *  - completa: bolinhas numeradas com o nome de cada passo (detalhe).
 */
export function ReguaReserva({
  status,
  variante = "completa",
  className,
}: {
  status: StatusAgendamento;
  variante?: "compacta" | "completa";
  className?: string;
}) {
  const atual = passoDaReserva(status);
  if (atual === null) return null;
  const descricao = `Passo ${atual + 1} de ${PASSOS_RESERVA.length}: ${PASSOS_RESERVA[atual]}`;

  if (variante === "compacta") {
    return (
      <span
        role="img"
        aria-label={descricao}
        title={descricao}
        className={cn("inline-flex items-center gap-1", className)}
      >
        {PASSOS_RESERVA.map((p, i) => (
          <span
            key={p}
            className={cn(
              "h-1.5 w-5 rounded-full",
              i <= atual ? "bg-primary" : "bg-border",
            )}
          />
        ))}
      </span>
    );
  }

  return (
    <ol
      aria-label={`Andamento da reserva. ${descricao}`}
      className={cn("grid grid-cols-3", className)}
    >
      {PASSOS_RESERVA.map((p, i) => {
        const feito = i < atual;
        const agora = i === atual;
        return (
          <li
            key={p}
            aria-current={agora ? "step" : undefined}
            className="relative flex flex-col items-center gap-1.5 text-center"
          >
            {i > 0 && (
              <span
                aria-hidden
                className={cn(
                  "absolute top-4 right-1/2 h-0.5 w-full -translate-y-1/2",
                  i <= atual ? "bg-primary" : "bg-border",
                )}
              />
            )}
            <span
              className={cn(
                "relative z-10 flex size-8 items-center justify-center rounded-full border-2 text-sm font-bold",
                feito && "border-primary bg-primary text-primary-foreground",
                agora && "border-primary bg-card text-primary",
                !feito && !agora && "border-border bg-card text-muted-foreground",
              )}
            >
              {feito ? <Check className="size-4" aria-hidden /> : i + 1}
            </span>
            <span
              className={cn(
                "text-xs leading-tight sm:text-sm",
                agora ? "font-bold text-foreground" : "text-muted-foreground",
              )}
            >
              {p}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
