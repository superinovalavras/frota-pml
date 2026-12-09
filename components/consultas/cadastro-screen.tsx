"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Building2, CircleCheck, MapPin, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { cn } from "@/lib/utils";
import { cadastrosDoCep, cepsDosCadastros } from "@/lib/data/consultas";
import {
  fmtCep,
  lerCadastros,
  mascararCep,
  numero,
  plural,
  soDigitos,
  temLetra,
  type Tabelas,
} from "@/lib/consultas/regras";
import {
  BotaoCopiar,
  EstadoTabelas,
  EtiquetaZona,
  Info,
  classeCampo,
  tabelasVazias,
  useTabelas,
} from "@/components/consultas/comum";

const MOSTRAR = 300;

/** Cadastro imobiliário × CEP: pelo cadastro devolve o CEP; pelo CEP, os cadastros. */
export function CadastroScreen() {
  const { tabelas, erro } = useTabelas();
  const meta = tabelas?.cadastros.total
    ? `Cadastros de ${tabelas.cadastros.versao} · ${numero(tabelas.cadastros.total)} imóveis`
    : undefined;
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 p-4 md:p-6">
      <PageHeader titulo="Ache o imóvel pelo cadastro ou pelo CEP" descricao={meta} />
      {tabelasVazias(tabelas) || erro ? (
        <EstadoTabelas tabelas={tabelas} erro={erro} />
      ) : (
        <Busca t={tabelas!} />
      )}
    </div>
  );
}

type PorCadastro = { n: string; cep: string | null }[];

