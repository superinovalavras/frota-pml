import { Car, Clock, Home, Search, type LucideIcon } from "lucide-react";
import type { IdMarca } from "@/lib/sistema";
import { appDaRota, type AppNav } from "@/lib/navigation";

/**
 * Apps da barra superior da CGA (docs/CGA.md §6.1). Cada um é um mundo à
 * parte: marca e menu lateral próprios. Módulo novo entra aqui com o id do
 * módulo (tabela modulos) e só aparece para quem tem o módulo ligado na
 * secretaria (o Master vê todos os disponíveis).
 */
export interface Ferramenta {
  id: string;
  rotulo: string;
  icone: LucideIcon;
  /** Rota de entrada. */
  href: string;
  /** Marca mostrada no menu lateral e no título da aba. */
  marca: IdMarca;
  /** App dono das telas (lib/navigation.ts). */
  app: AppNav;
  /** Módulo que precisa estar ligado; sem módulo = sempre. */
  modulo?: string;
}

export const FERRAMENTAS: Ferramenta[] = [
  {
    id: "inicio",
    rotulo: "Início",
    icone: Home,
    href: "/inicio",
    marca: "cga",
    app: "cga",
  },
  {
    id: "frota",
    rotulo: "Frota",
    icone: Car,
    href: "/reservas",
    marca: "frota",
    app: "frota",
    modulo: "frota",
  },
  {
    id: "ponto",
    rotulo: "Ponto",
    icone: Clock,
    href: "/ponto",
    marca: "ponto",
    app: "ponto",
    modulo: "ponto",
  },
  {
    id: "consultas",
    rotulo: "Consultas",
    icone: Search,
    href: "/consultas",
    marca: "consultas",
    app: "consultas",
    modulo: "consultas",
  },
];

/** App aberto nesta rota (Frota por padrão). */
export function ferramentaDaRota(pathname: string): Ferramenta {
  const app = appDaRota(pathname);
  return (
    FERRAMENTAS.find((f) => f.app === app) ??
    FERRAMENTAS.find((f) => f.id === "frota")!
  );
}
