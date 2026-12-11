"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Campo de senha com o botão "Mostrar" escrito por extenso (não só o ícone
 * do olho), para quem tem pouca prática conferir o que digitou.
 */
export function CampoSenha({
  className,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "type">) {
  const [visivel, setVisivel] = useState(false);
  return (
    <div className="relative">
      <Input
        {...props}
        type={visivel ? "text" : "password"}
        className={cn("pr-28", className)}
      />
      <button
        type="button"
        onClick={() => setVisivel((v) => !v)}
        aria-pressed={visivel}
        aria-controls={props.id}
        className="absolute inset-y-0 right-0 flex min-w-24 items-center justify-center gap-1.5 rounded-r-lg px-3 text-sm font-medium text-primary outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 dark:text-foreground"
      >
        {visivel ? (
          <EyeOff className="size-4" aria-hidden />
        ) : (
          <Eye className="size-4" aria-hidden />
        )}
        {visivel ? "Esconder" : "Mostrar"}
      </button>
    </div>
  );
}
