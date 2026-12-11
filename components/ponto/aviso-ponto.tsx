"use client";

import { useState } from "react";
import { Clock, Coffee, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { bater } from "@/lib/store/ponto";
import { useMeuPonto } from "@/components/ponto/use-meu-ponto";

/** Segunda a sexta (a jornada configurável chega na etapa P2). */
function diaUtil(dia: string): boolean {
  const d = new Date(`${dia}T12:00:00Z`).getUTCDay();
  return d >= 1 && d <= 5;
}

/**
 * Aviso no alto da CGA: "Você ainda não abriu o ponto hoje" (dia útil, sem
 * nenhuma batida) ou "Você está em intervalo". Um clique registra. "Agora
 * não" esconde até a próxima vez que o aviso mudar.
 */
export function AvisoPonto() {
  const p = useMeuPonto();
  const [dispensado, setDispensado] = useState<string | null>(() =>
    typeof window === "undefined"
      ? null
      : sessionStorage.getItem("ponto.aviso.dispensado"),
  );

  if (!p.ligado || !p.dia) return null;

  const semEntrada =
    p.estado === "fechado" && p.batidas.every((b) => b.desfeitaEm) && diaUtil(p.dia);
  const emIntervalo = p.estado === "intervalo";
  if (!semEntrada && !emIntervalo) return null;

  const chave = `${p.dia}:${p.estado}:${p.ultima?.id ?? 0}`;
  if (dispensado === chave) return null;

  function dispensar() {
    sessionStorage.setItem("ponto.aviso.dispensado", chave);
    setDispensado(chave);
  }

  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-primary/5 px-3 py-2.5 sm:px-4 md:px-6"
    >
      <span className="flex min-w-0 flex-1 items-center gap-2 text-sm font-medium">
        {semEntrada ? (
          <>
            <Clock className="size-4 shrink-0 text-primary" />
            Você ainda não abriu o ponto hoje.
          </>
        ) : (
          <>
            <Coffee className="size-4 shrink-0 text-st-aguardando" />
            Você está em intervalo.
          </>
        )}
      </span>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          disabled={p.ocupado}
          onClick={() => void bater(semEntrada ? "entrada" : "intervalo_fim")}
        >
          {semEntrada ? "Abrir ponto agora" : "Voltar do intervalo"}
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={dispensar}
          aria-label="Agora não"
          title="Agora não"
        >
          <X />
        </Button>
      </div>
    </div>
  );
}
