"use client";

import { useEffect, useState } from "react";
import {
  carregarMeuPeriodo,
  inicioDaSemana,
  limitesDoMes,
  somarDias,
  type PeriodoPonto,
} from "@/lib/data/ponto";

type Leitura = { chave: string; periodo: PeriodoPonto | null; erro: string | null };

/**
 * Lê do banco a jornada e as batidas de um intervalo. `versao` muda quando
 * o ponto de hoje muda (nova batida, desfazer), para ler de novo.
 */
function usePeriodo(de: string | null, ate: string | null, versao: string) {
  const chave = de && ate ? `${de}|${ate}|${versao}` : "";
  const [leitura, setLeitura] = useState<Leitura>({ chave: "", periodo: null, erro: null });
  useEffect(() => {
    if (!de || !ate) return;
    let vivo = true;
    carregarMeuPeriodo(de, ate)
      .then((periodo) => vivo && setLeitura({ chave, periodo, erro: null }))
      .catch(
        (e) =>
          vivo &&
          setLeitura({ chave, periodo: null, erro: e instanceof Error ? e.message : String(e) }),
      );
    return () => {
      vivo = false;
    };
  }, [de, ate, chave]);
  // Mantém a leitura anterior enquanto a nova chega (sem piscar a tela).
  return { periodo: leitura.periodo, erro: leitura.erro, lendo: leitura.chave !== chave };
}

/**
 * Semana (com folga para trás, para saber se o último dia útil ficou
 * aberto) e o mês escolhido. `hoje` vem do servidor.
 */
export function usePeriodoPonto(hoje: string | null, mes: string | null, versao: string) {
  const semanaDe = hoje ? somarDias(inicioDaSemana(hoje), -3) : null;
  const semanaAte = hoje ? somarDias(inicioDaSemana(hoje), 6) : null;
  const limites = mes ? limitesDoMes(mes) : null;
  const semana = usePeriodo(semanaDe, semanaAte, versao);
  const doMes = usePeriodo(limites?.de ?? null, limites?.ate ?? null, versao);
  return { semana, mes: doMes };
}
