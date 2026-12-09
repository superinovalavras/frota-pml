import { Car, Clock, Home, type LucideIcon } from "lucide-react";
import type { IdMarca } from "@/lib/sistema";

/**
 * Ferramentas da barra superior da CGA. Cada módulo novo entra aqui com o
 * id do módulo (tabela modulos) e só aparece para quem tem o módulo ligado
 * na secretaria (o Master vê todos os disponíveis).
 */
export interface Ferramenta {
  id: string;
  rotulo: string;
  icone: LucideIcon;
  /** Rota de entrada. */
  href: string;
  /** Marca mostrada no menu lateral e no título da aba. */
  marca: IdMarca;
  /** Módulo que precisa estar ligado; sem módulo = sempre. */
  modulo?: string;
  /** A rota atual pertence a esta ferramenta? */
  cobre: (pathname: string) => boolean;
}

export const FERRAMENTAS: Ferramenta[] = [
  {
    id: "inicio",
    rotulo: "Início",
    icone: Home,
    href: "/inicio",
    marca: "cga",
    cobre: (p) => p === "/inicio",
  },
  {
    id: "frota",
    rotulo: "Frota",
    icone: Car,
    href: "/reservas",
    marca: "frota",
    modulo: "frota",
    // Por enquanto as telas de pessoas e configurações moram junto da Frota.
    cobre: (p) => p !== "/inicio" && !ehRotaDoPonto(p),
  },
  {
    id: "ponto",
    rotulo: "Ponto",
    icone: Clock,
    href: "/ponto",
    marca: "ponto",
    modulo: "ponto",
    cobre: ehRotaDoPonto,
  },
];

function ehRotaDoPonto(p: string): boolean {
  return p === "/ponto" || p.startsWith("/ponto/");
}

/** Ferramenta da rota atual (Frota por padrão). */
export function ferramentaDaRota(pathname: string): Ferramenta {
  return (
    FERRAMENTAS.find((f) => f.cobre(pathname)) ??
    FERRAMENTAS.find((f) => f.id === "frota")!
  );
}
