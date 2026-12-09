"use client";

import { useCallback } from "react";
import { usePerfil } from "@/lib/perfil-context";
import { useAcesso } from "@/lib/store/acesso-context";
import { moduloLigado, useNucleo } from "@/lib/store/nucleo";
import type { AcessoNav } from "@/lib/navigation";

/**
 * Acesso da pessoa para o menu e a guarda de rota. `modulosProntos` fica
 * false até o catálogo de módulos chegar (antes disso não dá para saber
 * se uma ferramenta de equipe vale para ela).
 */
export function useAcessoNav(): { nav: AcessoNav; pronto: boolean; modulosProntos: boolean } {
  const { usuario } = usePerfil();
  const acesso = useAcesso();
  const nucleo = useNucleo();
  const ligado = useCallback(
    (modulo: string) =>
      !!nucleo &&
      moduloLigado(nucleo, usuario.secretariaId, modulo, usuario.superintendenciaId),
    [nucleo, usuario.secretariaId, usuario.superintendenciaId],
  );
  return {
    nav: {
      perfil: usuario.perfil,
      ehMaster: acesso.ehMaster,
      frotaGeral: acesso.frotaGeral,
      ehResponsavel: acesso.ehResponsavel,
      temAlguma: acesso.temAlguma,
      temAvulsa: acesso.temAvulsa,
      comunicados: acesso.comunicados,
      moduloLigado: ligado,
    },
    pronto: acesso.pronto,
    modulosProntos: !!nucleo,
  };
}
