"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CircleAlert, CircleCheck, CircleX, FileSpreadsheet, LoaderCircle, Upload } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { cn } from "@/lib/utils";
import { carregarTabelas, todosOsCadastros, trocarBase } from "@/lib/data/consultas";
import { comparar, lerPlanilhas, type Bloco, type Troca } from "@/lib/consultas/planilhas";
import { dataBr, juntar, numero } from "@/lib/consultas/regras";
import { EstadoTabelas, useTabelas } from "@/components/consultas/comum";

const NOME_BASE: Record<string, string> = {
  zonas: "Nomes das zonas",
  cnaes: "Descrições dos CNAEs",
  zona_cep: "Zona × CEP",
  zona_cnae: "Zona × CNAE",
  cadastro_cep: "Cadastros × CEP",
};

type Relatorio = {
  blocos: Bloco[];
  trocas: Troca[];
  total: number;
  avisosGerais: string[];
  naoReconhecidas: string[];
  erros: string[];
};

type Fase =
  | { tipo: "inicio" }
  | { tipo: "lendo" }
  | { tipo: "relatorio"; r: Relatorio }
  | { tipo: "trocando"; r: Relatorio; feitas: string[] }
  | { tipo: "pronto"; feitas: string[] }
  | { tipo: "erro"; r: Relatorio; feitas: string[]; msg: string };

/** A tela saiu do menu: volta para o Zoneamento. */
function Voltar() {
  return (
    <Link href="/consultas" className={buttonVariants({ variant: "outline" })}>
      <ArrowLeft aria-hidden />
      Voltar ao Zoneamento
    </Link>
  );
}

