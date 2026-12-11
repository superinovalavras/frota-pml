"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Loader2, Search, UserPlus, Users, X } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { usePerfil } from "@/lib/perfil-context";
import { buscarPessoas, criarSprint, possoCriarSprint, type PessoaBusca } from "@/lib/data/sprint";
import {
  MODELO_COMPLETO,
  MODELO_SIMPLES,
  difDias,
  hoje,
  intervaloTexto,
  nomeDia,
  segundaDe,
  somaDias,
  type Coluna,
} from "@/lib/sprint/dominio";
import { AvatarPessoa, PontoCor, Rotulo, classeCampoSprint } from "./comum";

type Modelo = "simples" | "completo";
const MODELOS: { id: Modelo; nome: string; descricao: string; colunas: Coluna[] }[] = [
  { id: "simples", nome: "Simples", descricao: "Três colunas. Bom para começar.", colunas: MODELO_SIMPLES },
  {
    id: "completo",
    nome: "Completo",
    descricao: "O quadro da Superintendência de Inovação, com Backlog e Revisão.",
    colunas: MODELO_COMPLETO,
  },
];

/** Criar sprint em 3 passos: nome e colunas, quem participa, a primeira semana. */
export function CriarSprintScreen() {
  const router = useRouter();
  const { usuario } = usePerfil();
  const [pode, setPode] = useState<boolean | null>(null);
  const [passo, setPasso] = useState(1);
  const [nome, setNome] = useState("");
  const [modelo, setModelo] = useState<Modelo>("simples");
  const [escolhidas, setEscolhidas] = useState<PessoaBusca[]>([]);
  const segunda = segundaDe(hoje());
  const [inicio, setInicio] = useState(segunda);
  const [fim, setFim] = useState(somaDias(segunda, 7));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const nomeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    possoCriarSprint().then(setPode, () => setPode(false));
  }, []);

  const nomeOk = nome.trim().length > 0 && nome.trim().length <= 120;
  const dias = difDias(inicio, fim);
  const datasOk = !!inicio && !!fim && dias >= 0 && dias <= 62;

  async function criar() {
    setErro("");
    setSalvando(true);
    try {
      const id = await criarSprint({
        nome: nome.trim(),
        colunas: MODELOS.find((m) => m.id === modelo)!.colunas,
        tipos: [],
        participantes: escolhidas.map((p) => p.id),
        inicio,
        fim,
      });
      router.replace(`/sprint/${id}`);
    } catch (e) {
      setErro((e as Error).message);
      setSalvando(false);
    }
  }

  if (pode === false) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-6 p-4 md:p-6">
        <PageHeader titulo="Criar sprint" />
        <Card className="p-5 text-[0.9375rem]">
          Criar sprint é para quem é responsável por uma unidade ou recebeu a permissão “Criar
          sprints”, com a Sprint ligada na secretaria. Peça ao responsável pela sua unidade.
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-4 md:p-6">
      <div>
        <Link
          href="/sprint"
          className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="size-4" />
          Minhas sprints
        </Link>
        <PageHeader titulo="Criar sprint" descricao={`Passo ${passo} de 3`} className="mt-1" />
      </div>

      <ol className="grid grid-cols-3 gap-2" aria-label="Passos">
        {["Nome e colunas", "Quem participa", "A primeira semana"].map((t, i) => (
          <li key={t} className="space-y-1.5" aria-current={passo === i + 1 ? "step" : undefined}>
            <div className={cn("h-1.5 rounded-full", passo > i ? "bg-primary" : "bg-muted")} />
            <p className={cn("text-xs font-semibold sm:text-sm", passo === i + 1 ? "text-foreground" : "text-muted-foreground")}>
              {t}
            </p>
          </li>
        ))}
      </ol>

      <Card className="space-y-6 p-5 md:p-7">
        {passo === 1 && (
          <>
            <div className="space-y-2">
              <Rotulo htmlFor="nome-sprint">Como vai se chamar?</Rotulo>
              <input
                id="nome-sprint"
                ref={nomeRef}
                autoFocus
                value={nome}
                maxLength={120}
                onChange={(e) => setNome(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && nomeOk && setPasso(2)}
                placeholder="Ex.: Prêmio 2026, Equipe da Fiscalização"
                className={cn(classeCampoSprint, "h-12 text-lg")}
              />
            </div>
            <fieldset className="space-y-2">
              <legend id="sprint-modelo" className="mb-2 text-[0.9375rem] font-semibold">Que colunas o quadro vai ter?</legend>
              <div role="radiogroup" aria-labelledby="sprint-modelo" className="grid gap-3 sm:grid-cols-2">
                {MODELOS.map((m) => {
                  const ativo = modelo === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={ativo}
                      onClick={() => setModelo(m.id)}
                      className={cn(
                        "flex flex-col gap-3 rounded-2xl border-2 p-4 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                        ativo ? "border-primary bg-primary/5" : "border-border hover:border-primary/40",
                      )}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-lg font-bold">{m.nome}</span>
                        <span
                          className={cn(
                            "grid size-6 place-items-center rounded-full border-2",
                            ativo ? "border-primary bg-primary text-primary-foreground" : "border-border",
                          )}
                        >
                          {ativo && <Check aria-hidden className="size-3.5" />}
                        </span>
                      </span>
                      <span className="text-sm text-muted-foreground">{m.descricao}</span>
                      <span className="flex flex-wrap gap-1.5">
                        {m.colunas.map((c) => (
                          <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                            <PontoCor cor={c.cor} className="size-2" />
                            {c.nome}
                          </span>
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-sm text-muted-foreground">Dá para mudar as colunas depois, em Configurar.</p>
            </fieldset>
          </>
        )}

        {passo === 2 && (
          <EscolherPessoas eu={usuario.id} escolhidas={escolhidas} setEscolhidas={setEscolhidas} />
        )}

        {passo === 3 && (
          <div className="space-y-5">
            <p className="text-[0.9375rem] text-muted-foreground">
              A semana é o período de trabalho combinado. Já vem de segunda a segunda; mude se precisar.
              As próximas semanas você abre no próprio quadro.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Rotulo htmlFor="inicio">Começa em</Rotulo>
                <input id="inicio" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} className={classeCampoSprint} />
              </div>
              <div className="space-y-2">
                <Rotulo htmlFor="fim">Termina em</Rotulo>
                <input id="fim" type="date" value={fim} min={inicio} onChange={(e) => setFim(e.target.value)} className={classeCampoSprint} />
              </div>
            </div>
            {datasOk ? (
              <p className="rounded-xl bg-primary/5 p-4 text-[0.9375rem]">
                A sprint <b>{nome.trim()}</b> começa com a semana de{" "}
                <b>{intervaloTexto(inicio, fim)}</b> ({nomeDia(inicio)} a {nomeDia(fim)}, {dias + 1} dias), com{" "}
                <b>
                  {escolhidas.length + 1} {escolhidas.length ? "pessoas" : "pessoa (você)"}
                </b>
                . Você fica como gestor.
              </p>
            ) : (
              <p className="text-[0.9375rem] text-destructive">
                {dias < 0 ? "O fim precisa ser depois do começo." : "A semana pode ter no máximo 63 dias."}
              </p>
            )}
            {erro && <p className="text-[0.9375rem] text-destructive">Não deu para criar: {erro}</p>}
          </div>
        )}
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {passo > 1 ? (
          <Button variant="outline" size="lg" onClick={() => setPasso(passo - 1)} disabled={salvando}>
            <ArrowLeft aria-hidden />
            Voltar
          </Button>
        ) : (
          <span />
        )}
        {passo < 3 ? (
          <Button
            size="lg"
            onClick={() => (nomeOk ? setPasso(passo + 1) : nomeRef.current?.focus())}
            disabled={passo === 1 && !nomeOk}
          >
            {passo === 2 && !escolhidas.length ? "Continuar só comigo" : "Continuar"}
            <ArrowRight aria-hidden />
          </Button>
        ) : (
          <Button size="lg" onClick={criar} disabled={!datasOk || salvando || !nomeOk}>
            {salvando ? <Loader2 aria-hidden className="animate-spin" /> : <Check aria-hidden />}
            Criar sprint
          </Button>
        )}
      </div>
    </div>
  );
}

/** Busca por nome ou MASP e o atalho "Pôr toda a minha equipe". */
export function EscolherPessoas({
  eu,
  escolhidas,
  setEscolhidas,
  jaEstao = [],
  rotuloBusca = "Quem participa?",
}: {
  eu: string;
  escolhidas: PessoaBusca[];
  setEscolhidas: (f: (v: PessoaBusca[]) => PessoaBusca[]) => void;
  /** Ids que já estão na sprint (não aparecem para adicionar). */
  jaEstao?: string[];
  rotuloBusca?: string;
}) {
  const [termo, setTermo] = useState("");
  const [resultado, setResultado] = useState<{ termo: string; lista: PessoaBusca[] } | null>(null);
  const [equipeMsg, setEquipeMsg] = useState("");
  const t = termo.trim();
  const achadas = t.length >= 2 && resultado?.termo === t ? resultado.lista : null;
  const buscando = t.length >= 2 && resultado?.termo !== t;

  useEffect(() => {
    if (t.length < 2) return;
    let vivo = true;
    const h = setTimeout(() => {
      buscarPessoas(t)
        .catch(() => [] as PessoaBusca[])
        .then((lista) => vivo && setResultado({ termo: t, lista }));
    }, 250);
    return () => {
      vivo = false;
      clearTimeout(h);
    };
  }, [t]);

  const fora = new Set([eu, ...jaEstao, ...escolhidas.map((p) => p.id)]);
  const por = (p: PessoaBusca) => setEscolhidas((v) => (v.some((x) => x.id === p.id) ? v : [...v, p]));

  async function porEquipe() {
    setEquipeMsg("");
    try {
      const daUnidade = await buscarPessoas("", true);
      const todos = daUnidade.filter((p) => !fora.has(p.id));
      setEscolhidas((v) => [...v, ...todos.filter((p) => !v.some((x) => x.id === p.id))]);
      setEquipeMsg(
        todos.length
          ? `${todos.length} ${todos.length === 1 ? "pessoa entrou" : "pessoas entraram"}.`
          : daUnidade.some((p) => p.id !== eu)
            ? "Todos da sua unidade já estão na lista."
            : "Não há mais ninguém cadastrado na sua unidade. Busque as pessoas pelo nome, acima.",
      );
    } catch (e) {
      setEquipeMsg(`Não deu: ${(e as Error).message}`);
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Rotulo htmlFor="busca-pessoa" dica="nome ou MASP, de qualquer secretaria">
          {rotuloBusca}
        </Rotulo>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
          <input
            id="busca-pessoa"
            type="search"
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            placeholder="Digite pelo menos 2 letras"
            autoComplete="off"
            className={cn(classeCampoSprint, "h-12 pl-11 text-lg")}
          />
          {buscando && <Loader2 aria-hidden className="absolute top-1/2 right-3.5 size-5 -translate-y-1/2 animate-spin text-muted-foreground" />}
        </div>
      </div>

      {achadas && (
        <ul className="divide-y rounded-xl border" aria-label="Resultado da busca">
          {achadas.length === 0 && (
            <li className="p-4 text-[0.9375rem] text-muted-foreground">Ninguém com esse nome ou MASP.</li>
          )}
          {achadas.map((p) => {
            const ja = fora.has(p.id);
            return (
              <li
                key={p.id}
                // A linha toda põe a pessoa (o botão continua para o teclado).
                onClick={() => !ja && por(p)}
                className={cn("flex items-center gap-3 p-3", !ja && "cursor-pointer hover:bg-accent")}
              >
                <AvatarPessoa pessoa={p} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{p.nome}</p>
                  <p className="truncate text-sm text-muted-foreground">{[p.cargo, p.unidade].filter(Boolean).join(" · ")}</p>
                </div>
                <Button variant={ja ? "ghost" : "outline"} size="sm" disabled={ja} onClick={() => por(p)}>
                  {ja ? <Check aria-hidden /> : <UserPlus aria-hidden />}
                  {ja ? (p.id === eu ? "Você" : "Na lista") : "Adicionar"}
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" onClick={porEquipe}>
          <Users aria-hidden />
          Pôr toda a minha equipe
        </Button>
        <span className="text-sm text-muted-foreground" aria-live="polite">
          {equipeMsg}
        </span>
      </div>

      <div className="space-y-2">
        <p className="text-[0.9375rem] font-semibold">
          {escolhidas.length
            ? `${escolhidas.length} ${escolhidas.length === 1 ? "pessoa escolhida" : "pessoas escolhidas"}`
            : "Ninguém escolhido ainda"}
        </p>
        {escolhidas.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {escolhidas.map((p) => (
              <li key={p.id} className="inline-flex items-center gap-2 rounded-full border bg-background py-1 pr-1 pl-1">
                <AvatarPessoa pessoa={p} tamanho="sm" />
                <span className="text-sm font-medium">{p.nome}</span>
                <button
                  type="button"
                  onClick={() => setEscolhidas((v) => v.filter((x) => x.id !== p.id))}
                  aria-label={`Tirar ${p.nome}`}
                  className="grid size-7 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
                >
                  <X aria-hidden className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
