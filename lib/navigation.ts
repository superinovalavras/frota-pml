import type { LucideIcon } from "lucide-react";
import {
  CalendarDays,
  Car,
  IdCard,
  BarChart3,
  Megaphone,
  DoorOpen,
  Users,
  Network,
  Settings,
} from "lucide-react";
import type { Perfil } from "@/lib/mock/types";

/**
 * O menu segue o ACESSO da pessoa (árvore de unidades, frota geral, Master),
 * não o nível da função. Quem é responsável por uma unidade vê o bloco
 * Gestão mesmo que a função dela seja de servidor.
 */
export interface AcessoNav {
  perfil: Perfil;
  ehMaster: boolean;
  frotaGeral: boolean;
  ehResponsavel: boolean;
}

export type BlocoNav = "uso" | "gestao" | "configuracoes";

export const ROTULO_BLOCO: Record<BlocoNav, string> = {
  uso: "Uso",
  gestao: "Gestão",
  configuracoes: "Configurações",
};

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  bloco: BlocoNav;
  /** Depende de responsáveis/permissões (só decide depois que carregam). */
  dependeDoAcesso?: boolean;
  pode: (a: AcessoNav) => boolean;
}

const naoPortaria = (a: AcessoNav) => a.perfil !== "portaria";

export const navItems: NavItem[] = [
  {
    href: "/portaria",
    label: "Portaria",
    icon: DoorOpen,
    bloco: "uso",
    dependeDoAcesso: true,
    // Painel da portaria, do Master e de quem tem a frota geral (Transporte).
    pode: (a) => a.perfil === "portaria" || a.ehMaster || a.frotaGeral,
  },
  {
    href: "/reservas",
    label: "Reservas",
    icon: CalendarDays,
    bloco: "uso",
    pode: naoPortaria,
  },
  {
    href: "/veiculos",
    label: "Veículos",
    icon: Car,
    bloco: "uso",
    pode: naoPortaria,
  },
  {
    href: "/avisos",
    label: "Avisos",
    icon: Megaphone,
    bloco: "uso",
    pode: naoPortaria,
  },
  {
    href: "/equipe",
    label: "Equipe",
    icon: Users,
    bloco: "gestao",
    dependeDoAcesso: true,
    pode: (a) => a.ehMaster || a.ehResponsavel,
  },
  {
    href: "/unidades",
    label: "Unidades",
    icon: Network,
    bloco: "gestao",
    dependeDoAcesso: true,
    pode: (a) => a.ehMaster || a.ehResponsavel,
  },
  {
    href: "/motoristas",
    label: "Motoristas",
    icon: IdCard,
    bloco: "gestao",
    dependeDoAcesso: true,
    pode: (a) => a.ehMaster || a.ehResponsavel || a.frotaGeral,
  },
  {
    href: "/relatorios",
    label: "Relatórios",
    icon: BarChart3,
    bloco: "gestao",
    dependeDoAcesso: true,
    pode: (a) => a.ehMaster || a.ehResponsavel || a.frotaGeral,
  },
  {
    href: "/configuracoes",
    label: "Configurações",
    icon: Settings,
    bloco: "configuracoes",
    pode: (a) => a.ehMaster,
  },
];

export function navItemsPara(a: AcessoNav): NavItem[] {
  return navItems.filter((item) => item.pode(a));
}

/** O item do menu que cobre esta rota (prefixo), se houver. */
export function navItemDaRota(pathname: string): NavItem | undefined {
  return navItems.find(
    (n) => pathname === n.href || pathname.startsWith(`${n.href}/`),
  );
}

/**
 * Rota inicial ("casa"). A portaria é observador e não tem acesso às
 * reservas — cai no painel dela. Os demais vão para as Reservas.
 */
export function rotaInicialParaPerfil(perfil: Perfil): string {
  return perfil === "portaria" ? "/portaria" : "/reservas";
}
