"use client";

import { useMemo } from "react";
import { useAgendamentos } from "@/lib/store/agendamentos-context";
import { useVeiculos } from "@/lib/store/veiculos-context";
import { useAcesso } from "@/lib/store/acesso-context";
import type { Agendamento } from "@/lib/mock/types";

/**
 * Reservas pendentes que a pessoa logada pode aprovar: as dos veículos que
 * ela gere (responsável pela unidade do carro, frota geral ou Master).
 */
export function useReservasParaAprovar(): Agendamento[] {
  const { agendamentos } = useAgendamentos();
  const { veiculos } = useVeiculos();
  const { gereVeiculo } = useAcesso();
  return useMemo(() => {
    const porId = new Map(veiculos.map((v) => [v.id, v]));
    return agendamentos.filter((a) => {
      if (a.status !== "pendente") return false;
      const v = porId.get(a.veiculoId);
      return !!v && gereVeiculo(v);
    });
  }, [agendamentos, veiculos, gereVeiculo]);
}
