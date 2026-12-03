"use client";

import { Car, AlertTriangle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { CLASSE_TOM } from "@/lib/status-visual";
import { StatusChip } from "@/components/status-chip";
import { Placa } from "@/components/placa";
import type { Veiculo } from "@/lib/mock/types";

interface Props {
  veiculo: Veiculo;
  onClick: () => void;
}

/**
 * Card do veículo com altura consistente:
 * - Foto sempre na MESMA altura (h-44), com a situação por cima.
 * - Nome em até duas linhas e a placa no estilo Mercosul ao lado.
 * - Observação (ex.: defeito) em caixa no tom de manutenção; o espaço fica
 *   reservado para alinhar os cards lado a lado mesmo sem observação.
 */
export function VeiculoCard({ veiculo, onClick }: Props) {
  const nome = [veiculo.marca, veiculo.modelo].filter(Boolean).join(" ");
  const aviso = CLASSE_TOM.manutencao;

  return (
    <Card
      role="button"
      tabIndex={0}
      aria-label={`${nome || "Veículo"}, placa ${veiculo.placa}`}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      className="flex cursor-pointer flex-col gap-0 overflow-hidden p-0 transition-shadow hover:shadow-md hover:ring-primary/40 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div className="relative h-44 w-full shrink-0 bg-muted/50">
        {veiculo.fotoUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={veiculo.fotoUrl}
            alt={nome}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-muted-foreground/60">
            <Car className="size-12" />
          </div>
        )}
        <StatusChip
          veiculo={veiculo.status}
          className="absolute top-2.5 left-2.5 shadow-sm"
        />
      </div>

      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 min-h-[2.5rem] text-base leading-tight font-semibold">
            {nome || "Sem nome"}
          </h3>
          <Placa placa={veiculo.placa} tamanho="sm" className="shrink-0" />
        </div>

        <div className="min-h-[2.5rem]">
          {veiculo.observacoes && (
            <div
              className={cn(
                "flex items-start gap-1.5 rounded-lg border px-2.5 py-1.5",
                aviso.bloco,
              )}
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <p className="line-clamp-3 text-sm leading-snug font-medium">
                {veiculo.observacoes}
              </p>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
