import { Car, Home, type LucideIcon } from "lucide-react";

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
    cobre: (p) => p === "/inicio",
  },
  {
    id: "frota",
    rotulo: "Frota",
    icone: Car,
    href: "/reservas",
    modulo: "frota",
    // Por enquanto as telas de pessoas e configurações moram junto da Frota.
    cobre: (p) => p !== "/inicio",
  },
];