/** Atualizar dados: troca as planilhas de base (só quem tem consultas.atualizar). */
export function AtualizarScreen() {
  const { tabelas, erro, recarregar } = useTabelas();
  const [fase, setFase] = useState<Fase>({ tipo: "inicio" });
  const [arrastando, setArrastando] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function processar(arquivos: File[]) {
    if (!tabelas || !arquivos.length) return;
    setFase({ tipo: "lendo" });
    try {
      const lidas = await lerPlanilhas(arquivos);
      const precisaCadastros = lidas.tabelas.some((x) => x.tipo === "cadastro");
      const atuais = precisaCadastros ? await todosOsCadastros() : null;
      const r = comparar(tabelas, lidas.tabelas, atuais);
      setFase({ tipo: "relatorio", r: { ...r, naoReconhecidas: lidas.naoReconhecidas, erros: lidas.erros } });
    } catch (e) {
      setFase({
        tipo: "relatorio",
        r: { blocos: [], trocas: [], total: 0, avisosGerais: [], naoReconhecidas: [], erros: [(e as Error).message] },
      });
    }
  }

  async function trocar(r: Relatorio) {
    const feitas: string[] = [];
    setFase({ tipo: "trocando", r, feitas });
    for (const t of r.trocas) {
      try {
        await trocarBase(t.base, t.linhas);
        feitas.push(t.base);
        setFase({ tipo: "trocando", r, feitas: [...feitas] });
      } catch (e) {
        setFase({ tipo: "erro", r, feitas, msg: (e as Error).message });
        if (feitas.length) await carregarTabelas(true).catch(() => {});
        recarregar();
        return;
      }
    }
    await carregarTabelas(true).catch(() => {});
    recarregar();
    setFase({ tipo: "pronto", feitas });
  }

  function recomecar() {
    setFase({ tipo: "inicio" });
    if (inputRef.current) inputRef.current.value = "";
  }

  if (erro || !tabelas) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-6 p-4 md:p-6">
        <PageHeader titulo="Atualizar dados" acao={<Voltar />} />
        <EstadoTabelas tabelas={tabelas} erro={erro} />
      </div>
    );
  }

  const bases = Object.entries(tabelas.bases).sort(([a], [b]) =>
    Object.keys(NOME_BASE).indexOf(a) - Object.keys(NOME_BASE).indexOf(b),
  );
  const compacto = fase.tipo !== "inicio";

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-4 md:p-6">
      <PageHeader
        titulo="Atualizar dados"
        descricao="Troque as planilhas de base das consultas. Todos passam a ver os dados novos na hora."
        acao={<Voltar />}
      />

      {fase.tipo === "pronto" ? (
        <Card className="space-y-3 p-5 md:p-6">
          <p className="flex items-center gap-2 text-lg font-bold">
            <CircleCheck aria-hidden className="size-6 text-emerald-600" />
            Dados trocados
          </p>
          <p className="text-[0.9375rem]">
            {juntar(fase.feitas.map((b) => NOME_BASE[b]))} já {fase.feitas.length === 1 ? "está" : "estão"} em
            uso. Quem estiver com a consulta aberta vê os dados novos ao recarregar a página.
          </p>
          <div>
            <Button type="button" variant="outline" onClick={recomecar}>
              Enviar outras planilhas
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setArrastando(true);
            }}
            onDragLeave={() => setArrastando(false)}
            onDrop={(e) => {
              e.preventDefault();
              setArrastando(false);
              if (fase.tipo !== "trocando") processar([...e.dataTransfer.files]);
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed text-center transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/40 hover:border-primary/60 hover:bg-primary/5",
              compacto ? "px-5 py-5" : "px-6 py-12",
              arrastando && "border-primary bg-primary/5",
            )}
          >
            <Upload aria-hidden className={cn("text-primary", compacto ? "size-6" : "size-9")} />
            <span className="text-[0.9375rem]">
              <b>Arraste as planilhas para cá</b> ou clique para escolher
            </span>
            <span className="text-sm text-muted-foreground">.xlsx ou .csv · dá para enviar mais de uma de uma vez</span>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.csv,.txt"
              multiple
              className="sr-only"
              disabled={fase.tipo === "trocando" || fase.tipo === "lendo"}
              onChange={(e) => processar([...(e.target.files ?? [])])}
            />
          </label>

          {fase.tipo === "lendo" && (
            <p className="flex items-center gap-2 text-[0.9375rem] text-muted-foreground">
              <LoaderCircle aria-hidden className="size-4 animate-spin" />
              Lendo as planilhas…
            </p>
          )}

          {(fase.tipo === "relatorio" || fase.tipo === "trocando" || fase.tipo === "erro") && (
            <RelatorioView
              r={fase.r}
              feitas={fase.tipo === "relatorio" ? [] : fase.feitas}
              trocando={fase.tipo === "trocando"}
              erro={fase.tipo === "erro" ? fase.msg : ""}
              aoTrocar={() => trocar(fase.r)}
              aoCancelar={recomecar}
            />
          )}
        </>
      )}

      {fase.tipo === "inicio" && (
        <details className="group rounded-2xl border px-5 py-4 text-[0.9375rem]">
          <summary className="cursor-pointer font-semibold">Como as planilhas precisam estar</summary>
          <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed">
            <li><b>Zona × CEP:</b> uma coluna com a zona (ZCE, ZMA…) e outra com o CEP. A coluna do logradouro é opcional.</li>
            <li><b>Zona × CNAE:</b> uma coluna com a zona e outra com o CNAE, em qualquer formato (62023-00/00, 6202-3/00 ou 6202300).</li>
            <li><b>Cadastros × CEP:</b> uma coluna com o número do cadastro imobiliário e outra com o CEP. Mande a lista inteira: cadastro que não estiver nela sai da consulta.</li>
            <li><b>Nomes das zonas</b> (opcional): o código e o nome de cada zona. Uma coluna “Análise manual” com “sim” marca as zonas manuais.</li>
            <li>Uma linha para cada combinação. A ordem das colunas não importa, o cabeçalho é opcional e também vale tudo numa coluna só, como ZMA;37200-001.</li>
          </ul>
        </details>
      )}

      {bases.length > 0 && (
        <section aria-labelledby="bases-tit" className="space-y-2">
          <h2 id="bases-tit" className="font-bold">Dados em uso</h2>
          <ul className="divide-y rounded-2xl border text-[0.9375rem]">
            {bases.map(([b, v]) => (
              <li key={b} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-5 py-3">
                <span className="font-medium">{NOME_BASE[b] ?? b}</span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {numero(v.linhas)} linhas · dados de {dataBr(v.dadosDe)} · trocados em{" "}
                  {new Date(v.atualizadoEm).toLocaleDateString("pt-BR")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Msg({ tipo, children }: { tipo: "sim" | "nao" | "talvez"; children: React.ReactNode }) {
  const Icone = tipo === "sim" ? CircleCheck : tipo === "nao" ? CircleX : CircleAlert;
  return (
    <p className="flex gap-2 text-[0.9375rem] leading-snug">
      <Icone
        aria-hidden
        className={cn(
          "mt-0.5 size-4 shrink-0",
          tipo === "sim" && "text-emerald-600",
          tipo === "nao" && "text-destructive",
          tipo === "talvez" && "text-amber-600",
        )}
      />
      <span>{children}</span>
    </p>
  );
}

function RelatorioView({
  r,
  feitas,
  trocando,
  erro,
  aoTrocar,
  aoCancelar,
}: {
  r: Relatorio;
  feitas: string[];
  trocando: boolean;
  erro: string;
  aoTrocar: () => void;
  aoCancelar: () => void;
}) {
  const vazio = !r.blocos.length && !r.erros.length && !r.naoReconhecidas.length;
  return (
    <section aria-live="polite" aria-label="O que muda" className="space-y-4">
      {r.blocos.map((b) => (
        <Card key={b.titulo} className="gap-2 p-5">
          <h2 className="flex items-center gap-2 font-bold">
            <FileSpreadsheet aria-hidden className="size-5 text-primary" />
            {b.titulo}
          </h2>
          <p className="text-sm break-words text-muted-foreground">{b.origens.join(" · ")}</p>
          {b.resumo.map((t) => (
            <p key={t} className="text-[0.9375rem]">{t}</p>
          ))}
          {b.avisos.map((t) => (
            <Msg key={t} tipo="talvez">{t}</Msg>
          ))}
          {b.mudancas.length > 0 && (
            <details className="text-[0.9375rem]">
              <summary className="cursor-pointer font-medium text-primary">
                Ver {b.mudancas.length === 1 ? "a mudança" : `as ${numero(b.mudancas.length)} mudanças`}
              </summary>
              <pre className="mt-2 max-h-72 overflow-auto rounded-xl bg-muted p-3 font-sans text-sm leading-relaxed whitespace-pre-wrap">
                {b.mudancas.slice(0, 300).join("\n")}
                {b.mudancas.length > 300 ? `\n… e mais ${numero(b.mudancas.length - 300)}` : ""}
              </pre>
            </details>
          )}
        </Card>
      ))}

      <div className="space-y-2">
        {r.avisosGerais.map((t) => (
          <Msg key={t} tipo="talvez">{t}</Msg>
        ))}
        {r.erros.map((e) => (
          <Msg key={e} tipo="nao">Não consegui ler {e}</Msg>
        ))}
        {r.naoReconhecidas.length > 0 && (
          <Msg tipo={r.blocos.length ? "talvez" : "nao"}>
            {r.blocos.length ? "Deixei de lado" : "Não reconheci"} {juntar(r.naoReconhecidas)}. Para ser
            usada, a planilha precisa ter uma coluna com as zonas (ZCE, ZMA…) e outra com o CEP ou o
            CNAE, ou então o número do cadastro imobiliário e o CEP.
          </Msg>
        )}
        {vazio && <Msg tipo="nao">As planilhas enviadas estão vazias.</Msg>}
        {r.blocos.length > 0 && !r.total && (
          <Msg tipo="sim">As planilhas são iguais aos dados atuais. Não há nada para trocar.</Msg>
        )}
        {erro && (
          <Msg tipo="nao">
            Não deu para trocar {feitas.length ? "tudo" : "os dados"}: {erro}
            {feitas.length > 0 && ` Já foram trocados: ${juntar(feitas.map((b) => NOME_BASE[b]))}.`}
          </Msg>
        )}
      </div>

      {r.trocas.length > 0 && !erro && (
        <div className="flex flex-wrap items-center gap-3 border-t pt-4">
          <Button type="button" size="lg" onClick={aoTrocar} disabled={trocando}>
            {trocando ? <LoaderCircle aria-hidden className="animate-spin" /> : <CircleCheck aria-hidden />}
            {trocando ? "Trocando os dados…" : "Usar estes dados"}
          </Button>
          <Button type="button" variant="outline" size="lg" onClick={aoCancelar} disabled={trocando}>
            Cancelar
          </Button>
          <p className="basis-full text-sm text-muted-foreground">
            Ao confirmar, {juntar(r.trocas.map((t) => NOME_BASE[t.base]))}{" "}
            {r.trocas.length === 1 ? "é trocada" : "são trocadas"} para todos que usam as consultas.
          </p>
        </div>
      )}
      {erro && (
        <Button type="button" variant="outline" onClick={aoCancelar}>
          Começar de novo
        </Button>
      )}
    </section>
  );
}
