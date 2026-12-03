import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { CLASSE_TOM, type TomStatus } from "@/lib/status-visual";

/**
 * Número grande + rótulo, com a cor e o ícone do estado (nunca só a cor).
 * Usado no topo das Reservas e, depois, na Portaria e nos Relatórios.
 */
export function Indicador({
  valor,
  rotulo,
  tom,
  icone: Icone,
  className,
}: {
  valor: number;
  rotulo: string;
  tom: TomStatus;
  icone: LucideIcon;
  className?: string;
}) {
  const c = CLASSE_TOM[tom];
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-2xl border border-l-[6px] bg-card p-4 shadow-sm",
        c.borda,
        className,
      )}
    >
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full",
          c.chip,
        )}
        aria-hidden
      >
        <Icone className="size-5" />
      </span>
      <div className="min-w-0">
        <div className="text-[2rem] leading-none font-extrabold tabular-nums">
          {valor}
        </div>
        <div className="mt-1 truncate text-sm font-semibold text-muted-foreground">
          {rotulo}
        </div>
      </div>
    </div>
  );
}
