import Image from "next/image";
import type { ReactNode } from "react";
import { SISTEMA } from "@/lib/sistema";

/**
 * Moldura das telas de entrada (login, esqueci a senha, nova senha), como a
 * peça de aplicação do guia da CGA (§06): fundo azul, logo negativo, uma
 * ênfase amarela por frase e os arcos amarelos da Prefeitura saindo do canto,
 * longe do texto. O formulário fica num cartão claro.
 */
export function MolduraEntrada({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-topo text-topo-foreground [--ring:var(--destaque)]">
      <Arcos />

      <div className="relative mx-auto grid min-h-screen w-full max-w-6xl items-center gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[1fr_minmax(0,28rem)] lg:gap-16">
        <section className="max-w-xl">
          <Image
            src="/marca/cga-logo-horizontal-branco.svg"
            alt={`${SISTEMA.sigla} — ${SISTEMA.nome}`}
            width={813}
            height={400}
            className="h-16 w-auto sm:h-20"
            priority
          />
          <p className="mt-8 font-heading text-3xl font-semibold leading-tight tracking-tight text-balance sm:text-4xl lg:text-5xl">
            Frota, ponto e tarefas da sua equipe{" "}
            <span className="text-destaque">num lugar só</span>.
          </p>
          <p className="mt-4 hidden text-lg text-topo-muted sm:block">
            {SISTEMA.nome} da {SISTEMA.instituicao}.
          </p>
        </section>

        <div className="w-full">
          {children}
          <p className="mt-6 text-center text-sm text-topo-muted">
            Governo de Lavras · Trabalho e amor por Lavras
          </p>
        </div>
      </div>
    </div>
  );
}

/** Arcos concêntricos amarelos saindo do canto de cima, à direita. */
function Arcos() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 400 400"
      className="pointer-events-none absolute top-0 right-0 size-[20rem] text-destaque sm:size-[26rem]"
      fill="none"
      stroke="currentColor"
      strokeWidth="7"
    >
      <circle cx="400" cy="0" r="150" />
      <circle cx="400" cy="0" r="215" />
      <circle cx="400" cy="0" r="280" />
    </svg>
  );
}
