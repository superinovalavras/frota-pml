"use client";

import { useCallback, useEffect, useState } from "react";
import { usePerfil } from "@/lib/perfil-context";
import { useAcesso } from "@/lib/store/acesso-context";
import { moduloLigado, useNucleo } from "@/lib/store/nucleo";
import type { AcessoNav } from "@/lib/navigation";
import { participoDeAlgumaSprint } from "@/lib/data/sprint";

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
  // Participa de alguma sprint (o item Sprint vale para o convidado de
  // outra secretaria). Só confere quando chega o perfil de verdade.
  const [sprintDe, setSprintDe] = useState<{ id: string; sim: boolean } | null>(null);
  useEffect(() => {
    if (!usuario.id || usuario.id === "fallback") return;
    let vivo = true;
    participoDeAlgumaSprint(usuario.id).then((sim) => {
      if (vivo) setSprintDe({ id: usuario.id, sim });
    });
    return () => {
      vivo = false;
    };
  }, [usuario.id]);
  const participaDeSprint = sprintDe?.id === usuario.id ? sprintDe.sim : null;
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
      participaDeSprint,
    },
    pronto: acesso.pronto,
    modulosProntos: !!nucleo,
  };
}
