"use client";

import { useMemo } from "react";
import { useAgendamentos } from "@/lib/store/agendamentos-context";
import { useVeiculos } from "@/lib/store/veiculos-context";
import { useAcesso } from "@/lib/store/acesso-context";
import type { Agendamento } from "@/lib/mock/types";

/**
 * Reservas pendentes que a pessoa logada pode aprovar: as dos veículos que
 * ela pode aprovar (responsável pela unidade do carro, frota geral, Master
 * ou permissão avulsa "aprovar reservas").
 */
export function useReservasParaAprovar(): Agendamento[] {
  const { agendamentos } = useAgendamentos();
  const { veiculos } = useVeiculos();
  const { podeNoVeiculo } = useAcesso();
  return useMemo(() => {
    const porId = new Map(veiculos.map((v) => [v.id, v]));
    return agendamentos.filter((a) => {
      if (a.status !== "pendente") return false;
      const v = porId.get(a.veiculoId);
      return !!v && podeNoVeiculo("frota.reservas_aprovar", v);
    });
  }, [agendamentos, veiculos, podeNoVeiculo]);
}
