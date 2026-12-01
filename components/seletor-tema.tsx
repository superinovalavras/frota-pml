"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTema, type Tema } from "@/lib/tema";

export const OPCOES_TEMA: { valor: Tema; rotulo: string; icone: typeof Sun }[] =
  [
    { valor: "claro", rotulo: "Claro", icone: Sun },
    { valor: "escuro", rotulo: "Escuro", icone: Moon },
    { valor: "sistema", rotulo: "Igual ao aparelho", icone: Monitor },
  ];

/** Botões grandes Claro / Escuro / Igual ao aparelho (tela de Perfil). */
export function SeletorTema({ className }: { className?: string }) {
  const [tema, setTema] = useTema();
  return (
    <div
      role="radiogroup"
      aria-label="Aparência"
      className={cn("grid gap-2 sm:grid-cols-3", className)}
    >
      {OPCOES_TEMA.map(({ valor, rotulo, icone: Icone }) => {
        const ativo = tema === valor;
        return (
          <button
            key={valor}
            type="button"
            role="radio"
            aria-checked={ativo}
            onClick={() => setTema(valor)}
            className={cn(
              "flex h-12 items-center gap-2 rounded-xl border px-4 text-[0.9375rem] font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              ativo
                ? "border-primary bg-primary/10 text-primary dark:text-foreground"
                : "border-border bg-card hover:bg-muted",
            )}
          >
            <Icone className="size-5" aria-hidden />
            {rotulo}
          </button>
        );
      })}
    </div>
  );
}
