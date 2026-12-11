"use client";

import { useSyncExternalStore } from "react";

/**
 * Tema da interface (preferência da pessoa, guardada só no navegador —
 * não vai para o banco). "sistema" segue o claro/escuro do aparelho.
 */
export type Tema = "claro" | "escuro" | "sistema";

import { CHAVE_TEMA } from "@/lib/tema-script";
const EVENTO = "frota-tema-mudou";

export function lerTema(): Tema {
  try {
    const t = localStorage.getItem(CHAVE_TEMA);
    // Padrão claro (guia da CGA: fundo claro); o escuro e o "igual ao
    // aparelho" ficam para quem escolher no menu do usuário › Aparência.
    return t === "escuro" || t === "sistema" ? t : "claro";
  } catch {
    return "claro";
  }
}

export function aplicarTema(t: Tema) {
  const escuro =
    t === "escuro" ||
    (t === "sistema" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", escuro);
}

export function definirTema(t: Tema) {
  try {
    localStorage.setItem(CHAVE_TEMA, t);
  } catch {
    /* navegador sem armazenamento: vale só nesta visita */
  }
  aplicarTema(t);
  window.dispatchEvent(new Event(EVENTO));
}

function assinar(aviso: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const aoMudarSistema = () => {
    aplicarTema(lerTema());
    aviso();
  };
  window.addEventListener(EVENTO, aviso);
  window.addEventListener("storage", aoMudarSistema);
  mq.addEventListener("change", aoMudarSistema);
  return () => {
    window.removeEventListener(EVENTO, aviso);
    window.removeEventListener("storage", aoMudarSistema);
    mq.removeEventListener("change", aoMudarSistema);
  };
}

export function useTema(): [Tema, (t: Tema) => void] {
  const tema = useSyncExternalStore(assinar, lerTema, () => "claro" as Tema);
  return [tema, definirTema];
}
