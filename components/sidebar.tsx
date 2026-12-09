"use client";

import { createContext, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { usePerfil } from "@/lib/perfil-context";
import { useBranding } from "@/lib/store/branding-context";
import { useAcesso } from "@/lib/store/acesso-context";
import { useReservasParaAprovar } from "@/lib/store/reservas-pendentes";
import {
  ROTULO_BLOCO,
  navItemsPara,
  itemNoApp,
  type BlocoNav,
  type NavItem,
} from "@/lib/navigation";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { MARCAS } from "@/lib/sistema";
import { ferramentaDaRota } from "@/lib/ferramentas";
import { useUrlDoApp } from "@/lib/use-url-do-app";

interface SidebarMobileCtx {
  aberto: boolean;
  abrir: () => void;
  fechar: () => void;
}

const SidebarMobileContext = createContext<SidebarMobileCtx | null>(null);

export function SidebarMobileProvider({ children }: { children: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const value = useMemo<SidebarMobileCtx>(
    () => ({
      aberto,
      abrir: () => setAberto(true),
      fechar: () => setAberto(false),
    }),
    [aberto],
  );
  return (
    <SidebarMobileContext.Provider value={value}>
      {children}
    </SidebarMobileContext.Provider>
  );
}

export function useSidebarMobile(): SidebarMobileCtx {
  const ctx = useContext(SidebarMobileContext);
  if (!ctx) {
    // Fallback no-op para evitar crash se o provider faltar (ex.: rota auth).
    return { aberto: false, abrir: () => {}, fechar: () => {} };
  }
  return ctx;
}

export function Sidebar() {
  const { usuario } = usePerfil();
  const acesso = useAcesso();
  const items = navItemsPara({
    perfil: usuario.perfil,
    ehMaster: acesso.ehMaster,
    frotaGeral: acesso.frotaGeral,
    ehResponsavel: acesso.ehResponsavel,
    temAlguma: acesso.temAlguma,
    temAvulsa: acesso.temAvulsa,
    comunicados: acesso.comunicados,
  });
  const { aberto, fechar } = useSidebarMobile();

  return (
    <>
      <aside className="hidden md:flex md:flex-col md:w-64 border-r bg-sidebar text-sidebar-foreground">
        <ConteudoSidebar items={items} />
      </aside>

      <Sheet open={aberto} onOpenChange={(o) => !o && fechar()}>
        <SheetContent
          side="left"
          className="w-72 p-0 bg-sidebar text-sidebar-foreground"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Menu de navegação</SheetTitle>
          </SheetHeader>
          <div className="h-full flex flex-col" onClick={fechar}>
            <ConteudoSidebar items={items} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

const BLOCOS: BlocoNav[] = ["uso", "gestao", "configuracoes"];

function ConteudoSidebar({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const { logoUrl: logoFrota } = useBranding();
  // A casa (CGA) e cada ferramenta mostram a própria marca. A logo
  // personalizada (Configurações › Marca) é da Frota.
  const ferramenta = ferramentaDaRota(pathname);
  const marca = MARCAS[ferramenta.marca];
  const logoUrl = ferramenta.marca === "frota" ? logoFrota : null;
  const pendentes = useReservasParaAprovar().length;
  // Só as telas do app aberto (a casa não mistura com a Frota nem o Ponto),
  // mais os atalhos de transição para telas da casa.
  const url = useUrlDoApp();
  // Atalhos vão para o fim de cada bloco.
  const doApp = items
    .filter((i) => itemNoApp(i, ferramenta.app))
    .sort(
      (x, y) =>
        Number(x.app !== ferramenta.app) - Number(y.app !== ferramenta.app),
    );
  const blocos = BLOCOS.map((b) => ({
    bloco: b,
    itens: doApp.filter((i) => i.bloco === b),
  })).filter((b) => b.itens.length > 0);
  return (
    <>
      <div className="px-5 pt-5 pb-3">
        <Link
          href={ferramenta.href}
          className="flex items-center gap-3 group"
          aria-label={`Ir para o início de ${marca.nome}`}
        >
          <div
            className={cn(
              "size-12 flex items-center justify-center shadow-md ring-1 transition-transform group-hover:scale-105 shrink-0 overflow-hidden",
              // Logo personalizada: círculo sem padding — a imagem preenche
              // todo o espaço (a logo é recortada em moldura redonda).
              logoUrl
                ? "rounded-full bg-white ring-border"
                : "rounded-2xl p-1 bg-white ring-border",
            )}
          >
            {logoUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={logoUrl}
                alt="Logo"
                className="w-full h-full object-cover"
              />
            ) : (
              <Image
                src={marca.simbolo}
                alt={marca.nome}
                width={48}
                height={48}
                className="w-full h-full object-contain"
                priority
              />
            )}
          </div>
          <div className="flex flex-col leading-tight min-w-0">
            <span className="font-black text-base tracking-tight uppercase">
              {marca.nome}
            </span>
            <span className="text-[11px] text-muted-foreground truncate">
              {marca.subtitulo}
            </span>
          </div>
        </Link>
        <div className="mt-3 h-1 rounded-full pml-faixa" />
      </div>

      <nav className="flex-1 px-3 py-3 space-y-4 overflow-y-auto">
        {blocos.map(({ bloco, itens }) => (
          <div key={bloco} className="space-y-1">
            {blocos.length > 1 && (
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {ROTULO_BLOCO[bloco]}
              </p>
            )}
            {itens.map((item) => {
              const ativo =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              const contador = item.href === "/reservas" ? pendentes : 0;
              // Atalho para uma tela da casa: avisa que o clique leva à CGA.
              const atalho = item.app !== ferramenta.app;
              return (
                <Link
                  key={item.href}
                  // Atalho da casa leva ao endereço da CGA (C4).
                  href={url(item.app, item.href)}
                  className={cn(
                    "relative flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all",
                    ativo
                      ? "bg-primary/10 text-primary"
                      : "text-sidebar-foreground/75 hover:bg-foreground/[0.04] hover:text-sidebar-foreground",
                  )}
                >
                  {ativo && (
                    <span
                      aria-hidden
                      className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-full bg-primary"
                    />
                  )}
                  <Icon
                    className={cn("size-4 shrink-0", ativo && "text-primary")}
                  />
                  <span className="truncate flex-1">{item.label}</span>
                  {atalho && (
                    <span
                      className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground"
                      title={`Abre ${item.label} na CGA`}
                    >
                      na CGA
                    </span>
                  )}
                  {contador > 0 && (
                    <span
                      className="min-w-5 h-5 px-1.5 rounded-full bg-primary text-primary-foreground text-[11px] font-semibold flex items-center justify-center"
                      title={`${contador} reserva${contador === 1 ? "" : "s"} aguardando sua aprovação`}
                    >
                      {contador}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="px-4 py-3 border-t flex items-center justify-between text-[11px] text-muted-foreground">
        <span>{marca.nome} · v1.0</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-pml-blue" />
          <span className="size-2 rounded-full bg-pml-yellow" />
        </span>
      </div>
    </>
  );
}
