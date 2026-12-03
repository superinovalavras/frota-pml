import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

/**
 * Botões lado a lado para escolher uma opção (Calendário/Lista,
 * Todas/Minhas). Alvos de 44px no celular e 40px no computador.
 */
export function Segmentado<T extends string>({
  opcoes,
  valor,
  onChange,
  rotulo,
  className,
}: {
  opcoes: { valor: T; rotulo: string; icone?: LucideIcon }[];
  valor: T;
  onChange: (v: T) => void;
  /** Nome do grupo para leitor de tela. */
  rotulo: string;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={rotulo}
      className={cn(
        "inline-flex rounded-full border bg-muted/60 p-1",
        className,
      )}
    >
      {opcoes.map(({ valor: v, rotulo: r, icone: Icone }) => {
        const ativo = v === valor;
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={ativo}
            onClick={() => onChange(v)}
            className={cn(
              "inline-flex h-9 sm:h-8 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors outline-none",
              "focus-visible:ring-3 focus-visible:ring-ring/50",
              ativo
                ? "bg-card text-primary shadow-sm dark:bg-primary dark:text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {Icone && <Icone className="size-4" aria-hidden />}
            {r}
          </button>
        );
      })}
    </div>
  );
}
