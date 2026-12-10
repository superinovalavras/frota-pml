"use client";

import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  NOME_PRIORIDADE,
  dataBR,
  fechada,
  hoje,
  intervaloTexto,
  longa,
  porPrazo,
  segundaDe,
  somaDias,
  textoSimples,
  type Tarefa,
} from "@/lib/sprint/dominio";
import { baixarBlob, gerarXlsx, type Celula } from "@/lib/sprint/xlsx";
import { Chip, AvatarPessoa, Rotulo, classeCampoSprint } from "./comum";
import { useSprint } from "./casca";
import { SoGestor } from "./acompanhar-screen";

const PERIODOS: [string, string][] = [
  ["quad", "Este quadrimestre"],
  ["quad-ant", "Quadrimestre anterior"],
  ["q1", "1º quadrimestre (jan a abr)"],
  ["q2", "2º quadrimestre (mai a ago)"],
  ["q3", "3º quadrimestre (set a dez)"],
  ["mes", "Este mês"],
  ["mes-ant", "Mês passado"],
  ["semana", "Esta semana"],
  ["semana-ant", "Semana passada"],
  ["ano", "Este ano"],
  ["custom", "Escolher as datas"],
];
const dd = (n: number) => String(n).padStart(2, "0");
const fimMes = (a: number, m: number) => `${a}-${dd(m)}-${dd(new Date(Date.UTC(a, m, 0)).getUTCDate())}`;

function intervalo(k: string): [string, string] | null {
  const t = hoje(), a = +t.slice(0, 4), m = +t.slice(5, 7), seg = segundaDe(t);
  switch (k) {
    case "semana": return [seg, somaDias(seg, 6)];
    case "semana-ant": return [somaDias(seg, -7), somaDias(seg, -1)];
    case "mes": return [`${a}-${dd(m)}-01`, fimMes(a, m)];
    case "mes-ant": {
      const aa = m === 1 ? a - 1 : a, mm = m === 1 ? 12 : m - 1;
      return [`${aa}-${dd(mm)}-01`, fimMes(aa, mm)];
    }
    case "quad": {
      const q0 = Math.floor((m - 1) / 4) * 4 + 1;
      return [`${a}-${dd(q0)}-01`, fimMes(a, q0 + 3)];
    }
    case "quad-ant": {
      let q = Math.floor((m - 1) / 4) - 1, aa = a;
      if (q < 0) { q = 2; aa--; }
      const m0 = q * 4 + 1;
      return [`${aa}-${dd(m0)}-01`, fimMes(aa, m0 + 3)];
    }
    case "q1": return [`${a}-01-01`, fimMes(a, 4)];
    case "q2": return [`${a}-05-01`, fimMes(a, 8)];
    case "q3": return [`${a}-09-01`, `${a}-12-31`];
    case "ano": return [`${a}-01-01`, `${a}-12-31`];
  }
  return null;
}
const periodoTexto = (a: string, b: string) =>
  a.slice(0, 4) === b.slice(0, 4) ? `${intervaloTexto(a, b)} de ${b.slice(0, 4)}` : `${longa(a)} a ${longa(b)}`;
const alta = (t: Tarefa) => t.prioridade === "urgente" || t.prioridade === "alta";

