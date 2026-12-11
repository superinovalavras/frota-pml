"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { FERRAMENTAS, ferramentaDaRota, type Ferramenta } from "@/lib/ferramentas";
import { MARCAS } from "@/lib/sistema";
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
          return (
            <Link
              key={f.id}
              href={url(f.app, f.href)}
              aria-current={ativa ? "page" : undefined}
              title={f.rotulo}
              className={cn(
                "inline-flex h-11 items-center gap-2 rounded-full px-3.5 font-heading text-[0.9375rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                ativa
                  ? "bg-topo-ativo text-topo-ativo-foreground"
                  : "text-topo-foreground hover:bg-white/10",
              )}
            >
              {/* No azul do topo vai o símbolo branco; no selecionado (azul
                  claro), o colorido. */}
              <IconeFerramenta f={f} negativo={!ativa} />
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
          <SelectTrigger
            aria-label="Trocar de ferramenta"
            className="w-full max-w-44 min-w-0 border-transparent bg-white font-heading font-semibold text-[#003366] dark:bg-white dark:hover:bg-white"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ferramentas.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                <IconeFerramenta f={f} />
                {f.rotulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </>
  );
}

/** Símbolo do módulo (guia §03); a casa usa o ícone de Início. */
function IconeFerramenta({ f, negativo = false }: { f: Ferramenta; negativo?: boolean }) {
  if (f.marca === "cga") {
    const Icone = f.icone;
    return <Icone className="size-5" aria-hidden />;
  }
  return (
    <Image
      src={negativo ? MARCAS[f.marca].simbolo.replace(".svg", "-branco.svg") : MARCAS[f.marca].simbolo}
      alt=""
      width={28}
      height={28}
      className="size-7 shrink-0"
    />
  );
}
