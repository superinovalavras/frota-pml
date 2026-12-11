"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CircleAlert,
  CircleCheck,
  CircleX,
  MapPin,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { ArquivoRelatorio } from "@/lib/relatorio-arquivo";
import { cn } from "@/lib/utils";
import {
  avaliar,
  descDe,
  extrairCodigos,
  fmtCep,
  fmtCnae,
  juntar,
  lerCep,
  mascararCep,
  numero,
  plural,
  resumo,
  soDigitos,
  sugestoesCnae,
  temCodigo,
  temLetra,
  textoVeredito,
  trechos,
  zonaLonga,
  type Atividade,
  type Avaliacao,
  type Endereco,
  type Sugestoes,
  type Tabelas,
} from "@/lib/consultas/regras";
import {
  BotaoCopiar,
  BotaoPdf,
  EtiquetaZona,
  Info,
  TituloAba,
  classeCampo,
  momentoDaConsulta,
} from "@/components/consultas/comum";

/** Aba Zoneamento: a atividade (CNAE) pode funcionar neste CEP? */
export function AbaZoneamento({
  t,
  cepInicial,
  ativa,
}: {
  t: Tabelas;
  cepInicial: string;
  ativa: boolean;
}) {
  return (
    <div className="space-y-6">
      <TituloAba titulo="A atividade pode funcionar aqui?">
        Dados de {t.versao || "—"} · {numero(t.ceps.size)} CEPs ·{" "}
        {numero([...t.cnaes.values()].filter((c) => c.zonas.length).length)} CNAEs
      </TituloAba>
      {/* Vir de outro CEP (Cadastro × CEP) recomeça a consulta. */}
      <Consulta key={cepInicial} t={t} cepInicial={cepInicial} ativa={ativa} />
    </div>
  );
}

