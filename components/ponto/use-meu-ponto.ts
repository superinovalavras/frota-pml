"use client";

import { usePerfil } from "@/lib/perfil-context";
import {
  batidasValidas,
  estadoDoPonto,
  totaisDoDia,
  type Batida,
} from "@/lib/data/ponto";
import { JANELA_DESFAZER_MS, useAgora, usePonto } from "@/lib/store/ponto";

/**
 * Tudo o que o chip, o aviso e a tela precisam do ponto de hoje: estado,
 * tempos e se ainda dá para desfazer a última batida.
 */
export function useMeuPonto() {
  const { logado, usuario } = usePerfil();
  // Portaria é uma TV fixa: não bate ponto.
  const ativo = logado && usuario.perfil !== "portaria";
  const { dia, desvio, ocupado } = usePonto(ativo);
  const agora = useAgora(desvio, 5_000);
  const batidas = dia?.batidas ?? [];
  const estado = estadoDoPonto(batidas);
  const totais = totaisDoDia(batidas, agora);
  const ultima: Batida | undefined = batidasValidas(batidas).at(-1);
  const restaDesfazer =
    ultima && ultima.origem !== "gestor"
      ? Math.min(
          JANELA_DESFAZER_MS,
          Math.max(0, JANELA_DESFAZER_MS - (agora - new Date(ultima.hora).getTime())),
        )
      : 0;
  return {
    /** O ponto vale para a pessoa (módulo ligado na secretaria). */
    ligado: !!dia?.ligado,
    /** Leu o dia (sem sessão real ou na portaria, conta como lido). */
    carregado: !!dia || !ativo,
    dia: dia?.dia ?? null,
    batidas,
    estado,
    totais,
    /** Hora do servidor (estimada), em ms, atualizada a cada 5 s. */
    agora,
    ultima,
    /** Segundos que faltam para o "Desfazer" sumir (0 = já passou). */
    restaDesfazer: Math.ceil(restaDesfazer / 1000),
    ocupado,
  };
}
