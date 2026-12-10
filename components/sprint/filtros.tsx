"use client";

import { useState } from "react";
import { Search, UserRound, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { NOME_PRIORIDADE, PRIORIDADES, normalizar, textoSimples, type Prioridade, type Tarefa } from "@/lib/sprint/dominio";
import { AvatarPessoa, classeCampoSprint } from "./comum";
import { useSprint } from "./casca";

export type Filtros = { pessoa: string | null; busca: string; prioridade: Prioridade | ""; tipo: string; frente: string };

const chave = (sprintId: string) => `sprint-filtro-pessoa:${sprintId}`;

/** Filtros do quadro e da lista; a pessoa escolhida fica lembrada neste navegador. */
export function useFiltros() {
  const { sprint } = useSprint();
  const [f, setF] = useState<Filtros>(() => ({
    pessoa: typeof window === "undefined" ? null : localStorage.getItem(chave(sprint.id)),
    busca: "",
    prioridade: "",
    tipo: "",
    frente: "",
  }));
  const mudar = (patch: Partial<Filtros>) =>
    setF((x) => {
      const n = { ...x, ...patch };
      if ("pessoa" in patch) {
        try {
          if (n.pessoa) localStorage.setItem(chave(sprint.id), n.pessoa);
          else localStorage.removeItem(chave(sprint.id));
        } catch {
          /* navegador sem localStorage */
        }
      }
      return n;
    });
  const passa = (t: Tarefa) => {
    if (f.pessoa && !t.responsaveis.includes(f.pessoa)) return false;
    if (f.prioridade && t.prioridade !== f.prioridade) return false;
    if (f.tipo && (f.tipo === "__sem" ? !!t.tipo : t.tipo !== f.tipo)) return false;
    if (f.frente && (f.frente === "__sem" ? !!t.frente : t.frente !== f.frente)) return false;
    if (f.busca.trim()) {
      const b = normalizar(f.busca);
      if (!normalizar(`${t.titulo} ${t.obs ?? ""} ${textoSimples(t.conteudo)}`).includes(b)) return false;
    }
    return true;
  };
  const algum = !!(f.pessoa || f.busca.trim() || f.prioridade || f.tipo || f.frente);
  return { f, mudar, passa, algum };
}

export function BarraFiltros({ filtros }: { filtros: ReturnType<typeof useFiltros> }) {
  const { sprint, eu, participantes, papel } = useSprint();
  const { f, mudar, algum } = filtros;
  const minhas = f.pessoa === eu;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {papel.participo && (
          <button
            type="button"
            aria-pressed={minhas}
            onClick={() => mudar({ pessoa: minhas ? null : eu })}
            className={cn(
              "inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[0.9375rem] font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-10",
              minhas ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted",
            )}
          >
            <UserRound aria-hidden className="size-4" />
            Minhas tarefas
          </button>
        )}
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            aria-label="Buscar tarefa"
            placeholder="Buscar tarefa"
            value={f.busca}
            onChange={(e) => mudar({ busca: e.target.value })}
            className={cn(classeCampoSprint, "h-10 pl-9 text-[0.9375rem]")}
          />
        </div>
        <select
          aria-label="Prioridade"
          value={f.prioridade}
          onChange={(e) => mudar({ prioridade: e.target.value as Prioridade | "" })}
          className={cn(classeCampoSprint, "h-10 w-auto text-[0.9375rem]")}
        >
          <option value="">Toda prioridade</option>
          {PRIORIDADES.map((p) => (
            <option key={p} value={p}>
              {NOME_PRIORIDADE[p]}
            </option>
          ))}
        </select>
        {sprint.tipos.length > 0 && (
          <select
            aria-label="Tipo de atividade"
            value={f.tipo}
            onChange={(e) => mudar({ tipo: e.target.value })}
            className={cn(classeCampoSprint, "h-10 w-auto max-w-56 text-[0.9375rem]")}
          >
            <option value="">Todo tipo</option>
            {sprint.tipos.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome}
              </option>
            ))}
            <option value="__sem">Sem tipo</option>
          </select>
        )}
        {sprint.frentes.length > 1 && (
          <select
            aria-label="Frente"
            value={f.frente}
            onChange={(e) => mudar({ frente: e.target.value })}
            className={cn(classeCampoSprint, "h-10 w-auto max-w-56 text-[0.9375rem]")}
          >
            <option value="">Toda frente</option>
            {sprint.frentes.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nome}
              </option>
            ))}
            <option value="__sem">Sem frente</option>
          </select>
        )}
        {algum && (
          <button
            type="button"
            onClick={() => mudar({ pessoa: null, busca: "", prioridade: "", tipo: "", frente: "" })}
            className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
          >
            <X aria-hidden className="size-4" />
            Limpar filtros
          </button>
        )}
      </div>
      {participantes.length > 1 && (
        <div role="group" aria-label="Filtrar por pessoa" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {participantes.map((p) => {
            const ativo = f.pessoa === p.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={ativo}
                title={p.nome}
                onClick={() => mudar({ pessoa: ativo ? null : p.id })}
                className={cn(
                  "flex w-16 shrink-0 flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  ativo ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  f.pessoa && !ativo && "opacity-55",
                )}
              >
                <AvatarPessoa pessoa={p} tamanho="lg" className={cn(ativo && "ring-2 ring-primary ring-offset-2 ring-offset-background")} />
                <span className="w-full truncate text-center">{p.id === eu ? "Eu" : p.nome.split(" ")[0]}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