function Busca({ t }: { t: Tabelas }) {
  const [cadTexto, setCadTexto] = useState("");
  const [cepTexto, setCepTexto] = useState("");
  const [final, setFinal] = useState(false);
  const [itens, setItens] = useState<PorCadastro | null>(null);
  const [doCep, setDoCep] = useState<{ cep: string; cads: number[] } | null>(null);
  const [falhou, setFalhou] = useState(false);
  const cadRef = useRef<HTMLInputElement>(null);
  const cepRef = useRef<HTMLInputElement>(null);

  useEffect(() => cadRef.current?.focus(), []);

  const modo = cepTexto ? "cep" : "cad";
  const lidos = lerCadastros(cadTexto);
  const chaveCad = lidos.numeros.join(",");
  const digCep = soDigitos(cepTexto);
  const cepPronto = !temLetra(cepTexto) && digCep.length === 8 ? digCep : null;
  const erroCep = !cepTexto
    ? ""
    : temLetra(cepTexto)
      ? "Digite só o CEP, com ou sem ponto e traço."
      : digCep.length > 8
        ? "Esse número tem mais de 8 dígitos. Confira o CEP."
        : digCep.length < 8 && final
          ? `O CEP tem 8 números. ${8 - digCep.length === 1 ? "Falta 1" : `Faltam ${8 - digCep.length}`}.`
          : "";

  // Busca no banco (com uma pausa curta enquanto a pessoa digita).
  useEffect(() => {
    if (modo !== "cad" || !chaveCad) return;
    let vivo = true;
    const tm = setTimeout(async () => {
      const numeros = chaveCad.split(",");
      try {
        const achados = await cepsDosCadastros(
          numeros.filter((n) => n.length <= 9).map(Number),
        );
        if (vivo) {
          setFalhou(false);
          setItens(numeros.map((n) => ({ n, cep: achados[n] ?? null })));
        }
      } catch {
        if (vivo) setFalhou(true);
      }
    }, 250);
    return () => {
      vivo = false;
      clearTimeout(tm);
    };
  }, [modo, chaveCad]);

  useEffect(() => {
    if (modo !== "cep" || !cepPronto) return;
    let vivo = true;
    cadastrosDoCep(cepPronto)
      .then((cads) => {
        if (vivo) {
          setFalhou(false);
          setDoCep({ cep: cepPronto, cads });
        }
      })
      .catch(() => vivo && setFalhou(true));
    return () => {
      vivo = false;
    };
  }, [modo, cepPronto]);

  const itensAtuais = modo === "cad" && chaveCad && itens ? itens : null;
  const cepAtual = modo === "cep" && cepPronto && doCep?.cep === cepPronto ? doCep : null;

  return (
    <>
      <Card className="grid gap-x-6 gap-y-2 p-5 md:grid-cols-2 md:p-6">
        <div className="space-y-2">
          <label htmlFor="cad" className="text-[0.9375rem] font-semibold">
            Número do cadastro imobiliário
          </label>
          <div className="relative">
            <Building2 aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
            <input
              id="cad"
              ref={cadRef}
              type="text"
              inputMode="numeric"
              placeholder="Ex.: 12345"
              autoComplete="off"
              spellCheck={false}
              aria-describedby="cad-info"
              aria-invalid={!!lidos.erro}
              className={classeCampo}
              value={cadTexto}
              onChange={(e) => {
                setCepTexto("");
                setCadTexto(e.target.value);
              }}
              onPaste={(e) => {
                // Coluna colada do Excel: o campo de uma linha só juntaria os números
                const colado = e.clipboardData.getData("text");
                if (!colado || !/[\r\n\t]/.test(colado.trim())) return;
                e.preventDefault();
                const limpo = colado.trim().split(/[\r\n\t]+/).map((x) => x.trim()).filter(Boolean).join(", ");
                const el = e.currentTarget;
                const ini = el.selectionStart ?? el.value.length;
                const fim = el.selectionEnd ?? ini;
                const antes = el.value.slice(0, ini);
                const depois = el.value.slice(fim);
                setCepTexto("");
                setCadTexto(
                  antes +
                    (antes.trim() && !/[\s,;]$/.test(antes) ? ", " : "") +
                    limpo +
                    (depois.trim() && !/^[\s,;]/.test(depois) ? ", " : "") +
                    depois,
                );
              }}
            />
            {cadTexto && (
              <Limpar rotulo="Apagar o cadastro" onClick={() => { setCadTexto(""); cadRef.current?.focus(); }} />
            )}
          </div>
          <Info id="cad-info" erro={!!lidos.erro || (!!itensAtuais && itensAtuais.every((i) => !i.cep))}>
            {modo === "cad" && <InfoCadastro erro={lidos.erro} itens={itensAtuais} />}
          </Info>
        </div>

        <div className="space-y-2">
          <label htmlFor="cep-cad" className="text-[0.9375rem] font-semibold">
            CEP
          </label>
          <div className="relative">
            <MapPin aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
            <input
              id="cep-cad"
              ref={cepRef}
              type="text"
              inputMode="numeric"
              placeholder="00000-000"
              autoComplete="off"
              spellCheck={false}
              aria-describedby="cep-cad-info"
              aria-invalid={!!erroCep}
              className={classeCampo}
              value={cepTexto}
              onChange={(e) => {
                setCadTexto("");
                setFinal(false);
                setCepTexto(mascararCep(e.target.value));
              }}
              onBlur={() => setFinal(true)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), setFinal(true))}
            />
            {cepTexto && (
              <Limpar rotulo="Apagar o CEP" onClick={() => { setCepTexto(""); cepRef.current?.focus(); }} />
            )}
          </div>
          <Info id="cep-cad-info" erro={!!erroCep || (!!cepAtual && !cepAtual.cads.length)}>
            {erroCep ||
              (cepAtual &&
                (cepAtual.cads.length ? (
                  <>
                    <CircleCheck aria-hidden className="size-4 shrink-0 text-emerald-600" />
                    {plural(cepAtual.cads.length, "1 cadastro", `${numero(cepAtual.cads.length)} cadastros`)}
                  </>
                ) : (
                  `Nenhum cadastro com o CEP ${fmtCep(cepAtual.cep)}.`
                )))}
          </Info>
        </div>
      </Card>
      <p className="-mt-3 px-1 text-sm text-muted-foreground">
        Pelo cadastro, a busca devolve o CEP; dá para colar vários cadastros de uma vez. Pelo CEP,
        devolve todos os cadastros daquele CEP. Os dois mostram a zona e levam direto para a
        consulta de zoneamento.
      </p>

      <section aria-label="Resultado da busca" aria-live="polite">
        {falhou ? (
          <Card className="p-5 text-[0.9375rem]">Não deu para buscar agora. Confira a internet e tente de novo.</Card>
        ) : modo === "cep" ? (
          cepAtual ? (
            <ResultadoCep t={t} cep={cepAtual.cep} cads={cepAtual.cads} />
          ) : (
            <Vazio titulo="Os cadastros aparecem aqui">Termine de digitar o CEP: são 8 números.</Vazio>
          )
        ) : itensAtuais?.length ? (
          <ResultadoCadastros t={t} itens={itensAtuais} />
        ) : (
          <Vazio titulo="O resultado aparece aqui">
            Digite o número do cadastro imobiliário para ver o CEP, ou o CEP para ver os cadastros.
            São {numero(t.cadastros.total)} cadastros, de {t.cadastros.versao}.
          </Vazio>
        )}
      </section>
    </>
  );
}

function InfoCadastro({ erro, itens }: { erro: string; itens: PorCadastro | null }) {
  if (erro) return <>{erro}</>;
  if (!itens?.length) return null;
  const achados = itens.filter((i) => i.cep);
  const faltam = itens.length - achados.length;
  if (itens.length === 1) {
    return achados.length ? (
      <>
        <CircleCheck aria-hidden className="size-4 shrink-0 text-emerald-600" />
        CEP {fmtCep(achados[0].cep!)}
      </>
    ) : (
      <>O cadastro {itens[0].n} não está na lista.</>
    );
  }
  return (
    <>
      {achados.length > 0 && <CircleCheck aria-hidden className="size-4 shrink-0 text-emerald-600" />}
      {achados.length > 0 && plural(achados.length, "1 encontrado", `${numero(achados.length)} encontrados`)}
      {faltam > 0 && ` ${achados.length ? "· " : ""}${plural(faltam, "1 fora da lista", `${numero(faltam)} fora da lista`)}`}
    </>
  );
}