function Consulta({ t, cepInicial, ativa }: { t: Tabelas; cepInicial: string; ativa: boolean }) {
  const [cepTexto, setCepTexto] = useState(() => mascararCep(cepInicial));
  const [cep, setCep] = useState(() => lerCep(t, cepInicial, true));
  const [ativs, setAtivs] = useState<string[]>([]);
  const [sufixos, setSufixos] = useState<Record<string, string>>({});
  const [piscando, setPiscando] = useState<string | null>(null);
  const cepRef = useRef<HTMLInputElement>(null);
  const cnaeRef = useRef<HTMLInputElement>(null);

  // Foco só ao abrir a tela nesta aba (as outras abas ficam montadas,
  // escondidas, e não podem roubar o foco). Veio do Cadastro × CEP com o
  // CEP pronto: segue para os CNAEs.
  const ativaAoMontar = useRef(ativa);
  useEffect(() => {
    if (ativaAoMontar.current) (cepInicial ? cnaeRef : cepRef).current?.focus();
  }, [cepInicial]);

  function adicionar(cods: string[]) {
    const novos: string[] = [];
    for (const c of cods) {
      if (ativs.includes(c)) setPiscando(c);
      else if (!novos.includes(c)) novos.push(c);
    }
    if (novos.length) setAtivs((a) => [...a, ...novos]);
  }
  function remover(cod: string) {
    setAtivs((a) => a.filter((c) => c !== cod));
    setSufixos((s) => {
      const n = { ...s };
      delete n[cod];
      return n;
    });
  }
  function limparTudo() {
    setCepTexto("");
    setCep({ end: null, erro: "" });
    setAtivs([]);
    setSufixos({});
    cepRef.current?.focus();
  }

  const atividades = ativs.map((c) => t.cnaes.get(c)!).filter(Boolean);

  return (
    <>
      {/* overflow-visible: a lista de sugestões passa da borda do cartão. */}
      <Card className="grid gap-x-6 gap-y-2 overflow-visible p-5 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:p-6">
        {/* 1. CEP */}
        <div className="space-y-2">
          <label htmlFor="cep" className="text-[0.9375rem] font-semibold">
            CEP do imóvel
          </label>
          <div className="relative">
            <MapPin aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
            <input
              id="cep"
              ref={cepRef}
              type="text"
              inputMode="numeric"
              placeholder="00000-000"
              autoComplete="off"
              spellCheck={false}
              aria-describedby="cep-info"
              aria-invalid={!!cep.erro}
              className={classeCampo}
              value={cepTexto}
              onChange={(e) => {
                const v = mascararCep(e.target.value);
                setCepTexto(v);
                setCep(lerCep(t, v, false));
              }}
              onBlur={() => setCep(lerCep(t, cepTexto, true))}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                const r = lerCep(t, cepTexto, true);
                setCep(r);
                if (r.end) cnaeRef.current?.focus(); // CEP certo: segue para os CNAEs
              }}
            />
            {cepTexto && (
              <BotaoLimpar
                rotulo="Apagar o CEP"
                onClick={() => {
                  setCepTexto("");
                  setCep({ end: null, erro: "" });
                  cepRef.current?.focus();
                }}
              />
            )}
          </div>
          <Info id="cep-info" erro={!!cep.erro}>
            {cep.erro ||
              (cep.end && (
                <>
                  <CircleCheck aria-hidden className="size-4 shrink-0 text-emerald-600" />
                  <span>{cep.end.rua || "CEP encontrado"}</span>
                  {cep.end.zonas.map((z) => (
                    <EtiquetaZona key={z} zona={z} nome={t.zonas[z] ?? ""} />
                  ))}
                </>
              ))}
          </Info>
        </div>

        {/* 2. Atividades */}
        <CampoAtividades
          t={t}
          inputRef={cnaeRef}
          ativs={atividades}
          sufixos={sufixos}
          piscando={piscando}
          aoPiscar={() => setPiscando(null)}
          aoAdicionar={(cods, suf) => {
            if (suf) setSufixos((s) => ({ ...s, ...suf }));
            adicionar(cods);
          }}
          aoRemover={remover}
        />
      </Card>
      <p className="-mt-3 px-1 text-sm text-muted-foreground">
        Dá para colar todos os CNAEs do processo de uma vez. Aceita o código como vem do SINAL
        (62023-00/00) ou do IBGE (6202-3/00 ou 6202300).
      </p>

      <Resultado t={t} end={cep.end} ativs={atividades} sufixos={sufixos} aoLimpar={limparTudo} />
    </>
  );
}

function BotaoLimpar({ rotulo, onClick }: { rotulo: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={rotulo}
      title={rotulo}
      onClick={onClick}
      className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    >
      <X aria-hidden className="size-4" />
    </button>
  );
}

/* ===== Atividades (combobox com etiquetas) ===== */

