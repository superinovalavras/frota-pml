import { cn } from "@/lib/utils";

const TAMANHO = {
  sm: "text-xs px-1.5 pt-[3px] pb-0.5 border-t-[3px] rounded-md",
  md: "text-sm px-2 pt-1 pb-0.5 border-t-4 rounded-md",
  lg: "text-xl px-3 pt-1.5 pb-1 border-t-[6px] rounded-lg",
  xl: "text-[clamp(2rem,3.4vw,4rem)] leading-none px-4 pt-2 pb-1 border-t-[10px] rounded-xl",
};

/**
 * Placa no estilo Mercosul: fundo branco, faixa azul em cima, letras
 * escuras em fonte mono. Fica igual no tema escuro, como a placa real,
 * para ser reconhecida sem precisar ler o resto.
 */
export function Placa({
  placa,
  tamanho = "md",
  className,
}: {
  placa: string;
  tamanho?: keyof typeof TAMANHO;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center justify-center border border-[#1e293b]/25 border-t-pml-blue bg-white font-mono font-bold leading-none tracking-[0.08em] text-[#0f172a] uppercase tabular-nums",
        "dark:border-white/20 dark:border-t-pml-blue",
        TAMANHO[tamanho],
        className,
      )}
      aria-label={`Placa ${placa}`}
    >
      {placa}
    </span>
  );
}
