"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, CircleAlert, Search, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  descDe,
  dobrar,
  fmtCnae,
  numero,
  palavras,
  plural,
  soDigitos,
  temLetra,
  zonaLonga,
  type Atividade,
  type Tabelas,
} from "@/lib/consultas/regras";
import type { ArquivoRelatorio } from "@/lib/relatorio-arquivo";
import {
  BotaoPdf,
  EtiquetaZona,
  TituloAba,
  classeCampo,
  momentoDaConsulta,
} from "@/components/consultas/comum";

/** Atividades por zona: escolhe a zona e vê todos os CNAEs permitidos nela. */
export function AbaAtividades({ t }: { t: Tabelas }) {
  const porZona = useMemo(() => {
    const m = new Map<string, Atividade[]>();
    for (const z of Object.keys(t.zonas)) m.set(z, []);
    for (const a of t.cnaes.values()) {
      for (const z of a.zonas) {
        if (!m.has(z)) m.set(z, []);
        m.get(z)!.push(a);
      }
    }
    for (const lista of m.values()) lista.sort((x, y) => x.cod.localeCompare(y.cod));
    return m;
  }, [t]);
  const zonas = useMemo(
    () => [...porZona.keys()].sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true })),
    [porZona],
  );

  const [zona, setZona] = useState("");
  const [q, setQ] = useState("");
  const filtroRef = useRef<HTMLInputElement>(null);

  const todas = useMemo(() => (zona ? (porZona.get(zona) ?? []) : []), [porZona, zona]);
  const lista = useMemo(() => filtrar(todas, q), [todas, q]);

  return (
    <div className="space-y-6">
      <TituloAba titulo="O que pode funcionar em cada zona?">
        Dados de {t.versao || "—"} · {numero(zonas.length)} zonas
      </TituloAba>

      {/* overflow-visible: a lista de zonas passa da borda do cartão. */}
      <Card className="grid gap-x-6 gap-y-4 overflow-visible p-5 md:grid-cols-2 md:p-6">
        <div className="space-y-2">
          <label htmlFor="zona" className="text-[0.9375rem] font-semibold">
            Zona
          </label>
          <CampoZona t={t} zonas={zonas} porZona={porZona} zona={zona} aoEscolher={setZona} />
        </div>

        <div className="space-y-2">
          <label htmlFor="filtro-cnae" className="text-[0.9375rem] font-semibold">
            Procurar na lista
          </label>
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
            <input
              id="filtro-cnae"
              ref={filtroRef}
              type="search"
              placeholder="Código ou nome da atividade"
              autoComplete="off"
              spellCheck={false}
              disabled={!zona}
              className={cn(classeCampo, "text-base [&::-webkit-search-cancel-button]:hidden disabled:cursor-not-allowed disabled:opacity-60")}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            {q && (
              <button
                type="button"
                aria-label="Apagar a busca"
                title="Apagar a busca"
                onClick={() => {
                  setQ("");
                  filtroRef.current?.focus();
                }}
                className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
              >
                <X aria-hidden className="size-4" />
              </button>
            )}
          </div>
        </div>
      </Card>

      <section aria-label="Atividades da zona" aria-live="polite">
        {!zona ? (
          <div className="rounded-2xl border border-dashed px-6 py-10 text-center">
            <p className="text-lg font-semibold">A lista aparece aqui</p>
            <p className="mx-auto mt-1 max-w-[60ch] text-[0.9375rem] text-muted-foreground">
              Escolha a zona para ver todas as atividades (CNAEs) permitidas nela.
            </p>
          </div>
        ) : (
          <Card className="gap-0 p-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <EtiquetaZona zona={zona} nome={t.zonas[zona] ?? ""} />
                <h3 className="font-bold">
                  {q.trim()
                    ? `${plural(lista.length, "1 atividade encontrada", `${numero(lista.length)} atividades encontradas`)} de ${numero(todas.length)}`
                    : plural(todas.length, "1 atividade permitida", `${numero(todas.length)} atividades permitidas`)}
                </h3>
              </div>
              {lista.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  <BotaoPdf size="sm" gerar={() => pdfDaZona(t, zona, lista, todas.length, q.trim())} />
                </div>
              )}
            </div>
            {t.manuais.has(zona) && (
              <p className="flex items-start gap-2 border-b bg-amber-50 px-5 py-3 text-[0.9375rem] text-amber-950 dark:bg-amber-500/10 dark:text-amber-50">
                <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400" />
                Zona de análise manual: peça orientação antes de decidir.
              </p>
            )}
            {lista.length ? (
              <ul className="divide-y">
                {lista.map((a) => (
                  <li key={a.cod} className="grid gap-x-5 gap-y-0.5 px-5 py-3 sm:grid-cols-[7rem_minmax(0,1fr)]">
                    <p className="text-sm font-semibold tabular-nums text-muted-foreground sm:pt-0.5">{fmtCnae(a.cod)}</p>
                    <p className="text-[0.9375rem] leading-snug">{descDe(a)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-4 text-[0.9375rem] text-muted-foreground">
                {todas.length
                  ? `Nenhuma atividade desta zona tem “${q.trim()}”. Confira o que foi digitado ou apague a busca.`
                  : "A tabela não tem atividades para esta zona."}
              </p>
            )}
          </Card>
        )}
      </section>
    </div>
  );
}

/**
 * Zona: dá para escrever (o código, como "ZEP", ou parte do nome) ou abrir
 * a lista e escolher. Enter ou clique escolhe; ao sair do campo, um código
 * exato ou uma única zona encontrada também valem.
 */
function CampoZona({
  t,
  zonas,
  porZona,
  zona,
  aoEscolher,
}: {
  t: Tabelas;
  zonas: string[];
  porZona: Map<string, Atividade[]>;
  zona: string;
  aoEscolher: (z: string) => void;
}) {
  const [texto, setTexto] = useState("");
  const [aberta, setAberta] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listaRef = useRef<HTMLUListElement>(null);

  const opcoes = useMemo(() => {
    const q = dobrar(texto.trim());
    if (!q) return zonas;
    const exatas = zonas.filter((z) => dobrar(z) === q);
    const resto = zonas.filter(
      (z) => !exatas.includes(z) && dobrar(`${z} ${t.zonas[z] ?? ""}`).includes(q),
    );
    return [...exatas, ...resto];
  }, [texto, zonas, t]);

  // Seleciona depois que o texto da zona escolhida já está no campo.
  const selecionar = useRef(false);
  useEffect(() => {
    if (!selecionar.current) return;
    selecionar.current = false;
    if (document.activeElement === inputRef.current) inputRef.current?.select();
  }, [texto]);

  useEffect(() => {
    listaRef.current?.querySelector(`[data-i="${ativo}"]`)?.scrollIntoView({ block: "nearest" });
  }, [ativo, aberta]);

  function escolher(z: string) {
    aoEscolher(z);
    setTexto(zonaLonga(t, z));
    setAberta(false);
    // Fica tudo selecionado: escrever de novo troca a zona, não emenda.
    selecionar.current = true;
  }
  function aoSair() {
    setAberta(false);
    const q = dobrar(texto.trim());
    if (!q) {
      aoEscolher("");
      return;
    }
    const exata = zonas.find((z) => dobrar(z) === q);
    if (exata) return escolher(exata);
    if (opcoes.length === 1) return escolher(opcoes[0]);
    // Não deu para saber qual: volta para a zona que estava.
    setTexto(zona ? zonaLonga(t, zona) : "");
  }
  const contagem = (z: string) => {
    const n = porZona.get(z)?.length ?? 0;
    return plural(n, "1 atividade", `${numero(n)} atividades`);
  };

  return (
    <div className="relative">
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
      <input
        id="zona"
        ref={inputRef}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={aberta}
        aria-controls="zona-lista"
        aria-activedescendant={aberta && opcoes.length ? `zona-op-${ativo}` : undefined}
        placeholder="Escreva ou escolha a zona"
        autoComplete="off"
        spellCheck={false}
        className={cn(classeCampo, "text-base")}
        value={texto}
        onFocus={(e) => {
          e.currentTarget.select();
          setAtivo(0);
          setAberta(true);
        }}
        onClick={(e) => {
          if (!aberta) e.currentTarget.select();
          setAberta(true);
        }}
        onChange={(e) => {
          setTexto(e.target.value);
          setAtivo(0);
          setAberta(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            if (!aberta) return setAberta(true);
            if (opcoes.length) setAtivo((i) => (i + 1) % opcoes.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (opcoes.length) setAtivo((i) => (i - 1 + opcoes.length) % opcoes.length);
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (aberta && opcoes[ativo]) escolher(opcoes[ativo]);
          } else if (e.key === "Escape") {
            setAberta(false);
          }
        }}
        onBlur={aoSair}
      />
      {texto ? (
        <button
          type="button"
          aria-label="Apagar a zona"
          title="Apagar a zona"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setTexto("");
            aoEscolher("");
            setAberta(true);
            inputRef.current?.focus();
          }}
          className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
        >
          <X aria-hidden className="size-4" />
        </button>
      ) : (
        <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
      )}

      {aberta && (
        <ul
          id="zona-lista"
          ref={listaRef}
          role="listbox"
          aria-label="Zonas"
          className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-[min(22rem,60vh)] overflow-y-auto overscroll-contain rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg shadow-black/10"
          onMouseDown={(e) => e.preventDefault() /* não tira o foco do campo */}
        >
          {opcoes.map((z, i) => (
            <li
              key={z}
              id={`zona-op-${i}`}
              data-i={i}
              role="option"
              aria-selected={i === ativo}
              onMouseMove={() => i !== ativo && setAtivo(i)}
              onClick={() => escolher(z)}
              className={cn(
                "flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2",
                i === ativo && "bg-primary/10",
              )}
            >
              <EtiquetaZona zona={z} nome={t.zonas[z] ?? ""} />
              <span className="min-w-0 flex-1 text-[0.9375rem] leading-snug">{t.zonas[z] || z}</span>
              <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{contagem(z)}</span>
            </li>
          ))}
          {!opcoes.length && (
            <li role="presentation" className="px-3 py-2 text-sm text-muted-foreground">
              Nenhuma zona com “{texto.trim()}”. Confira o que foi escrito.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

/**
 * Filtra pelo código (só números: o começo do código, com ou sem ponto e
 * traço) ou pelo nome (todas as palavras digitadas, sem ligar para acento).
 */
function filtrar(lista: Atividade[], q: string): Atividade[] {
  const texto = q.trim();
  if (!texto) return lista;
  if (!temLetra(texto)) {
    const d = soDigitos(texto);
    return d ? lista.filter((a) => a.cod.startsWith(d)) : lista;
  }
  const termos = palavras(texto);
  return lista.filter((a) => {
    const desc = dobrar(a.desc);
    return termos.every((p) => desc.includes(p));
  });
}

function pdfDaZona(
  t: Tabelas,
  zona: string,
  lista: Atividade[],
  total: number,
  q: string,
): ArquivoRelatorio {
  return {
    titulo: `Atividades permitidas na zona ${zonaLonga(t, zona)}`,
    emPe: true,
    linhasInfo: [
      q
        ? `${plural(lista.length, "1 atividade", `${numero(lista.length)} atividades`)} com “${q}”, de ${numero(total)} permitidas na zona`
        : plural(total, "1 atividade permitida", `${numero(total)} atividades permitidas`),
      ...(t.manuais.has(zona) ? ["Zona de análise manual: peça orientação antes de decidir."] : []),
      `Fonte: planilha Zona × CNAE do Redesim + Livre (dados de ${t.versao}). ${momentoDaConsulta()}.`,
    ],
    secoes: [{ cabecalho: ["CNAE", "Atividade"], linhas: lista.map((a) => [fmtCnae(a.cod), descDe(a)]) }],
    nomeArquivo: `atividades-zona-${zona}`.replace(/[^\w-]+/g, "-"),
  };
}
