"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import {
  CLASSE_COR,
  COR_PRIORIDADE,
  difDias,
  somaDias,
  NOME_PRIORIDADE,
  iniciais,
  type CorSprint,
  type Prioridade,
} from "@/lib/sprint/dominio";

type PessoaFoto = { nome: string; foto_url?: string | null };

/** Foto da pessoa, ou as iniciais. */
export function AvatarPessoa({
  pessoa,
  tamanho = "md",
  className,
}: {
  pessoa: PessoaFoto | undefined;
  tamanho?: "sm" | "md" | "lg";
  className?: string;
}) {
  const nome = pessoa?.nome ?? "?";
  return (
    <Avatar
      className={cn(tamanho === "sm" ? "size-6" : tamanho === "lg" ? "size-10" : "size-8", className)}
      title={nome}
    >
      {pessoa?.foto_url && <AvatarImage src={pessoa.foto_url} alt="" />}
      <AvatarFallback
        className={cn(
          "bg-primary/10 font-semibold text-primary",
          tamanho === "sm" ? "text-[0.625rem]" : "text-xs",
        )}
      >
        {iniciais(nome)}
      </AvatarFallback>
    </Avatar>
  );
}

/** Fotos sobrepostas (responsáveis de um cartão). */
export function PilhaAvatares({ pessoas, max = 3 }: { pessoas: PessoaFoto[]; max?: number }) {
  if (!pessoas.length) return null;
  const resto = pessoas.length - max;
  return (
    <span className="flex -space-x-1.5" aria-label={pessoas.map((p) => p.nome).join(", ")}>
      {pessoas.slice(0, max).map((p, i) => (
        <AvatarPessoa key={i} pessoa={p} tamanho="sm" className="ring-2 ring-card" />
      ))}
      {resto > 0 && (
        <span className="grid size-6 place-items-center rounded-full bg-muted text-[0.625rem] font-semibold text-muted-foreground ring-2 ring-card">
          +{resto}
        </span>
      )}
    </span>
  );
}

export function PontoCor({ cor, className }: { cor: CorSprint; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2.5 shrink-0 rounded-full", CLASSE_COR[cor].ponto, className)} />;
}

export function Etiqueta({
  cor,
  children,
  className,
  title,
}: {
  cor: CorSprint;
  children: React.ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex max-w-full items-center truncate rounded-md px-1.5 py-0.5 text-xs font-semibold",
        CLASSE_COR[cor].etiqueta,
        className,
      )}
    >
      {children}
    </span>
  );
}

export function EtiquetaPrioridade({ p }: { p: Prioridade | null }) {
  if (!p) return null;
  return <Etiqueta cor={COR_PRIORIDADE[p]}>{NOME_PRIORIDADE[p]}</Etiqueta>;
}

/** Botão de escolha (chip) com alvo grande; marcado = azul. */
export function Chip({
  ativo,
  onClick,
  children,
  className,
  disabled,
  title,
}: {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        "inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors outline-none select-none",
        "focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60",
        ativo
          ? "border-primary bg-primary/10 text-primary"
          : "border-border bg-background text-foreground hover:bg-muted",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Classe dos campos de formulário (letra grande, como nas Consultas). */
export const classeCampoSprint =
  "h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3.5 text-base outline-none transition-colors placeholder:text-muted-foreground/80 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60";

export const classeTextoSprint =
  "w-full min-w-0 rounded-xl border border-input bg-background px-3.5 py-2.5 text-base leading-relaxed outline-none transition-colors placeholder:text-muted-foreground/80 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60";

/** Rótulo de campo. */
export function Rotulo({ htmlFor, children, dica }: { htmlFor?: string; children: React.ReactNode; dica?: string }) {
  return (
    <label htmlFor={htmlFor} className="block text-[0.9375rem] font-semibold">
      {children}
      {dica && <span className="ml-1.5 font-normal text-muted-foreground">{dica}</span>}
    </label>
  );
}

/** Mensagem curta que aparece embaixo da tela e some sozinha. */
export function AvisoFlutuante({ texto, erro }: { texto: string; erro?: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex justify-center px-4"
    >
      {texto && (
        <p
          className={cn(
            "max-w-md rounded-full px-4 py-2.5 text-[0.9375rem] font-medium shadow-[0_8px_24px_-6px_rgb(0_0_0/0.3)] animate-in fade-in-0 slide-in-from-bottom-2",
            erro ? "bg-destructive text-white" : "bg-foreground text-background",
          )}
        >
          {texto}
        </p>
      )}
    </div>
  );
}

/** Duração do período: atalhos de 1 a 4 semanas ou datas livres. */
export function EscolherDuracao({
  inicio,
  fim,
  setInicio,
  setFim,
}: {
  inicio: string;
  fim: string;
  setInicio: (v: string) => void;
  setFim: (v: string) => void;
}) {
  const dias = difDias(inicio, fim) + 1;
  const semanas = dias % 7 === 0 && dias >= 7 && dias <= 28 ? dias / 7 : 0;
  const opcoes = [1, 2, 3, 4];
  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-[0.9375rem] font-semibold">Quanto tempo dura cada período</legend>
        <div className="flex flex-wrap gap-2">
          {opcoes.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={semanas === n}
              onClick={() => setFim(somaDias(inicio, 7 * n - 1))}
              className={cn(
                "h-11 rounded-full border px-4 text-[0.9375rem] font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-10",
                semanas === n ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted",
              )}
            >
              {n === 1 ? "1 semana" : `${n} semanas`}
            </button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">Ou escolha as datas abaixo.</p>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Rotulo htmlFor="periodo-inicio">Começa em</Rotulo>
          <input
            id="periodo-inicio"
            type="date"
            value={inicio}
            onChange={(e) => {
              const n = difDias(inicio, fim);
              setInicio(e.target.value);
              if (e.target.value && n >= 0) setFim(somaDias(e.target.value, n));
            }}
            className={classeCampoSprint}
          />
        </div>
        <div className="space-y-2">
          <Rotulo htmlFor="periodo-fim">Termina em</Rotulo>
          <input id="periodo-fim" type="date" value={fim} min={inicio} onChange={(e) => setFim(e.target.value)} className={classeCampoSprint} />
        </div>
      </div>
    </div>
  );
}
