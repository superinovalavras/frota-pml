"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, List, Hourglass } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AgendaSemanal,
  LegendaStatus,
  ResumoFrota,
} from "@/components/agenda/agenda-semanal";
import { AgendamentosScreen } from "@/components/agendamentos/agendamentos-screen";
import { useReservasParaAprovar } from "@/lib/store/reservas-pendentes";

type Modo = "calendario" | "lista";

/**
 * Reservas = a antiga Agenda (calendário semanal) + os antigos Agendamentos
 * (lista com filtros). O modo fica na URL (?modo=lista) para o link antigo
 * /agendamentos e o atalho de pendentes caírem direto na lista.
 */
export function ReservasScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const modo: Modo = params.get("modo") === "lista" ? "lista" : "calendario";
  const filtro = params.get("filtro") ?? undefined;
  const pendentes = useReservasParaAprovar().length;

  function ir(novoModo: Modo, novoFiltro?: string) {
    const q = new URLSearchParams();
    if (novoModo === "lista") q.set("modo", "lista");
    if (novoFiltro) q.set("filtro", novoFiltro);
    const qs = q.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <div>
      <div className="px-4 md:px-6 pt-6 pb-4 flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold">Reservas</h1>
          <p className="text-sm text-muted-foreground">
            {modo === "calendario"
              ? "Semana da frota no calendário."
              : "Lista detalhada, com filtros."}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {pendentes > 0 && (
            <button
              type="button"
              onClick={() => ir("lista", "aprovar")}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-amber-300 bg-amber-50 text-amber-900 text-sm font-medium hover:bg-amber-100 transition-colors dark:bg-amber-500/10 dark:text-amber-200 dark:border-amber-500/30"
            >
              <Hourglass className="size-4" />
              {pendentes} aguardando sua aprovação
            </button>
          )}
          <div
            role="tablist"
            aria-label="Modo de exibição"
            className="inline-flex rounded-full border bg-muted/40 p-1"
          >
            <BotaoModo
              ativo={modo === "calendario"}
              onClick={() => ir("calendario")}
              icon={CalendarDays}
              rotulo="Calendário"
            />
            <BotaoModo
              ativo={modo === "lista"}
              onClick={() => ir("lista")}
              icon={List}
              rotulo="Lista"
            />
          </div>
        </div>
      </div>

      {modo === "calendario" ? (
        <>
          <ResumoFrota />
          <AgendaSemanal />
          <LegendaStatus />
        </>
      ) : (
        // key: trocar o atalho (filtro) reabre a lista já filtrada.
        <AgendamentosScreen key={filtro ?? "todos"} embutido escopoInicial={filtro} />
      )}
    </div>
  );
}

function BotaoModo({
  ativo,
  onClick,
  icon: Icon,
  rotulo,
}: {
  ativo: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  rotulo: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={ativo}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-sm font-medium transition-colors",
        ativo
          ? "bg-background text-primary shadow-sm"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon className="size-4" />
      {rotulo}
    </button>
  );
}
