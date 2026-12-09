"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  baterPonto,
  carregarMeuDia,
  desfazerBatida,
  type DiaPonto,
  type TipoBatida,
} from "@/lib/data/ponto";
import { notificarErro } from "@/lib/notificacoes";

/**
 * Estado do ponto de hoje, um só para o chip da barra, o aviso de entrada
 * e a tela Meu ponto. A hora vem do banco; `desvio` acerta o relógio do
 * aparelho com o do servidor para o contador e o "Desfazer".
 */
type Estado = {
  dia: DiaPonto | null;
  /** hora do servidor − hora do aparelho, em ms. */
  desvio: number;
  /** Uma batida (ou desfazer) a caminho. */
  ocupado: boolean;
};

let estado: Estado = { dia: null, desvio: 0, ocupado: false };
const ouvintes = new Set<() => void>();
let carregando: Promise<void> | null = null;

function mudar(parcial: Partial<Estado>) {
  estado = { ...estado, ...parcial };
  ouvintes.forEach((f) => f());
}

function inscrever(f: () => void) {
  ouvintes.add(f);
  return () => {
    ouvintes.delete(f);
  };
}

/** Lê o dia de novo do banco (uma leitura por vez). */
export function recarregarPonto(): Promise<void> {
  carregando ??= carregarMeuDia()
    .then((dia) => {
      mudar({ dia, desvio: new Date(dia.agora).getTime() - Date.now() });
    })
    .catch((e) => {
      console.error("Falha ao ler o ponto", e);
    })
    .finally(() => {
      carregando = null;
    });
  return carregando;
}

/** Esquece o estado (troca de pessoa / saída). */
export function limparPonto() {
  mudar({ dia: null, desvio: 0, ocupado: false });
}

async function acao(f: () => Promise<void>, falha: string): Promise<boolean> {
  if (estado.ocupado) return false;
  mudar({ ocupado: true });
  try {
    await f();
    return true;
  } catch (e) {
    notificarErro(falha, e instanceof Error ? e.message : String(e));
    return false;
  } finally {
    await recarregarPonto();
    mudar({ ocupado: false });
  }
}

export function bater(tipo: TipoBatida): Promise<boolean> {
  return acao(() => baterPonto(tipo), "Não deu para registrar o ponto");
}

export function desfazer(): Promise<boolean> {
  return acao(desfazerBatida, "Não deu para desfazer");
}

const vazio: Estado = { dia: null, desvio: 0, ocupado: false };

/**
 * Ponto de hoje da pessoa logada. `ativo` = há sessão real (no modo
 * demonstração não há ponto). Relê ao voltar para a aba e a cada 5 min.
 */
export function usePonto(ativo: boolean): Estado {
  const e = useSyncExternalStore(
    inscrever,
    () => estado,
    () => vazio,
  );
  useEffect(() => {
    if (!ativo) {
      limparPonto();
      return;
    }
    void recarregarPonto();
    const aoVoltar = () => {
      if (document.visibilityState === "visible") void recarregarPonto();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    const t = setInterval(() => void recarregarPonto(), 5 * 60_000);
    return () => {
      document.removeEventListener("visibilitychange", aoVoltar);
      clearInterval(t);
    };
  }, [ativo]);
  return ativo ? e : vazio;
}

/** Hora do servidor (estimada), atualizada a cada `passoMs`. */
export function useAgora(desvio: number, passoMs = 15_000): number {
  // Guarda a hora do aparelho; o acerto com o servidor é feito na leitura.
  const [local, setLocal] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setLocal(Date.now()), passoMs);
    return () => clearInterval(t);
  }, [passoMs]);
  return local + desvio;
}

/** Janela para desfazer a última batida, em ms. */
export const JANELA_DESFAZER_MS = 60_000;
