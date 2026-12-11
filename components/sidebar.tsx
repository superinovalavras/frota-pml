"use client";

import { createContext, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useBranding } from "@/lib/store/branding-context";
import {
  ROTULO_BLOCO,
  navItemsPara,
  navItemDaRota,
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
import { useAcessoNav } from "@/lib/use-acesso-nav";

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
  const { nav } = useAcessoNav();
  const items = navItemsPara(nav);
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

const BLOCOS: BlocoNav[] = ["uso", "ferramentas", "gestao", "configuracoes"];

function ConteudoSidebar({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const { logoUrl: logoFrota } = useBranding();
  // A casa (CGA) e cada ferramenta mostram a própria marca. A logo
  // personalizada (Configurações › Marca) é da Frota.
  const ferramenta = ferramentaDaRota(pathname);
  const marca = MARCAS[ferramenta.marca];
  const logoUrl = ferramenta.marca === "frota" ? logoFrota : null;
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
      {/* Módulo aberto: símbolo + nome (guia §03). Na casa o logo da CGA já
          está no topo, então o cabeçalho só aparece no menu do celular. */}
      <div
        className={cn(
          "px-4 pt-5 pb-2",
          ferramenta.marca === "cga" && "md:hidden",
        )}
      >
        <Link
          href={ferramenta.href}
          className="flex items-center gap-3 rounded-lg group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`Ir para o início de ${marca.nome}`}
        >
          <div
            className={cn(
              "size-12 flex items-center justify-center shrink-0 overflow-hidden",
              // Logo personalizada (Configurações › Marca): círculo cheio.
              logoUrl && "rounded-full bg-white ring-1 ring-border",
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
                alt=""
                width={48}
                height={48}
                className="w-full h-full object-contain"
                priority
              />
            )}
          </div>
          <div className="flex flex-col leading-tight min-w-0">
            <span className="font-heading text-lg font-semibold tracking-tight">
              {marca.nome}
            </span>
            <span className="text-sm leading-snug text-muted-foreground">
              {marca.subtitulo}
            </span>
          </div>
        </Link>
        <div aria-hidden className="mt-3 h-1 w-14 rounded-full bg-destaque" />
      </div>

      <nav className="flex-1 px-3 py-3 space-y-5 overflow-y-auto">
        {blocos.map(({ bloco, itens }) => (
          <div key={bloco} className="space-y-1">
            {blocos.length > 1 && (
              <p className="px-3 pb-1 text-sm font-semibold text-muted-foreground">
                {ROTULO_BLOCO[bloco]}
              </p>
            )}
            {itens.map((item) => {
              const ativo = navItemDaRota(pathname)?.href === item.href;
              const Icon = item.icon;
              // Atalho para uma tela da casa: avisa que o clique leva à CGA.
              const atalho = item.app !== ferramenta.app;
              return (
                <Link
                  key={item.href}
                  // Atalho da casa leva ao endereço da CGA (C4).
                  href={url(item.app, item.href)}
                  className={cn(
                    "flex min-h-11 items-center gap-3 px-3 py-2 rounded-xl font-heading text-[0.9375rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    ativo
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-sidebar-foreground hover:bg-accent",
                  )}
                  aria-current={ativo ? "page" : undefined}
                >
                  <Icon className="size-5 shrink-0" />
                  <span className="truncate flex-1">{item.label}</span>
                  {atalho && (
                    <span
                      className="rounded-md bg-muted px-1.5 py-0.5 font-sans text-xs font-semibold text-muted-foreground"
                      title={`Abre ${item.label} na CGA`}
                    >
                      na CGA
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="px-4 py-3 border-t flex items-center justify-between text-xs text-muted-foreground">
        <span>{marca.nome} · v1.0</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-pml-blue" />
          <span className="size-2 rounded-full bg-pml-yellow" />
        </span>
      </div>
    </>
  );
}
