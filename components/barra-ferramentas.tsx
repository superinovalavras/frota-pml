"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { FERRAMENTAS, ferramentaDaRota } from "@/lib/ferramentas";
import { useUrlDoApp } from "@/lib/use-url-do-app";
import { useAcesso } from "@/lib/store/acesso-context";
import { usePerfil } from "@/lib/perfil-context";
import { moduloLigado, useNucleo } from "@/lib/store/nucleo";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/** Ferramentas que a pessoa logada pode abrir. */
export function useFerramentas() {
  const nucleo = useNucleo();
  const acesso = useAcesso();
  const { usuario } = usePerfil();
  return FERRAMENTAS.filter((f) => {
    if (!f.modulo) return true;
    // Enquanto o catálogo carrega, a Frota (já em uso) aparece.
    if (!nucleo) return f.modulo === "frota";
    if (acesso.ehMaster) {
      return !!nucleo.modulos.find((m) => m.id === f.modulo)?.disponivel;
    }
    return moduloLigado(nucleo, usuario.secretariaId, f.modulo, usuario.superintendenciaId);
  });
}

/**
 * Barra superior com as ferramentas da CGA (Início · Frota · …). Trocar de
 * ferramenta é um clique, sem novo login. No celular vira um seletor.
 */
export function BarraFerramentas() {
  const pathname = usePathname();
  const router = useRouter();
  const ferramentas = useFerramentas();
  const aberta = ferramentaDaRota(pathname);
  const atual = ferramentas.find((f) => f.id === aberta.id) ?? ferramentas[0];
  const compacta = ferramentas.length > 2;
  const url = useUrlDoApp();

  return (
    <>
      <nav aria-label="Ferramentas" className="hidden sm:flex items-center gap-1">
        {ferramentas.map((f) => {
          const ativa = f.id === atual?.id;
          const Icone = f.icone;
          return (
            <Link
              key={f.id}
              href={url(f.app, f.href)}
              aria-current={ativa ? "page" : undefined}
              title={f.rotulo}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                ativa
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icone className="size-4" />
              {/* Com 3+ ferramentas (ex.: Ponto ligado), telas até 1280px mostram
                  só os ícones para caber o chip do ponto. */}
              <span className={cn(compacta && "sr-only xl:not-sr-only")}>
                {f.rotulo}
              </span>
            </Link>
          );
        })}
      </nav>
      <div className="sm:hidden min-w-0 flex-1">
        <Select value={atual?.id} onValueChange={(id) => {
          const f = ferramentas.find((x) => x.id === id);
          if (!f) return;
          const destino = url(f.app, f.href);
          // Outro endereço (outro app em *.cga.lvrs.com.br): página nova.
          if (destino.startsWith("http")) window.location.assign(destino);
          else router.push(destino);
        }}>
          <SelectTrigger aria-label="Trocar de ferramenta" className="w-full max-w-40 min-w-0">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ferramentas.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                {f.rotulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </>
  );
}
