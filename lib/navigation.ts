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
  Send,
  Home,
  Clock,
} from "lucide-react";
import type { Perfil } from "@/lib/mock/types";
import type { Permissao } from "@/lib/permissoes";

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
  /** Pode `perm` em alguma unidade (responsável ou permissão avulsa). */
  temAlguma: (perm: Permissao) => boolean;
  /** Recebeu `perm` como permissão avulsa (sem contar ser responsável). */
  temAvulsa: (perm: Permissao) => boolean;
  /** Pode enviar comunicados sem ser Master (o Master usa Configurações). */
  comunicados: boolean;
}

export type BlocoNav = "uso" | "gestao" | "configuracoes";

/**
 * App dono da tela (docs/CGA.md §6.1). O menu lateral mostra só as telas
 * do app aberto: a casa (CGA) não mistura com a Frota nem com o Ponto.
 */
export type AppNav = "cga" | "frota" | "ponto";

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
  app: AppNav;
  /**
   * Também aparece, como atalho, no menu destes apps (leva à tela da casa).
   * Transição da C3 (docs/CGA.md §6.1): telas que saíram do menu da Frota
   * continuam achadas lá por um tempo. Tirar quando o pessoal já souber.
   */
  atalhoEm?: AppNav[];
  /** Depende de responsáveis/permissões (só decide depois que carregam). */
  dependeDoAcesso?: boolean;
  pode: (a: AcessoNav) => boolean;
}

const naoPortaria = (a: AcessoNav) => a.perfil !== "portaria";

export const navItems: NavItem[] = [
  {
    href: "/inicio",
    label: "Início",
    icon: Home,
    bloco: "uso",
    app: "cga",
    pode: naoPortaria,
  },
  {
    href: "/ponto",
    label: "Meu ponto",
    icon: Clock,
    bloco: "uso",
    app: "ponto",
    pode: naoPortaria,
  },
  {
    href: "/portaria",
    label: "Portaria",
    icon: DoorOpen,
    bloco: "uso",
    app: "frota",
    dependeDoAcesso: true,
    // Painel da portaria, do Master, de quem tem a frota geral (Transporte)
    // e de quem recebeu a permissão avulsa "portaria".
    pode: (a) =>
      a.perfil === "portaria" ||
      a.ehMaster ||
      a.frotaGeral ||
      a.temAvulsa("frota.portaria"),
  },
  {
    href: "/reservas",
    label: "Reservas",
    icon: CalendarDays,
    bloco: "uso",
    app: "frota",
    pode: naoPortaria,
  },
  {
    href: "/veiculos",
    label: "Veículos",
    icon: Car,
    bloco: "uso",
    app: "frota",
    pode: naoPortaria,
  },
  {
    href: "/avisos",
    label: "Avisos",
    icon: Megaphone,
    bloco: "uso",
    app: "cga",
    atalhoEm: ["frota"],
    pode: naoPortaria,
  },
  {
    href: "/equipe",
    label: "Equipe",
    icon: Users,
    bloco: "gestao",
    app: "cga",
    atalhoEm: ["frota"],
    // Todos menos a portaria: quem não gere pessoas só consulta a própria
    // secretaria (o Transporte, todas).
    pode: naoPortaria,
  },
  {
    href: "/unidades",
    label: "Unidades",
    icon: Network,
    bloco: "gestao",
    app: "cga",
    atalhoEm: ["frota"],
    dependeDoAcesso: true,
    pode: (a) => a.ehMaster || a.ehResponsavel || a.temAlguma("nucleo.unidades_editar"),
  },
  {
    href: "/motoristas",
    label: "Motoristas",
    icon: IdCard,
    bloco: "gestao",
    app: "frota",
    dependeDoAcesso: true,
    pode: (a) => a.ehMaster || a.ehResponsavel || a.frotaGeral,
  },
  {
    href: "/relatorios",
    label: "Relatórios",
    icon: BarChart3,
    bloco: "gestao",
    app: "frota",
    dependeDoAcesso: true,
    // Só o Master e o Transporte (frota geral) — decisão de 08/12/2026.
    pode: (a) => a.ehMaster || a.frotaGeral,
  },
  {
    href: "/comunicados",
    label: "Comunicados",
    icon: Send,
    bloco: "gestao",
    app: "cga",
    atalhoEm: ["frota"],
    dependeDoAcesso: true,
    // O Master gerencia em Configurações.
    pode: (a) => a.comunicados && !a.ehMaster,
  },
  {
    // Configurações da Frota (marca). Vem antes de /configuracoes só por
    // clareza: as rotas não se cruzam.
    href: "/frota/configuracoes",
    label: "Configurações",
    icon: Settings,
    bloco: "configuracoes",
    app: "frota",
    pode: (a) => a.ehMaster,
  },
  {
    href: "/configuracoes",
    label: "Configurações",
    icon: Settings,
    bloco: "configuracoes",
    app: "cga",
    pode: (a) => a.ehMaster,
  },
];

export function navItemsPara(a: AcessoNav): NavItem[] {
  return navItems.filter((item) => item.pode(a));
}

/** O item aparece no menu deste app (dele ou como atalho)? */
export function itemNoApp(item: NavItem, app: AppNav): boolean {
  return item.app === app || !!item.atalhoEm?.includes(app);
}

/** Rotas fora do menu que são da casa (CGA). */
const ROTAS_DA_CASA = ["/perfil"];

/** App dono da rota (a Frota, quando a rota não é de ninguém). */
export function appDaRota(pathname: string): AppNav {
  if (ROTAS_DA_CASA.some((r) => pathname === r || pathname.startsWith(`${r}/`))) {
    return "cga";
  }
  return navItemDaRota(pathname)?.app ?? "frota";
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
