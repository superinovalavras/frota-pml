"use client";

import { usePathname, useRouter } from "next/navigation";
import { navItemDaRota } from "@/lib/navigation";
import { BadgeCheck, LogOut, Menu, User as UserIcon } from "lucide-react";
import { usePerfil } from "@/lib/perfil-context";
import { SeletorPerfil } from "@/components/seletor-perfil";
import { SinoNotificacoes } from "@/components/sino-notificacoes";
import { ChipPonto } from "@/components/ponto/chip-ponto";
import { BarraFerramentas } from "@/components/barra-ferramentas";
import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { MARCAS, SISTEMA } from "@/lib/sistema";
import { ferramentaDaRota } from "@/lib/ferramentas";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { OPCOES_TEMA } from "@/components/seletor-tema";
import { useTema, type Tema } from "@/lib/tema";
import { temCnhValida } from "@/lib/agendamento-utils";
import { useSidebarMobile } from "@/components/sidebar";

/** Rotas cujo título vai para a barra de cima, no lugar do cabeçalho da página. */
const TITULO_NA_BARRA = new Set(["/portaria"]);

export function Topbar() {
  const { usuario, funcao, secretaria, superintendencia, sair, logado } =
    usePerfil();
  const router = useRouter();
  const pathname = usePathname();
  const [tema, setTema] = useTema();
  // Telas que mostram o próprio título na barra de cima (em destaque).
  const itemTitulo = TITULO_NA_BARRA.has(pathname)
    ? navItemDaRota(pathname)
    : undefined;
  const IconeTitulo = itemTitulo?.icon;
  const { abrir: abrirSidebar } = useSidebarMobile();
  // Título da aba do navegador segue a ferramenta aberta (CGA ou Frota).
  const tituloAba = MARCAS[ferramentaDaRota(pathname).marca].titulo;
  useEffect(() => {
    document.title = tituloAba;
  }, [tituloAba, pathname]);
  const iniciais = (usuario.nome || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join("");
  const habilitado = !!usuario.cnhCategoria && temCnhValida(usuario);

  return (
    // Topo azul da CGA (guia §07). O anel de foco vira amarelo aqui dentro,
    // senão o azul some no fundo azul.
    <header className="h-16 shrink-0 border-b border-white/10 bg-topo text-topo-foreground flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-4 md:px-5 [--ring:var(--destaque)]">
      <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1">
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden shrink-0 hover:bg-white/10 hover:text-topo-foreground"
          onClick={abrirSidebar}
          aria-label="Abrir menu de navegação"
        >
          <Menu className="size-6" />
        </Button>
        <Link
          href="/inicio"
          className="shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`${SISTEMA.sigla} — ${SISTEMA.nome}: ir para o Início`}
        >
          <Image
            src="/marca/cga-logo-horizontal-branco.svg"
            alt=""
            width={98}
            height={48}
            className="hidden h-11 w-auto lg:block"
            priority
          />
          <Image
            src="/marca/cga-simbolo-branco.svg"
            alt=""
            width={36}
            height={36}
            className="size-9 lg:hidden"
            priority
          />
        </Link>
        <span aria-hidden className="hidden h-8 w-px bg-white/20 sm:block" />
        {/* Seletor de perfil é uma ferramenta do modo demonstração — some
            quando há sessão real (cada um vê o próprio perfil). */}
        {itemTitulo && IconeTitulo && (
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/15">
              <IconeTitulo className="size-5" />
            </span>
            <span className="truncate font-heading text-xl font-semibold tracking-tight">
              {itemTitulo.label}
            </span>
          </div>
        )}
        {/* Barra de ferramentas da CGA. Fica fora da portaria (TV fixa). */}
        {logado && !itemTitulo && usuario.perfil !== "portaria" && (
          <BarraFerramentas />
        )}
        {!logado && (
          <div className="min-w-0 flex-1">
            <SeletorPerfil />
          </div>
        )}
      </div>

      <ChipPonto />
      <SinoNotificacoes />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex items-center gap-3 rounded-md px-2 py-1 -mx-2 hover:bg-white/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            aria-label="Menu do usuário"
          >
            <div className="hidden sm:flex flex-col items-end gap-0.5">
              {secretaria.sigla && (
                <Badge variant="secondary" className="text-xs">
                  {secretaria.sigla}
                </Badge>
              )}
              {superintendencia && (
                <span className="text-xs text-topo-muted">
                  {superintendencia.sigla}
                </span>
              )}
            </div>
            <div className="hidden md:flex flex-col items-end leading-tight max-w-[200px]">
              <span className="text-sm font-medium flex items-center gap-1 truncate w-full justify-end">
                <span className="truncate">{usuario.nome}</span>
                {habilitado && (
                  <BadgeCheck
                    className="size-4 text-destaque shrink-0"
                    aria-label={`Habilitado · CNH ${usuario.cnhCategoria}`}
                  />
                )}
              </span>
              <span className="text-xs text-topo-muted truncate w-full text-right">
                {funcao?.nome ?? "—"}
                {usuario.cargo ? ` · ${usuario.cargo}` : ""}
              </span>
            </div>
            <Avatar className="size-9">
              {usuario.fotoUrl && (
                <AvatarImage src={usuario.fotoUrl} alt={usuario.nome} />
              )}
              <AvatarFallback className="bg-destaque font-heading font-semibold text-destaque-foreground">
                {iniciais.toUpperCase()}
              </AvatarFallback>
            </Avatar>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="font-normal">
            <div className="flex flex-col">
              <span className="text-sm font-medium truncate">
                {usuario.nome}
              </span>
              <span className="text-xs text-muted-foreground truncate">
                {funcao?.nome ?? "—"}
              </span>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => router.push("/perfil")}>
            <UserIcon className="size-4" />
            Meu perfil
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
            Aparência
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={tema}
            onValueChange={(v) => setTema(v as Tema)}
          >
            {OPCOES_TEMA.map(({ valor, rotulo, icone: Icone }) => (
              <DropdownMenuRadioItem key={valor} value={valor}>
                <Icone className="size-4" />
                {rotulo}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => void sair()}>
            <LogOut className="size-4" />
            Sair
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
