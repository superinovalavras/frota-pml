"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmentado } from "@/components/segmentado";
import { BotaoCopiar } from "@/components/consultas/comum";
import { cn } from "@/lib/utils";
import {
  NOME_PRIORIDADE,
  curta,
  dataBR,
  hoje,
  pesoPrioridade,
  situacaoPrazo,
  somaDias,
  type Tarefa,
} from "@/lib/sprint/dominio";
import { baixarBlob, gerarXlsx } from "@/lib/sprint/xlsx";
import { Etiqueta, PilhaAvatares, PontoCor, Rotulo, classeCampoSprint } from "./comum";
import { useSprint } from "./casca";
import { BarraFiltros, useFiltros } from "./filtros";

type Ordem = "titulo" | "coluna" | "prazo" | "prioridade" | "concluido";

/** Lista de tarefas (as do quadro) e o Histórico (as arquivadas). */
export function ListaScreen() {
  const { sprint, tarefas, pessoa, abrir } = useSprint();
  const filtros = useFiltros();
  const [aba, setAba] = useState<"quadro" | "historico">("quadro");
  const [ordem, setOrdem] = useState<{ por: Ordem; desc: boolean }>({ por: "prazo", desc: false });
  const h = hoje();
  const [de, setDe] = useState(somaDias(h, -90));
  const [ate, setAte] = useState(h);

  const posColuna = useMemo(() => new Map(sprint.colunas.map((c, i) => [c.id, i])), [sprint.colunas]);
  const linhas = useMemo(() => {
    const base = tarefas.filter((t) =>
      aba === "historico"
        ? t.no_historico && (!t.concluido_em || (t.concluido_em >= de && t.concluido_em <= ate))
        : !t.no_historico,
    );
    const l = base.filter(filtros.passa);
    const cmp: Record<Ordem, (a: Tarefa, b: Tarefa) => number> = {
      titulo: (a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"),
      coluna: (a, b) => (posColuna.get(a.coluna) ?? 99) - (posColuna.get(b.coluna) ?? 99),
      prazo: (a, b) => (a.fim ?? "9").localeCompare(b.fim ?? "9"),
      prioridade: (a, b) => pesoPrioridade(a.prioridade) - pesoPrioridade(b.prioridade),
      concluido: (a, b) => (a.concluido_em ?? "").localeCompare(b.concluido_em ?? ""),
    };
    l.sort((a, b) => cmp[ordem.por](a, b) * (ordem.desc ? -1 : 1));
    return l;
  }, [tarefas, aba, de, ate, filtros.passa, ordem, posColuna]);

  const nomes = (t: Tarefa) => t.responsaveis.map((id) => pessoa(id)?.nome ?? "?").join(", ");
  const nomeColuna = (id: string) => sprint.colunas.find((c) => c.id === id)?.nome ?? id;
  const nomeTipo = (id: string | null) => (id ? (sprint.tipos.find((t) => t.id === id)?.nome ?? "") : "");
  const nomeFrente = (id: string | null) => (id ? (sprint.frentes.find((x) => x.id === id)?.nome ?? "") : "");
  const comFrente = sprint.frentes.length > 0;
  const tabela = () => [
    ["Tarefa", "Coluna", "Responsáveis", "Início", "Prazo", "Prioridade", "Tipo de atividade", ...(comFrente ? ["Frente"] : []), "Entregue em", "Observações"],
    ...linhas.map((t) => [
      t.titulo,
      nomeColuna(t.coluna),
      nomes(t),
      dataBR(t.inicio),
      dataBR(t.fim),
      t.prioridade ? NOME_PRIORIDADE[t.prioridade] : "",
      nomeTipo(t.tipo),
      ...(comFrente ? [nomeFrente(t.frente)] : []),
      dataBR(t.concluido_em),
      t.obs ?? "",
    ]),
  ];

  const cabecalho = (por: Ordem, rotulo: string, className?: string) => {
    const ativo = ordem.por === por;
    return (
      <th scope="col" className={cn("px-3 py-2.5 text-left font-semibold", className)} aria-sort={ativo ? (ordem.desc ? "descending" : "ascending") : "none"}>
        <button
          type="button"
          onClick={() => setOrdem({ por, desc: ativo ? !ordem.desc : false })}
          className="inline-flex items-center gap-1 rounded hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
        >
          {rotulo}
          {ativo && (ordem.desc ? <ArrowDown aria-hidden className="size-3.5" /> : <ArrowUp aria-hidden className="size-3.5" />)}
        </button>
      </th>
    );
  };

  return (
    <div className="space-y-4 px-4 py-4 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmentado
          rotulo="Quais tarefas"
          valor={aba}
          onChange={setAba}
          opcoes={[
            { valor: "quadro", rotulo: "No quadro" },
            { valor: "historico", rotulo: "Histórico" },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <BotaoCopiar
            variant="outline"
            size="sm"
            rotulo="Copiar tabela"
            copiado="Copiada"
            texto={() => tabela().map((l) => l.map((c) => c.replace(/[\t\n]/g, " ")).join("\t")).join("\n")}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              baixarBlob(
                `${aba === "historico" ? "Historico" : "Tarefas"}_${sprint.nome.replace(/[^\p{L}\p{N}]+/gu, "_")}_${h}.xlsx`,
                gerarXlsx([{ nome: aba === "historico" ? "Histórico" : "Tarefas", linhas: tabela(), larguras: [60, 16, 34, 11, 11, 12, 24, ...(comFrente ? [18] : []), 12, 40] }]),
              )
            }
          >
            <Download aria-hidden />
            Baixar planilha
          </Button>
        </div>
      </div>

      {aba === "historico" && (
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Rotulo htmlFor="hist-de">Entregues de</Rotulo>
            <input id="hist-de" type="date" value={de} onChange={(e) => e.target.value && setDe(e.target.value)} className={cn(classeCampoSprint, "h-10 w-auto")} />
          </div>
          <div className="space-y-1.5">
            <Rotulo htmlFor="hist-ate">até</Rotulo>
            <input id="hist-ate" type="date" value={ate} onChange={(e) => e.target.value && setAte(e.target.value)} className={cn(classeCampoSprint, "h-10 w-auto")} />
          </div>
        </div>
      )}

      <BarraFiltros filtros={filtros} />

      <div className="overflow-x-auto rounded-2xl border bg-card">
        <table className="w-full min-w-[46rem] text-[0.9375rem]">
          <thead className="border-b bg-muted/40 text-sm text-muted-foreground">
            <tr>
              {cabecalho("titulo", "Tarefa", "w-[40%]")}
              {cabecalho("coluna", "Coluna")}
              <th scope="col" className="px-3 py-2.5 text-left font-semibold">
                Quem
              </th>
              {cabecalho("prazo", "Prazo")}
              {cabecalho("prioridade", "Prioridade")}
              {aba === "historico" && cabecalho("concluido", "Entregue em")}
            </tr>
          </thead>
          <tbody className="divide-y">
            {linhas.map((t) => {
              const c = sprint.colunas.find((x) => x.id === t.coluna);
              const s = situacaoPrazo(t, sprint.colunas, h);
              const tipo = t.tipo ? sprint.tipos.find((x) => x.id === t.tipo) : undefined;
              const frente = t.frente && t.frente !== sprint.frentes[0]?.id ? sprint.frentes.find((x) => x.id === t.frente) : undefined;
              return (
                <tr key={t.id} className="cursor-pointer hover:bg-muted/40" onClick={() => abrir({ id: t.id })}>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        abrir({ id: t.id });
                      }}
                      className="text-left font-medium hover:text-primary focus-visible:underline focus-visible:outline-none"
                    >
                      {t.titulo}
                    </button>
                    {tipo && (
                      <span className="ml-2 align-middle">
                        <Etiqueta cor={tipo.cor}>{tipo.nome}</Etiqueta>
                      </span>
                    )}
                    {frente && (
                      <span className="ml-2 align-middle">
                        <Etiqueta cor={frente.cor}>{frente.nome}</Etiqueta>
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {c && (
                      <span className="inline-flex items-center gap-1.5">
                        <PontoCor cor={c.cor} />
                        {c.nome}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <PilhaAvatares pessoas={t.responsaveis.map((id) => pessoa(id) ?? { nome: "?", foto_url: null })} max={4} />
                  </td>
                  <td
                    className={cn(
                      "px-3 py-2.5 whitespace-nowrap tabular-nums",
                      s === "atrasada" && "font-semibold text-destructive",
                      s === "perto" && "font-semibold text-st-aguardando",
                    )}
                  >
                    {curta(t.fim) || "—"}
                    {s === "atrasada" && <span className="sr-only"> (atrasada)</span>}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{t.prioridade ? NOME_PRIORIDADE[t.prioridade] : "—"}</td>
                  {aba === "historico" && <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">{dataBR(t.concluido_em) || "—"}</td>}
                </tr>
              );
            })}
            {!linhas.length && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">
                  {aba === "historico" ? "Nada no Histórico nesse período." : "Nenhuma tarefa com esses filtros."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-muted-foreground">
        {linhas.length} {linhas.length === 1 ? "tarefa" : "tarefas"}
      </p>
    </div>
  );
}
