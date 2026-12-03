import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { CLASSE_TOM, type TomStatus } from "@/lib/status-visual";

/**
 * Número grande + rótulo, com a cor e o ícone do estado (nunca só a cor).
 * Usado no topo das Reservas e nos Relatórios. Sem `tom`, fica no azul da
 * marca (número que não é um estado, como "Km rodados").
 */
export function Indicador({
  valor,
  rotulo,
  tom,
  icone: Icone,
  sub,
  iconeSoNoGrande,
  className,
}: {
  valor: number | string;
  rotulo: string;
  tom?: TomStatus;
  icone: LucideIcon;
  /** Linha de apoio abaixo do rótulo. */
  sub?: string;
  /** Esconde o ícone abaixo de `sm` (sobra espaço para o número). */
  iconeSoNoGrande?: boolean;
  className?: string;
}) {
  const c = tom
    ? CLASSE_TOM[tom]
    : { borda: "border-l-primary", chip: "bg-primary/10 text-primary" };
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
          iconeSoNoGrande && "hidden sm:flex",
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
        <div className="mt-1 text-sm leading-tight font-semibold text-muted-foreground">
          {rotulo}
        </div>
        {sub && (
          <div className="mt-0.5 text-[0.8125rem] leading-tight text-foreground/80">
            {sub}
          </div>
        )}
      </div>
    </div>
  );
}