function Limpar({ rotulo, onClick }: { rotulo: string; onClick: () => void }) {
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

function Vazio({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed px-6 py-10 text-center">
      <p className="text-lg font-semibold">{titulo}</p>
      <p className="mx-auto mt-1 max-w-[60ch] text-[0.9375rem] text-muted-foreground">{children}</p>
    </div>
  );
}

/** Rua e zonas do CEP (ou o aviso de que está fora da tabela). */
function OndeDoCep({ t, cep }: { t: Tabelas; cep: string }) {
  const e = t.ceps.get(cep);
  if (!e) return <span className="text-sm text-muted-foreground">CEP fora da tabela de zoneamento</span>;
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
      {e.rua && <span>{e.rua}</span>}
      {e.zonas.map((z) => (
        <EtiquetaZona key={z} zona={z} nome={t.zonas[z] ?? ""} />
      ))}
    </span>
  );
}

function VerZoneamento({ cep }: { cep: string }) {
  return (
    <Link
      href={`/consultas?cep=${cep}`}
      className={buttonVariants({ variant: "outline", size: "sm" })}
    >
      <MapPin aria-hidden />
      Ver zoneamento
    </Link>
  );
}

function ResultadoCadastros({ t, itens }: { t: Tabelas; itens: PorCadastro }) {
  const mostrar = itens.slice(0, MOSTRAR);
  const achados = itens.filter((i) => i.cep).length;
  return (
    <Card className="gap-0 p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5">
        <h2 className="font-bold">{plural(itens.length, "1 cadastro", `${numero(itens.length)} cadastros`)}</h2>
        {itens.length > 1 && achados > 0 && (
          <BotaoCopiar
            variant="outline"
            size="sm"
            rotulo="Copiar lista"
            copiado="Copiado"
            texto={() => itens.map((i) => `${i.n}\t${i.cep ? fmtCep(i.cep) : "não encontrado"}`).join("\n")}
          />
        )}
      </div>
      <ul className="divide-y">
        {mostrar.map((it) => (
          <li key={it.n} className="grid items-center gap-x-5 gap-y-2 px-5 py-3.5 sm:grid-cols-[8rem_minmax(0,1fr)_auto]">
            <p className="text-sm text-muted-foreground">
              Cadastro <b className="block text-lg font-bold text-foreground tabular-nums">{it.n}</b>
            </p>
            {it.cep ? (
              <>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-lg font-semibold tabular-nums">{fmtCep(it.cep)}</p>
                  <OndeDoCep t={t} cep={it.cep} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <BotaoCopiar size="sm" rotulo="Copiar CEP" copiado="Copiado" texto={fmtCep(it.cep)} />
                  <VerZoneamento cep={it.cep} />
                </div>
              </>
            ) : (
              <div className="min-w-0 sm:col-span-2">
                <p className="font-semibold text-destructive">Não está na lista de cadastros</p>
                <p className="text-sm text-muted-foreground">
                  Confira o número. A lista vai do 1 ao {numero(t.cadastros.maior)}, com alguns números vagos.
                </p>
              </div>
            )}
          </li>
        ))}
      </ul>
      {itens.length > MOSTRAR && (
        <p className="border-t px-5 py-3.5 text-sm text-muted-foreground">
          E mais {numero(itens.length - MOSTRAR)}. Use “Copiar lista” para levar todos.
        </p>
      )}
    </Card>
  );
}

function ResultadoCep({ t, cep, cads }: { t: Tabelas; cep: string; cads: number[] }) {
  const temZona = t.ceps.has(cep);
  return (
    <Card className="gap-0 p-0">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b px-5 py-4">
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm text-muted-foreground">CEP</p>
          <p className="text-2xl font-bold tabular-nums">{fmtCep(cep)}</p>
          <OndeDoCep t={t} cep={cep} />
        </div>
        <div className="flex flex-wrap gap-2">
          {cads.length > 0 && (
            <BotaoCopiar size="sm" rotulo="Copiar cadastros" copiado="Copiado" texto={cads.join("\n")} />
          )}
          <VerZoneamento cep={cep} />
        </div>
      </div>
      {cads.length ? (
        <div className="space-y-3 px-5 py-4">
          <p className="text-[0.9375rem]">
            {plural(cads.length, "1 cadastro imobiliário", `${numero(cads.length)} cadastros imobiliários`)} com este CEP
            {temZona ? ":" : ". O CEP não está na tabela de zoneamento:"}
          </p>
          <ul className={cn("grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1.5 text-[0.9375rem] tabular-nums")}>
            {cads.map((n) => (
              <li key={n} className="rounded-md bg-muted px-2 py-1 text-center">{n}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="px-5 py-4 text-[0.9375rem] text-muted-foreground">
          Nenhum cadastro imobiliário tem este CEP na lista de {t.cadastros.versao}. Confira os números
          {cep.startsWith("3720") ? "." : ": os CEPs de Lavras vão de 37200-000 a 37209-999."}
        </p>
      )}
    </Card>
  );
}
