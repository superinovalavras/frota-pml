"use client";

import { useState } from "react";
import { AlertTriangle, Archive, ChevronLeft, ChevronRight, Clock, Plus } from "lucide-react";
import { useConfirmacao } from "@/components/confirmacao-provider";
import { cn } from "@/lib/utils";
import { arquivarConcluidas, salvarSprint, salvarTarefa } from "@/lib/data/sprint";
import {
  dataCurtaTarefa,
  hoje,
  porPrazo,
  situacaoPrazo,
  type Coluna,
  type Tarefa,
} from "@/lib/sprint/dominio";
import { Etiqueta, EtiquetaPrioridade, PilhaAvatares, PontoCor } from "./comum";
import { useSprint } from "./casca";
import { BarraFiltros, useFiltros } from "./filtros";

/** Quadro: colunas lado a lado (no celular, uma por vez, em abas). */
export function QuadroScreen() {
  const { sprint: sprintBanco, tarefas, papel, trocarTarefa, avisar, recarregar } = useSprint();
  // Ordem das colunas mudada aqui aparece na hora; vale até o banco devolver outra.
  const [ordemLocal, setOrdemLocal] = useState<{ base: string; colunas: Coluna[] } | null>(null);
  const baseColunas = JSON.stringify(sprintBanco.colunas);
  const sprint = ordemLocal && ordemLocal.base === baseColunas ? { ...sprintBanco, colunas: ordemLocal.colunas } : sprintBanco;
  const { confirmar } = useConfirmacao();
  const filtros = useFiltros();
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [colunaCelular, setColunaCelular] = useState<string>(() => sprint.colunas.find((c) => c.papel === "normal")?.id ?? sprint.colunas[0].id);
  const podeMexer = !papel.soLeitura && !sprint.arquivada_em;
  const h = hoje();

  const doQuadro = tarefas.filter((t) => !t.no_historico);
  const daColuna = (c: Coluna) => {
    const l = doQuadro.filter((t) => t.coluna === c.id && filtros.passa(t));
    return c.papel === "entregue"
      ? l.sort((a, b) => ((a.concluido_em ?? "") < (b.concluido_em ?? "") ? 1 : -1))
      : l.sort(porPrazo);
  };

  async function mover(id: string, coluna: string) {
    const t = tarefas.find((x) => x.id === id);
    if (!t || t.coluna === coluna) return;
    trocarTarefa({ ...t, coluna });
    try {
      trocarTarefa(await salvarTarefa(id, { coluna }));
    } catch (e) {
      trocarTarefa(t);
      avisar(`Não deu para mover: ${(e as Error).message}`, true);
    }
  }

  async function moverColuna(de: number, para: number) {
    const colunas = [...sprint.colunas];
    const [c] = colunas.splice(de, 1);
    colunas.splice(para, 0, c);
    setOrdemLocal({ base: baseColunas, colunas });
    try {
      await salvarSprint(sprint.id, { colunas });
      await recarregar();
    } catch (e) {
      setOrdemLocal(null);
      avisar(`Não deu para mudar a ordem: ${(e as Error).message}`, true);
    }
  }

  async function mandarParaHistorico(c: Coluna, n: number) {
    const ok = await confirmar({
      titulo: "Mandar para o Histórico?",
      mensagem: `As ${n} tarefas de "${c.nome}" saem do quadro. Continuam na Lista (aba Histórico) e no relatório.`,
      rotuloOk: "Mandar para o Histórico",
    });
    if (!ok) return;
    try {
      const feitas = await arquivarConcluidas(sprint.id);
      await recarregar();
      avisar(`${feitas} ${feitas === 1 ? "tarefa foi" : "tarefas foram"} para o Histórico`);
    } catch (e) {
      avisar((e as Error).message, true);
    }
  }

  const coluna = (c: Coluna, celular = false) => {
    const lista = daColuna(c);
    const total = doQuadro.filter((t) => t.coluna === c.id).length;
    const alvo = sobre === c.id && arrastando;
    return (
      <section
        key={c.id}
        aria-label={c.nome}
        onDragOver={(e) => {
          if (!arrastando || !podeMexer) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          if (sobre !== c.id) setSobre(c.id);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          const id = e.dataTransfer.getData("text/plain") || arrastando;
          setSobre(null);
          setArrastando(null);
          if (id) void mover(id, c.id);
        }}
        className={cn(
          "flex flex-col rounded-2xl bg-muted/50 transition-colors",
          celular ? "w-full" : "w-[17.5rem] shrink-0",
          alvo && "bg-primary/10 ring-2 ring-primary/40",
        )}
      >
        <header className="group/col flex min-h-12 items-center gap-2 px-3.5 pt-2">
          <PontoCor cor={c.cor} />
          <h2 className="truncate text-[0.9375rem] font-bold">{c.nome}</h2>
          <span className="text-sm font-semibold text-muted-foreground tabular-nums">
            {lista.length !== total ? `${lista.length} de ${total}` : total}
          </span>
          {!celular && papel.gestor && podeMexer && (
            <span className="ml-auto flex opacity-0 transition-opacity group-hover/col:opacity-100 focus-within:opacity-100">
              {(() => {
                const i = sprint.colunas.findIndex((x) => x.id === c.id);
                const n = sprint.colunas.length;
                const botao = (para: number, rotulo: string, Icone: typeof ChevronLeft) => (
                  <button
                    type="button"
                    aria-label={rotulo}
                    title={rotulo}
                    disabled={para < 0 || para >= n}
                    onClick={() => void moverColuna(i, para)}
                    className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-30"
                  >
                    <Icone aria-hidden className="size-4" />
                  </button>
                );
                return (
                  <>
                    {botao(i - 1, `Passar "${c.nome}" para a esquerda`, ChevronLeft)}
                    {botao(i + 1, `Passar "${c.nome}" para a direita`, ChevronRight)}
                  </>
                );
              })()}
            </span>
          )}
        </header>
        {c.papel === "entregue" && papel.gestor && total > 0 && podeMexer && (
          <button
            type="button"
            onClick={() => mandarParaHistorico(c, total)}
            className="mx-2 mb-1 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
          >
            <Archive aria-hidden className="size-4" />
            Mandar para o Histórico
          </button>
        )}
        {c.papel === "ideias" && <p className="px-3.5 pb-1 text-xs text-muted-foreground">Ideias e coisas para depois.</p>}
        <ol className="flex flex-1 flex-col gap-2 p-2">
          {lista.map((t) => (
            <li key={t.id}>
              <Cartao
                t={t}
                h={h}
                arrastavel={podeMexer}
                arrastando={arrastando === t.id}
                aoArrastar={(v) => setArrastando(v ? t.id : null)}
              />
            </li>
          ))}
          {!lista.length && (
            <li className="rounded-xl border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
              {filtros.algum && total ? "Nada com esses filtros." : arrastando ? "Solte aqui" : "Nada aqui."}
            </li>
          )}
        </ol>
        {podeMexer && c.papel !== "entregue" && (
          <NovaNaColuna coluna={c} />
        )}
      </section>
    );
  };

  return (
    <div className="space-y-4 py-4">
      <div className="px-4 md:px-6">
        <BarraFiltros filtros={filtros} />
      </div>

      {/* Celular: uma coluna por vez. */}
      <div className="space-y-3 px-4 md:hidden">
        <div role="tablist" aria-label="Colunas" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {sprint.colunas.map((c) => {
            const ativo = c.id === colunaCelular;
            const n = doQuadro.filter((t) => t.coluna === c.id && filtros.passa(t)).length;
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={ativo}
                onClick={() => setColunaCelular(c.id)}
                className={cn(
                  "inline-flex h-11 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-semibold",
                  ativo ? "border-primary bg-primary/10 text-primary" : "border-border bg-background",
                )}
              >
                <PontoCor cor={c.cor} />
                {c.nome}
                <span className="tabular-nums opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
        {coluna(sprint.colunas.find((c) => c.id === colunaCelular) ?? sprint.colunas[0], true)}
      </div>

      {/* Computador: todas lado a lado (Shift + rodinha rola de lado). */}
      <div className="hidden gap-3 overflow-x-auto px-4 pb-6 md:flex md:px-6">{sprint.colunas.map((c) => coluna(c))}</div>
    </div>
  );
}

function NovaNaColuna({ coluna }: { coluna: Coluna }) {
  const { abrir } = useSprint();
  return (
    <button
      type="button"
      onClick={() => abrir({ nova: { coluna: coluna.id } })}
      className="m-2 mt-0 inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    >
      <Plus aria-hidden className="size-4" />
      Nova tarefa
    </button>
  );
}

function Cartao({
  t,
  h,
  arrastavel,
  arrastando,
  aoArrastar,
}: {
  t: Tarefa;
  h: string;
  arrastavel: boolean;
  arrastando: boolean;
  aoArrastar: (v: boolean) => void;
}) {
  const { sprint, pessoa, abrir } = useSprint();
  const situacao = situacaoPrazo(t, sprint.colunas, h);
  const tipo = t.tipo ? sprint.tipos.find((x) => x.id === t.tipo) : undefined;
  // A primeira frente é a padrão: só mostra a etiqueta das outras.
  const frente = t.frente && t.frente !== sprint.frentes[0]?.id ? sprint.frentes.find((x) => x.id === t.frente) : undefined;
  const resp = t.responsaveis.map((id) => pessoa(id) ?? { nome: "?", foto_url: null });
  const data = dataCurtaTarefa(t);
  return (
    <button
      type="button"
      draggable={arrastavel}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", t.id);
        e.dataTransfer.effectAllowed = "move";
        aoArrastar(true);
      }}
      onDragEnd={() => aoArrastar(false)}
      onClick={() => abrir({ id: t.id })}
      className={cn(
        "flex w-full flex-col gap-2 rounded-xl bg-card p-3 text-left shadow-[0_1px_2px_rgb(0_0_0/0.06),0_1px_1px_rgb(0_0_0/0.04)] transition-[box-shadow,opacity] outline-none",
        "hover:shadow-[0_4px_14px_-4px_rgb(0_0_0/0.18)] focus-visible:ring-3 focus-visible:ring-ring/50",
        arrastavel && "cursor-grab active:cursor-grabbing",
        arrastando && "opacity-40",
        situacao === "atrasada" && "ring-1 ring-destructive/40",
      )}
    >
      <span className="text-[0.9375rem] leading-snug font-medium text-pretty">{t.titulo}</span>
      {(tipo || frente || (t.prioridade && t.prioridade !== "media")) && (
        <span className="flex flex-wrap gap-1">
          {t.prioridade && t.prioridade !== "media" && <EtiquetaPrioridade p={t.prioridade} />}
          {tipo && (
            <Etiqueta cor={tipo.cor} title={tipo.secao}>
              {tipo.nome}
            </Etiqueta>
          )}
          {frente && <Etiqueta cor={frente.cor}>{frente.nome}</Etiqueta>}
        </span>
      )}
      {(data || resp.length > 0) && (
        <span className="flex items-center justify-between gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1 text-xs font-semibold tabular-nums",
              situacao === "atrasada" ? "text-destructive" : situacao === "perto" ? "text-st-aguardando" : "text-muted-foreground",
            )}
          >
            {situacao === "atrasada" && <AlertTriangle aria-hidden className="size-3.5" />}
            {situacao === "perto" && <Clock aria-hidden className="size-3.5" />}
            {data}
            {situacao === "atrasada" && <span className="sr-only"> (atrasada)</span>}
          </span>
          <PilhaAvatares pessoas={resp} />
        </span>
      )}
    </button>
  );
}
