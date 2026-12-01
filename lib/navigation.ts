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
    // Painel da portaria, do Master, de quem tem a frota geral (Transporte)
    // e de quem recebeu a permissão avulsa "portaria".
    pode: (a) =>
      a.perfil === "portaria" ||
      a.ehMaster ||
      a.frotaGeral ||
      a.temAvulsa("portaria"),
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
    pode: (a) =>
      a.ehMaster ||
      a.ehResponsavel ||
      a.temAlguma("pessoas_cadastrar") ||
      a.temAlguma("pessoas_editar") ||
      a.temAlguma("pessoas_desativar"),
  },
  {
    href: "/unidades",
    label: "Unidades",
    icon: Network,
    bloco: "gestao",
    dependeDoAcesso: true,
    pode: (a) => a.ehMaster || a.ehResponsavel || a.temAlguma("unidades_editar"),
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
    pode: (a) =>
      a.ehMaster || a.ehResponsavel || a.frotaGeral || a.temAlguma("relatorios"),
  },
  {
    href: "/comunicados",
    label: "Comunicados",
    icon: Send,
    bloco: "gestao",
    dependeDoAcesso: true,
    // O Master gerencia em Configurações.
    pode: (a) => a.comunicados && !a.ehMaster,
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
