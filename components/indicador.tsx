import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { CLASSE_TOM, type TomStatus } from "@/lib/status-visual";

/**
 * Número grande + rótulo, com a cor e o ícone do estado (nunca só a cor).
 * Usado no topo das Reservas e da Portaria e, depois, nos Relatórios.
 *
 * Com `onClick` vira botão (filtro): `ativo` marca o escolhido. `empilhado`
 * põe o ícone acima do número no celular, para caber 3 lado a lado.
 */
export function Indicador({
  valor,
  rotulo,
  tom,
  icone: Icone,
  className,
  onClick,
  ativo,
  empilhado,
}: {
  valor: number;
  rotulo: string;
  tom: TomStatus;
  icone: LucideIcon;
  className?: string;
  onClick?: () => void;
  ativo?: boolean;
  empilhado?: boolean;
}) {
  const c = CLASSE_TOM[tom];
  const classes = cn(
    "flex items-center gap-3 rounded-2xl border border-l-[6px] bg-card p-4 shadow-sm",
    c.borda,
    empilhado && "max-sm:flex-col max-sm:items-start max-sm:gap-2 max-sm:p-3",
    onClick &&
      "w-full text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
    // Escolhido: contorno no tom do estado em volta do cartão todo.
    ativo && cn("ring-2 ring-offset-2 ring-offset-background", c.anel),
    className,
  );
  const conteudo = (
    <>
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full",
          c.chip,
        )}
        aria-hidden
      >
        <Icone className="size-5" />
      </span>
      <span className="block min-w-0">
        <span className="block text-[2rem] leading-none font-extrabold tabular-nums">
          {valor}
        </span>
        <span className="mt-1 block truncate text-sm font-semibold text-muted-foreground">
          {rotulo}
        </span>
      </span>
    </>
  );
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={!!ativo}
        className={classes}
      >
        {conteudo}
      </button>
    );
  }
  return <div className={classes}>{conteudo}</div>;
}
