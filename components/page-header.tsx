import { cn } from "@/lib/utils";

/**
 * Cabeçalho padrão das telas: título, uma frase de apoio e, à direita,
 * a ação principal (no máximo uma em destaque).
 */
export function PageHeader({
  titulo,
  descricao,
  icone,
  acao,
  className,
}: {
  titulo: React.ReactNode;
  descricao?: React.ReactNode;
  icone?: React.ReactNode;
  acao?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-end justify-between gap-x-4 gap-y-3",
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="flex items-center gap-2 text-[1.75rem] leading-tight font-extrabold tracking-tight">
          {icone}
          {titulo}
        </h1>
        {descricao && (
          <p className="mt-1 text-[0.9375rem] text-muted-foreground">
            {descricao}
          </p>
        )}
      </div>
      {acao && <div className="flex flex-wrap items-center gap-2">{acao}</div>}
    </div>
  );
}