function CampoAtividades({
  t,
  inputRef,
  ativs,
  sufixos,
  piscando,
  aoPiscar,
  aoAdicionar,
  aoRemover,
}: {
  t: Tabelas;
  inputRef: React.RefObject<HTMLInputElement | null>;
  ativs: Atividade[];
  sufixos: Record<string, string>;
  piscando: string | null;
  aoPiscar: () => void;
  aoAdicionar: (cods: string[], sufixos?: Record<string, string>) => void;
  aoRemover: (cod: string) => void;
}) {
  const [q, setQ] = useState("");
  const [lista, setLista] = useState<Sugestoes | null>(null);
  const [ativo, setAtivo] = useState(0);
  const [msg, setMsg] = useState("");
  const listaRef = useRef<HTMLUListElement>(null);
  const aberta = !!lista && (lista.itens.length > 0 || !!lista.nota || !!lista.vazio);

  useEffect(() => {
    if (!piscando) return;
    const tm = setTimeout(aoPiscar, 700);
    return () => clearTimeout(tm);
  }, [piscando, aoPiscar]);

  useEffect(() => {
    listaRef.current
      ?.querySelector(`[data-i="${ativo}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [ativo, lista]);

  function abrir(s: Sugestoes) {
    setLista(s);
    setAtivo(0);
  }
  function fechar() {
    setLista(null);
  }

  /** Transforma o que foi digitado ou colado em etiquetas; devolve se achou algum código. */
  function processar(texto: string): boolean {
    const { validos, invalidos, classes, sufixos: suf } = extrairCodigos(t, texto);
    const ja = ativs.map((a) => a.cod);
    const repetidos = validos.filter((c) => ja.includes(c));
    aoAdicionar(validos, suf);
    const partes: string[] = [];
    if (invalidos.length) {
      partes.push(
        `Não encontrei ${invalidos.length > 1 ? "os códigos" : "o código"} ${juntar(invalidos)} na lista oficial de CNAEs. Confira os dígitos.`,
      );
    }
    if (repetidos.length) {
      partes.push(
        `${juntar(repetidos.map((c) => fmtCnae(c, sufixos)))} já ${repetidos.length > 1 ? "estavam" : "estava"} na lista.`,
      );
    }
    setMsg(partes.join(" "));
    if (classes.length) {
      setQ(classes[0]);
      abrir({ ...sugestoesCnae(t, classes[0]), nota: `${classes[0]} é uma classe. Escolha a subclasse:` });
    } else {
      setQ("");
      fechar();
    }
    return validos.length + classes.length + invalidos.length > 0;
  }

  function escolher(a: Atividade) {
    const d = soDigitos(q);
    // Escolhido a partir do código do SINAL: guarda os 2 dígitos do fim.
    const suf = d.length === 9 && d.startsWith(a.cod) ? { [a.cod]: d.slice(7) } : undefined;
    setQ("");
    setMsg("");
    fechar();
    aoAdicionar([a.cod], suf);
    inputRef.current?.focus();
  }

  return (
    <div className="space-y-2">
      <label htmlFor="cnae" className="text-[0.9375rem] font-semibold">
        Atividades (CNAE)
      </label>
      <div className="relative">
        <div
          className="flex min-h-12 cursor-text flex-wrap items-center gap-1.5 rounded-xl border border-input bg-background py-1.5 pr-2 pl-11 transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/40"
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).closest("button") || e.target === inputRef.current) return;
            e.preventDefault();
            inputRef.current?.focus();
          }}
        >
          <Search aria-hidden className="pointer-events-none absolute top-6 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
          {ativs.length > 0 && (
            <ul className="contents" aria-label="Atividades escolhidas">
              {ativs.map((a) => (
                <li
                  key={a.cod}
                  className={cn(
                    "inline-flex h-8 items-center gap-1 rounded-lg bg-muted pr-1 pl-2.5 text-sm font-semibold tabular-nums transition-colors",
                    piscando === a.cod && "bg-amber-200 dark:bg-amber-500/40",
                  )}
                  title={descDe(a)}
                >
                  {fmtCnae(a.cod, sufixos)}
                  <button
                    type="button"
                    aria-label={`Tirar ${fmtCnae(a.cod, sufixos)}`}
                    onClick={() => {
                      aoRemover(a.cod);
                      inputRef.current?.focus();
                    }}
                    className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <X aria-hidden className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <input
            id="cnae"
            ref={inputRef}
            type="text"
            placeholder={ativs.length ? "Mais uma atividade…" : "Código ou nome da atividade"}
            autoComplete="off"
            spellCheck={false}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={aberta}
            aria-controls="cnae-lista"
            aria-activedescendant={aberta && lista!.itens.length ? `cnae-op-${ativo}` : undefined}
            aria-describedby="cnae-msg"
            className="h-9 min-w-[12rem] flex-1 bg-transparent text-lg outline-none placeholder:text-muted-foreground/80"
            value={q}
            onChange={(e) => {
              const v = e.target.value;
              setQ(v);
              if (!v.trim()) return fechar();
              if (msg) setMsg("");
              // Vírgula ou ponto e vírgula depois de um código fecham a etiqueta
              if (/[,;]\s*$/.test(v) && /\d/.test(v)) {
                processar(v);
                return;
              }
              abrir(sugestoesCnae(t, v));
            }}
            onPaste={(e) => {
              const colado = e.clipboardData.getData("text");
              if (!temCodigo(colado)) return; // só texto: busca normal
              e.preventDefault();
              processar(`${q} ${colado}`);
            }}
            onKeyDown={(e) => {
              const itens = lista?.itens ?? [];
              if (aberta && itens.length) {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setAtivo((i) => (i + 1) % itens.length);
                  return;
                }
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setAtivo((i) => (i - 1 + itens.length) % itens.length);
                  return;
                }
                if (e.key === "Enter") {
                  e.preventDefault();
                  escolher(itens[ativo]);
                  return;
                }
              }
              if (e.key === "Escape") {
                e.preventDefault();
                fechar();
              } else if (e.key === "Enter") {
                e.preventDefault();
                if (q.trim() && !processar(q.trim())) {
                  setMsg("Escolha uma atividade da lista ou digite o código.");
                }
              } else if (e.key === "Backspace" && !q && ativs.length) {
                aoRemover(ativs[ativs.length - 1].cod); // apagar com o campo vazio tira a última
              }
            }}
            onBlur={() => {
              fechar();
              // Saiu do campo com um código completo digitado: vira etiqueta
              const v = q.trim();
              if (v && !temLetra(v) && extrairCodigos(t, v).validos.length) processar(v);
            }}
          />
        </div>

        {aberta && (
          <ul
            id="cnae-lista"
            ref={listaRef}
            role="listbox"
            aria-label="Atividades encontradas"
            className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-[min(22rem,60vh)] overflow-y-auto overscroll-contain rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg shadow-black/10"
            onMouseDown={(e) => e.preventDefault() /* não tira o foco do campo */}
          >
            {lista!.nota && <li role="presentation" className="px-3 py-2 text-sm text-muted-foreground">{lista!.nota}</li>}
            {lista!.itens.map((a, i) => (
              <li
                key={a.cod}
                id={`cnae-op-${i}`}
                data-i={i}
                role="option"
                aria-selected={i === ativo}
                onMouseMove={() => i !== ativo && setAtivo(i)}
                onClick={() => escolher(a)}
                className={cn(
                  "cursor-pointer rounded-lg px-3 py-2",
                  i === ativo && "bg-primary/10",
                )}
              >
                <span className="block text-sm font-semibold tabular-nums">{fmtCnae(a.cod)}</span>
                <span className="block text-[0.9375rem] leading-snug text-muted-foreground [&_strong]:font-semibold [&_strong]:text-foreground">
                  {trechos(a.desc, lista!.termos).map((p, k) =>
                    p.forte ? <strong key={k}>{p.t}</strong> : <span key={k}>{p.t}</span>,
                  )}
                  {!a.zonas.length && " · sem regra na tabela"}
                </span>
              </li>
            ))}
            {!lista!.itens.length && lista!.vazio && (
              <li role="presentation" className="px-3 py-2 text-sm text-muted-foreground">{lista!.vazio}</li>
            )}
          </ul>
        )}
      </div>
      <Info id="cnae-msg" erro={!!msg}>
        {msg}
      </Info>
    </div>
  );
}

/* ===== Resultado ===== */

const ESTILO_VEREDITO = {
  sim: {
    caixa: "bg-emerald-50 text-emerald-950 ring-emerald-600/25 dark:bg-emerald-500/10 dark:text-emerald-50",
    icone: CircleCheck,
    cor: "text-emerald-700 dark:text-emerald-400",
  },
  nao: {
    caixa: "bg-red-50 text-red-950 ring-red-600/25 dark:bg-red-500/10 dark:text-red-50",
    icone: CircleX,
    cor: "text-red-700 dark:text-red-400",
  },
  manual: {
    caixa: "bg-amber-50 text-amber-950 ring-amber-600/30 dark:bg-amber-500/10 dark:text-amber-50",
    icone: CircleAlert,
    cor: "text-amber-700 dark:text-amber-400",
  },
} as const;

function Resultado({
  t,
  end,
  ativs,
  sufixos,
  aoLimpar,
}: {
  t: Tabelas;
  end: Endereco | null;
  ativs: Atividade[];
  sufixos: Record<string, string>;
  aoLimpar: () => void;
}) {
  const [copiaManual, setCopiaManual] = useState("");
  const r = useMemo(() => (end && ativs.length ? avaliar(end, ativs) : null), [end, ativs]);

  if (!end && !ativs.length) {
    return (
      <section aria-label="Resultado" className="rounded-2xl border border-dashed px-6 py-10 text-center">
        <p className="text-lg font-semibold">O resultado aparece aqui</p>
        <p className="mt-1 text-[0.9375rem] text-muted-foreground">
          Informe o CEP do imóvel e pelo menos um CNAE.
        </p>
        <p className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><CircleCheck aria-hidden className="size-4 text-emerald-600" />Pode deferir</span>
          <span className="inline-flex items-center gap-1.5"><CircleX aria-hidden className="size-4 text-red-600" />Não pode deferir</span>
          <span className="inline-flex items-center gap-1.5"><CircleAlert aria-hidden className="size-4 text-amber-600" />Peça orientação</span>
        </p>
      </section>
    );
  }

  const cabCep = end && (
    <p className="text-sm font-medium tabular-nums opacity-80">
      CEP {fmtCep(end.cep)}
      {end.rua ? ` · ${end.rua}` : ""}
    </p>
  );

  if (!end) {
    return (
      <section aria-label="Resultado" aria-live="polite">
        <ListaAtividades t={t} ativs={ativs} sufixos={sufixos} />
        <p className="mt-3 px-1 text-[0.9375rem] text-muted-foreground">Falta o CEP do imóvel para dar o resultado.</p>
      </section>
    );
  }
  if (!r) {
    return (
      <section aria-label="Resultado" aria-live="polite">
        <Card className="space-y-3 p-5">
          {cabCep}
          <ZonasDoCep t={t} end={end} />
          <p className="text-[0.9375rem] text-muted-foreground">Agora adicione os CNAEs da empresa.</p>
        </Card>
      </section>
    );
  }

  const v = textoVeredito(t, end, ativs, r, sufixos);
  const estilo = ESTILO_VEREDITO[r.tipo];
  const Icone = estilo.icone;
  const texto = () => resumo(t, end, r, v, sufixos);

  return (
    <section aria-label="Resultado" aria-live="polite" className="space-y-4">
      <div className={cn("flex gap-4 rounded-2xl p-5 ring-1 md:p-6", estilo.caixa)}>
        <Icone aria-hidden className={cn("mt-0.5 size-9 shrink-0", estilo.cor)} strokeWidth={2.25} />
        <div className="min-w-0 space-y-1.5">
          {cabCep}
          <h3 className="text-2xl leading-tight font-extrabold tracking-tight md:text-[1.75rem]">{v.titulo}</h3>
          {v.linhas.map((l) => (
            <p key={l} className="max-w-[65ch] text-[0.9375rem] leading-relaxed">{l}</p>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <BotaoCopiar texto={texto} rotulo="Copiar resumo" copiado="Resumo copiado" aoFalhar={setCopiaManual} />
        <BotaoPdf gerar={() => pdfDaConsulta(t, end, r, v, sufixos)} />
        <Button type="button" variant="outline" onClick={aoLimpar}>
          <RotateCcw aria-hidden />
          Nova consulta
        </Button>
      </div>
      {copiaManual && (
        <div className="space-y-2">
          <p className="text-sm">O navegador não deixou copiar sozinho. O texto já está selecionado: aperte Ctrl+C.</p>
          <textarea
            readOnly
            rows={8}
            aria-label="Resumo da consulta"
            className="w-full rounded-xl border bg-background p-3 text-sm"
            value={copiaManual}
            ref={(el) => el?.select()}
          />
        </div>
      )}

      <ListaAtividades t={t} ativs={ativs} sufixos={sufixos} end={end} status={r.status} />
    </section>
  );
}

function ZonasDoCep({ t, end }: { t: Tabelas; end: Endereco }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
      {end.zonas.map((z) => (
        <li key={z} className="inline-flex items-center gap-1.5">
          <EtiquetaZona zona={z} nome={t.zonas[z] ?? ""} />
          <span>{t.zonas[z]}</span>
          {t.manuais.has(z) && <span className="text-muted-foreground">· análise manual</span>}
        </li>
      ))}
    </ul>
  );
}

/** Com CEP, um selo por atividade; sem CEP, onde cada uma é permitida. */
function ListaAtividades({
  t,
  ativs,
  sufixos,
  end,
  status,
}: {
  t: Tabelas;
  ativs: Atividade[];
  sufixos: Record<string, string>;
  end?: Endereco;
  status?: ReturnType<typeof avaliar>["status"];
}) {
  return (
    <Card className="gap-0 p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5">
        <h3 className="font-bold">{ativs.length === 1 ? "Atividade" : `${ativs.length} atividades`}</h3>
        {end && <ZonasDoCep t={t} end={end} />}
      </div>
      <ul className="divide-y">
        {ativs.map((a, i) => {
          const s = status?.[i];
          let porque: string;
          let selo: React.ReactNode = null;
          if (!s) {
            porque = a.zonas.length ? `Permitida em: ${a.zonas.join(", ")}` : "Não está na tabela de zoneamento";
          } else if (s.ok === null) {
            porque = "Não está na tabela de zoneamento";
            selo = <Selo tipo="manual">Sem regra</Selo>;
          } else if (s.ok) {
            porque = `Permitida neste CEP em: ${s.aqui.join(", ")}`;
            selo = <Selo tipo="sim">Permitida</Selo>;
          } else {
            porque = `Só é permitida em: ${a.zonas.join(", ")}`;
            selo = <Selo tipo="nao">Não permitida</Selo>;
          }
          return (
            <li key={a.cod} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 py-3.5">
              <div className="min-w-0 flex-1 basis-80">
                <p className="text-sm font-semibold tabular-nums text-muted-foreground">{fmtCnae(a.cod, sufixos)}</p>
                <p className="text-[0.9375rem] leading-snug">{descDe(a)}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{porque}</p>
              </div>
              {selo}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function Selo({ tipo, children }: { tipo: keyof typeof ESTILO_VEREDITO; children: React.ReactNode }) {
  const e = ESTILO_VEREDITO[tipo];
  const Icone = e.icone;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold ring-1", e.caixa)}>
      <Icone aria-hidden className={cn("size-4", e.cor)} />
      {children}
    </span>
  );
}

/** PDF da consulta: o resultado, cada atividade e a fonte dos dados. */
function pdfDaConsulta(
  t: Tabelas,
  end: Endereco,
  r: Avaliacao,
  v: { titulo: string; linhas: string[] },
  sufixos: Record<string, string>,
): ArquivoRelatorio {
  const situacao = (s: Avaliacao["status"][number]) =>
    s.ok === null
      ? "Fora da tabela de zoneamento"
      : s.ok
        ? `Permitida (${s.aqui.join(", ")})`
        : `Não permitida neste CEP (só em ${s.a.zonas.join(", ")})`;
  return {
    titulo: "Consulta de zoneamento · Lavras/MG",
    emPe: true,
    linhasInfo: [
      `CEP ${fmtCep(end.cep)}${end.rua ? ` · ${end.rua}` : ""}`,
      `${plural(end.zonas.length, "Zona", "Zonas")}: ${end.zonas.map((z) => zonaLonga(t, z)).join("; ")}`,
      "",
      `Resultado: ${v.titulo}`,
      ...v.linhas,
      "",
      `Fonte: planilhas Zona × CEP e Zona × CNAE do Redesim + Livre (dados de ${t.versao}). ${momentoDaConsulta()}.`,
    ],
    secoes: [
      {
        cabecalho: ["CNAE", "Atividade", "Situação"],
        linhas: r.status.map((s) => [fmtCnae(s.a.cod, sufixos), descDe(s.a), situacao(s)]),
      },
    ],
    nomeArquivo: `zoneamento-${end.cep}`,
  };
}
