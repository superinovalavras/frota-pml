"use client";

import Link from "next/link";
import { Clock, Coffee, LogIn, LogOut, Play, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { formatarDuracao, ROTULO_BATIDA } from "@/lib/data/ponto";
import { bater, desfazer } from "@/lib/store/ponto";
import { useMeuPonto } from "@/components/ponto/use-meu-ponto";
import { useUrlDoApp } from "@/lib/use-url-do-app";

/**
 * Chip do ponto na barra de cima, em qualquer ferramenta da CGA:
 * "Ponto aberto · 3h12", "Em intervalo · 0h40" ou "Ponto fechado".
 * Some para quem não tem o módulo ligado.
 */
export function ChipPonto() {
  const p = useMeuPonto();
  const url = useUrlDoApp();
  if (!p.ligado) return null;

  const { estado, totais } = p;
  const texto =
    estado === "aberto"
      ? `Ponto aberto · ${formatarDuracao(totais.trabalhado)}`
      : estado === "intervalo"
        ? `Em intervalo · ${formatarDuracao(totais.desdeUltima)}`
        : "Ponto fechado";
  const curto =
    estado === "aberto"
      ? formatarDuracao(totais.trabalhado)
      : estado === "intervalo"
        ? "Intervalo"
        : "Ponto";

  return (
    <div className="flex shrink-0 items-center gap-1">
      {p.restaDesfazer > 0 && p.ultima && (
        <Button
          variant="outline"
          size="xs"
          // No celular o "Desfazer" fica dentro do menu do chip.
          className="hidden sm:inline-flex"
          disabled={p.ocupado}
          onClick={() => void desfazer()}
          title={`Desfazer: ${ROTULO_BATIDA[p.ultima.tipo]}`}
        >
          <Undo2 />
          <span className="hidden xl:inline">Desfazer</span>
          <span className="tabular-nums text-muted-foreground">
            {p.restaDesfazer}s
          </span>
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Ponto: ${texto}`}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              estado === "aberto" &&
                "border-st-livre-borda/40 bg-st-livre-bg text-st-livre hover:border-st-livre-borda",
              estado === "intervalo" &&
                "border-st-aguardando-borda/40 bg-st-aguardando-bg text-st-aguardando hover:border-st-aguardando-borda",
              estado === "fechado" &&
                "border-border bg-background text-muted-foreground hover:bg-muted",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "size-2 rounded-full",
                estado === "aberto" && "bg-st-livre-borda",
                estado === "intervalo" && "bg-st-aguardando-borda",
                estado === "fechado" && "bg-muted-foreground/50",
              )}
            />
            <span className="hidden xl:inline tabular-nums">{texto}</span>
            <span className="xl:hidden tabular-nums">{curto}</span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="font-normal">
            <span className="block text-sm font-medium">{texto}</span>
            <span className="block text-xs text-muted-foreground">
              Hoje: {formatarDuracao(totais.trabalhado)} trabalhadas
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {estado === "fechado" && (
            <DropdownMenuItem disabled={p.ocupado} onClick={() => void bater("entrada")}>
              <LogIn className="size-4" />
              Abrir ponto
            </DropdownMenuItem>
          )}
          {estado === "aberto" && (
            <>
              <DropdownMenuItem
                disabled={p.ocupado}
                onClick={() => void bater("intervalo_inicio")}
              >
                <Coffee className="size-4" />
                Sair para o intervalo
              </DropdownMenuItem>
              <DropdownMenuItem disabled={p.ocupado} onClick={() => void bater("saida")}>
                <LogOut className="size-4" />
                Fechar o ponto
              </DropdownMenuItem>
            </>
          )}
          {estado === "intervalo" && (
            <DropdownMenuItem
              disabled={p.ocupado}
              onClick={() => void bater("intervalo_fim")}
            >
              <Play className="size-4" />
              Voltar do intervalo
            </DropdownMenuItem>
          )}
          {p.restaDesfazer > 0 && p.ultima && (
            <DropdownMenuItem disabled={p.ocupado} onClick={() => void desfazer()}>
              <Undo2 className="size-4" />
              Desfazer “{ROTULO_BATIDA[p.ultima.tipo]}” ({p.restaDesfazer}s)
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href={url("ponto", "/ponto")}>
              <Clock className="size-4" />
              Meu ponto
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
