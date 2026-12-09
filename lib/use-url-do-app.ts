"use client";

import { useCallback, useSyncExternalStore } from "react";
import { urlDoApp } from "@/lib/enderecos";

const nada = () => () => {};

/**
 * `(app, href) → link` para o endereço do app (lib/enderecos.ts). No
 * servidor e na hidratação devolve o href puro; no navegador, o endereço.
 */
export function useUrlDoApp(): (app: string, href: string) => string {
  const host = useSyncExternalStore(
    nada,
    () => window.location.host,
    () => null,
  );
  return useCallback((app, href) => urlDoApp(app, href, host), [host]);
}
