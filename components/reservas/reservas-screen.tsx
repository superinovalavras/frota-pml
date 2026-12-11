"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, List, Hourglass, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { Segmentado } from "@/components/segmentado";
import {
  AgendaSemanal,
  LegendaStatus,
  ResumoFrota,
} from "@/components/agenda/agenda-semanal";
import { AgendamentosScreen } from "@/components/agendamentos/agendamentos-screen";
import { AgendamentoForm } from "@/components/agendamentos/agendamento-form";
import { useReservasParaAprovar } from "@/lib/store/reservas-pendentes";
import { useAcesso } from "@/lib/store/acesso-context";
import { CLASSE_TOM } from "@/lib/status-visual";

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
  const abrir = params.get("abrir") ?? undefined;
  const pendentes = useReservasParaAprovar().length;
  const { pronto, temAlguma, frotaGeral, ehMaster } = useAcesso();
  const [criando, setCriando] = useState(false);

  // Quem não aprova nada (nem Master, nem frota geral, nem responsável ou
  // permissão avulsa) começa vendo só as próprias reservas.
  const aprovaAlgo = ehMaster || frotaGeral || temAlguma("frota.reservas_aprovar");
  const soMinhas = pronto && !aprovaAlgo;
  const chaveVisao = pronto ? (soMinhas ? "minhas" : "todas") : "carregando";

  function ir(novoModo: Modo, novoFiltro?: string) {
    const q = new URLSearchParams();
    if (novoModo === "lista") q.set("modo", "lista");
    if (novoFiltro) q.set("filtro", novoFiltro);
    const qs = q.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <div className="pb-24 md:pb-0">
      <PageHeader
        className="px-4 md:px-6 pt-6 pb-4"
        titulo="Reservas"
        descricao={
          modo === "calendario"
            ? "Veja a semana dos veículos e peça uma reserva."
            : "Todas as reservas em lista, com filtros."
        }
        acao={
          <>
            {pendentes > 0 && (
              <button
                type="button"
                onClick={() => ir("lista", "aprovar")}
                className={cn(
                  "inline-flex h-11 sm:h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors outline-none hover:brightness-95 focus-visible:ring-3 focus-visible:ring-ring/50",
                  CLASSE_TOM.aguardando.chip,
                )}
              >
                <Hourglass className="size-4" aria-hidden />
                {pendentes} {pendentes === 1 ? "reserva" : "reservas"} para confirmar
              </button>
            )}
            <Button
              size="lg"
              className="hidden md:inline-flex"
              onClick={() => setCriando(true)}
            >
              <Plus />
              Nova reserva
            </Button>
          </>
        }
      />

      <div className="px-4 md:px-6 pb-2">
        <Segmentado
          rotulo="Modo de exibição"
          valor={modo}
          onChange={(m) => ir(m)}
          className="w-full sm:w-auto"
          opcoes={[
            { valor: "calendario", rotulo: "Calendário", icone: CalendarDays },
            { valor: "lista", rotulo: "Lista", icone: List },
          ]}
        />
      </div>

      {modo === "calendario" ? (
        <>
          <ResumoFrota />
          <AgendaSemanal
            key={chaveVisao}
            escopoInicial={soMinhas ? "minhas" : "todas"}
          />
          <LegendaStatus />
        </>
      ) : (
        // key: trocar o atalho (filtro) reabre a lista já filtrada.
        <AgendamentosScreen
          key={`${filtro ?? "padrao"}-${chaveVisao}`}
          embutido
          escopoInicial={filtro ?? (soMinhas ? "minhas" : undefined)}
          abrirId={abrir}
        />
      )}

      {/* Celular: o botão principal fica sempre à mão, embaixo. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
        <Button size="lg" className="w-full" onClick={() => setCriando(true)}>
          <Plus />
          Nova reserva
        </Button>
      </div>

      <AgendamentoForm
        aberto={criando}
        agendamento={null}
        onClose={() => setCriando(false)}
      />
    </div>
  );
}