/** Relatório da sprint: prévia e planilha .xlsx (abas Atividades e Resumo). */
export function RelatorioScreen() {
  const { sprint, tarefas, participantes, pessoa, papel, unidadeDona, avisar } = useSprint();
  const [periodo, setPeriodo] = useState("quad");
  const [datas, setDatas] = useState<[string, string]>(() => intervalo("quad")!);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [tipo, setTipo] = useState("");
  const [frente, setFrente] = useState("");
  const [de, ate] = intervalo(periodo) ?? datas;
  const h = hoje();

  // Eixo do relatório = a seção do tipo de atividade (ou o nome dele).
  const eixoDoTipo = useMemo(() => new Map(sprint.tipos.map((t) => [t.id, t.secao?.trim() || t.nome])), [sprint.tipos]);
  const eixos = [...new Set(sprint.tipos.map((t) => t.secao?.trim() || t.nome))];
  const eixoDe = (t: Tarefa) => (t.tipo && eixoDoTipo.get(t.tipo)) || "Sem eixo definido";
  const nomeTipo = (id: string | null) => (id ? (sprint.tipos.find((t) => t.id === id)?.nome ?? "") : "");
  const nomeFrente = (id: string | null) => (id ? (sprint.frentes.find((f) => f.id === id)?.nome ?? "") : "");
  const comFrente = sprint.frentes.length > 0;
  const nomeColuna = (t: Tarefa) => (t.no_historico ? "Histórico" : (sprint.colunas.find((c) => c.id === t.coluna)?.nome ?? ""));

  const x = useMemo(() => {
    const filtradas = tarefas.filter(
      (t) =>
        (!sel.size || t.responsaveis.some((p) => sel.has(p))) &&
        (!tipo || (tipo === "__sem" ? !t.tipo : t.tipo === tipo)) &&
        (!frente || (frente === "__sem" ? !t.frente : t.frente === frente)),
    );
    const noPeriodo = (d?: string | null) => !!d && d >= de && d <= ate;
    const feitas = filtradas
      .filter((t) => fechada(t, sprint.colunas) && noPeriodo(t.concluido_em))
      .sort((a, b) => (a.concluido_em! < b.concluido_em! ? -1 : 1));
    const pend = filtradas.filter((t) => !fechada(t, sprint.colunas) && noPeriodo(t.fim)).sort(porPrazo);
    const ids = sel.size ? [...sel] : [...new Set([...participantes.map((p) => p.id), ...feitas.flatMap((t) => t.responsaveis)])];
    const porPessoa = ids
      .map((id) => ({
        nome: pessoa(id)?.nome ?? "",
        feitas: feitas.filter((t) => t.responsaveis.includes(id)).length,
        alta: feitas.filter((t) => t.responsaveis.includes(id) && alta(t)).length,
        pend: pend.filter((t) => t.responsaveis.includes(id)).length,
      }))
      .filter((r) => r.feitas || r.pend);
    return { feitas, pend, porPessoa };
  }, [tarefas, sel, tipo, frente, de, ate, sprint.colunas, participantes, pessoa]);

  if (!papel.acompanha) return <SoGestor />;

  const nomes = (t: Tarefa) => t.responsaveis.map((id) => pessoa(id)?.nome).filter(Boolean).join(", ");
  const COLS = ["Situação", "Entregue em", "Início", "Prazo", "Tarefa", "Tipo de atividade", ...(comFrente ? ["Frente"] : []), "Eixo do relatório", "Prioridade", "Coluna", "Responsáveis", "Observações", "Detalhes"];
  const linha = (t: Tarefa, situacao: string): string[] => [
    situacao,
    dataBR(t.concluido_em),
    dataBR(t.inicio),
    dataBR(t.fim),
    t.titulo,
    nomeTipo(t.tipo),
    ...(comFrente ? [nomeFrente(t.frente)] : []),
    eixoDe(t),
    t.prioridade ? NOME_PRIORIDADE[t.prioridade] : "",
    nomeColuna(t),
    nomes(t),
    t.obs ?? "",
    textoSimples(t.conteudo).slice(0, 3000),
  ];
  const linhas = [...x.feitas.map((t) => linha(t, "Entregue")), ...x.pend.map((t) => linha(t, t.fim! < h ? "Atrasada" : "Pendente"))];
  const filtrosTexto = `Pessoas: ${sel.size ? [...sel].map((id) => pessoa(id)?.nome).join(", ") : "todos da sprint"} · Tipo de atividade: ${tipo === "__sem" ? "sem tipo" : nomeTipo(tipo) || "todos"}${comFrente ? ` · Frente: ${frente === "__sem" ? "sem frente" : nomeFrente(frente) || "todas"}` : ""}`;
  const titulo = `Relatório de atividades · ${sprint.nome}${unidadeDona ? ` · ${unidadeDona}` : ""}`;

  function baixar() {
    try {
      const porEixo: Celula[][] = [
        ...eixos.map((e) => [e, x.feitas.filter((t) => eixoDe(t) === e).length]),
        ["Sem eixo definido", x.feitas.filter((t) => eixoDe(t) === "Sem eixo definido").length],
      ];
      const resumo: Celula[][] = [
        [titulo],
        ["Período", periodoTexto(de, ate)],
        ["Filtros", filtrosTexto],
        ["Emitido em", dataBR(h)],
        [],
        ["Entregas no período", x.feitas.length],
        ["Entregas de prioridade alta ou urgente", x.feitas.filter(alta).length],
        ["Pendências com prazo no período", x.pend.length],
        ["Pendências atrasadas", x.pend.filter((t) => t.fim! < h).length],
        [],
        ["Entregas por eixo do relatório", "Quantidade"],
        ...porEixo,
        [],
        ["Por pessoa", "Entregas", "Alta ou urgente", "Pendências"],
        ...x.porPessoa.map((r) => [r.nome, r.feitas, r.alta, r.pend]),
      ];
      const iEixo = 10, iPessoa = 12 + porEixo.length;
      const blob = gerarXlsx([
        {
          nome: "Atividades",
          linhas: [COLS, ...(linhas.length ? linhas : [["Nenhuma tarefa no período"]])],
          larguras: [12, 13, 11, 11, 60, 26, ...(comFrente ? [18] : []), 40, 12, 14, 30, 40, 80],
        },
        { nome: "Resumo", linhas: resumo, larguras: [58, 22, 16, 12], negritoEm: [iEixo, iPessoa] },
      ]);
      baixarBlob(`Atividades_${sprint.nome.replace(/[^\p{L}\p{N}]+/gu, "_")}_${de}_a_${ate}.xlsx`, blob);
      avisar("Planilha baixada");
    } catch {
      avisar("Não deu para gerar a planilha. Tente de novo.", true);
    }
  }

  const alternar = (id: string) => {
    const s = new Set(sel);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    setSel(s);
  };
  const mudarData = (i: 0 | 1, v: string) => {
    if (!v) return;
    const n: [string, string] = [de, ate];
    n[i] = v;
    if (n[0] > n[1]) n.reverse();
    setDatas(n);
    setPeriodo("custom");
  };
  const PREVIA = [0, 1, 3, 4, 6, 9];

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-5 md:px-6">
      <Card className="space-y-5 p-5 md:p-6">
        <div>
          <h2 className="text-xl font-bold">Relatório em planilha</h2>
          <p className="text-[0.9375rem] text-muted-foreground">
            Escolha o período e baixe a planilha. Os eixos do relatório são os tipos de atividade da sprint (Configurar).
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Rotulo htmlFor="rel-periodo">Período</Rotulo>
            <select
              id="rel-periodo"
              value={periodo}
              onChange={(e) => {
                if (e.target.value === "custom") setDatas([de, ate]);
                setPeriodo(e.target.value);
              }}
              className={classeCampoSprint}
            >
              {PERIODOS.map(([k, l]) => (
                <option key={k} value={k}>{l}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Rotulo htmlFor="rel-de">De</Rotulo>
            <input id="rel-de" type="date" value={de} onChange={(e) => mudarData(0, e.target.value)} className={classeCampoSprint} />
          </div>
          <div className="space-y-1.5">
            <Rotulo htmlFor="rel-ate">Até</Rotulo>
            <input id="rel-ate" type="date" value={ate} onChange={(e) => mudarData(1, e.target.value)} className={classeCampoSprint} />
          </div>
          <div className="space-y-1.5">
            <Rotulo htmlFor="rel-tipo">Tipo de atividade</Rotulo>
            <select id="rel-tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} className={classeCampoSprint}>
              <option value="">Todos</option>
              {sprint.tipos.map((t) => (
                <option key={t.id} value={t.id}>{t.nome}</option>
              ))}
              <option value="__sem">Sem tipo</option>
            </select>
          </div>
          {sprint.frentes.length > 1 && (
            <div className="space-y-1.5">
              <Rotulo htmlFor="rel-frente">Frente</Rotulo>
              <select id="rel-frente" value={frente} onChange={(e) => setFrente(e.target.value)} className={classeCampoSprint}>
                <option value="">Todas</option>
                {sprint.frentes.map((f) => (
                  <option key={f.id} value={f.id}>{f.nome}</option>
                ))}
                <option value="__sem">Sem frente</option>
              </select>
            </div>
          )}
        </div>
        <div role="group" aria-label="Pessoas no relatório" className="flex flex-wrap gap-2">
          <Chip ativo={!sel.size} onClick={() => setSel(new Set())}>Todos da sprint</Chip>
          {participantes.map((p) => (
            <Chip key={p.id} ativo={sel.has(p.id)} onClick={() => alternar(p.id)} className="pl-1">
              <AvatarPessoa pessoa={p} tamanho="sm" />
              {p.nome}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Button size="lg" onClick={baixar}>
            <Download aria-hidden />
            Baixar planilha
          </Button>
          <p className="text-[0.9375rem] text-muted-foreground">
            {periodoTexto(de, ate)} · {x.feitas.length} entrega{x.feitas.length === 1 ? "" : "s"} e {x.pend.length} pendência
            {x.pend.length === 1 ? "" : "s"}
          </p>
        </div>
      </Card>

      <Card className="space-y-3 p-0">
        <h2 className="px-5 pt-5 text-lg font-bold">Prévia</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] text-[0.9375rem]">
            <thead className="border-y bg-muted/40 text-sm text-muted-foreground">
              <tr>
                {PREVIA.map((i) => (
                  <th key={i} scope="col" className="px-4 py-2.5 text-left font-semibold">{COLS[i]}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {linhas.slice(0, 60).map((r, n) => (
                <tr key={n}>
                  {PREVIA.map((i) => (
                    <td
                      key={i}
                      className={cn(
                        "px-4 py-2.5 align-top",
                        i === 4 ? "font-medium" : "text-muted-foreground",
                        i === 0 && r[0] === "Atrasada" && "font-semibold text-destructive",
                        i <= 3 && "whitespace-nowrap tabular-nums",
                      )}
                    >
                      {r[i]}
                    </td>
                  ))}
                </tr>
              ))}
              {!linhas.length && (
                <tr>
                  <td colSpan={PREVIA.length} className="px-4 py-8 text-center text-muted-foreground">
                    Nenhuma tarefa no período com esses filtros.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {linhas.length > 0 && (
          <p className="px-5 pb-5 text-sm text-muted-foreground">
            {linhas.length > 60 ? `Mostrando 60 de ${linhas.length} linhas. ` : ""}A planilha também traz tipo, prioridade, coluna,
            observações e detalhes de cada tarefa, e uma aba de resumo por eixo e por pessoa.
          </p>
        )}
      </Card>
    </div>
  );
}
