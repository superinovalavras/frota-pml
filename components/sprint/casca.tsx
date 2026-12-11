"use client";

import { supabaseBrowser } from "@/lib/supabase/client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, CalendarPlus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { usePerfil } from "@/lib/perfil-context";
import { useAcesso } from "@/lib/store/acesso-context";
import { carregarSprint, type DadosSprint } from "@/lib/data/sprint";
import { andamentoSemana, intervaloTexto, type PessoaSprint, type Semana, type Tarefa } from "@/lib/sprint/dominio";
import { AvisoFlutuante } from "./comum";
import { PainelTarefa, type AlvoPainel } from "./painel-tarefa";
import { AbrirSemanaDialog } from "./abrir-semana";

export type PapelNaSprint = {
  participo: boolean;
  gestor: boolean;
  abreSemana: boolean;
  /** Vê sem participar (acompanha de cima) — não edita. */
  soLeitura: boolean;
  /** Pode ver Acompanhar e Relatório. */
  acompanha: boolean;
};

type Ctx = DadosSprint & {
  eu: string;
  papel: PapelNaSprint;
  semana: Semana | null;
  participantes: PessoaSprint[];
  pessoa: (id: string) => PessoaSprint | undefined;
  recarregar: () => Promise<void>;
  /** Troca (ou põe) a tarefa na lista local, sem esperar o banco. */
  trocarTarefa: (t: Tarefa) => void;
  tirarTarefa: (id: string) => void;
  avisar: (texto: string, erro?: boolean) => void;
  abrir: (alvo: AlvoPainel) => void;
  abrirSemana: () => void;
};

const SprintCtx = createContext<Ctx | null>(null);

export function useSprint(): Ctx {
  const c = useContext(SprintCtx);
  if (!c) throw new Error("useSprint precisa estar dentro de <SprintCasca>");
  return c;
}

const ABAS = [
  { seg: "", rotulo: "Quadro", vale: () => true },
  { seg: "/lista", rotulo: "Lista", vale: () => true },
  { seg: "/acompanhar", rotulo: "Acompanhar", vale: (p: PapelNaSprint) => p.acompanha },
  { seg: "/relatorio", rotulo: "Relatório", vale: (p: PapelNaSprint) => p.acompanha },
  { seg: "/configurar", rotulo: "Configurar", vale: (p: PapelNaSprint) => p.gestor },
];

/**
 * Casca de uma sprint: carrega tudo e recarrega quando alguém muda algo nela
 * (tempo real do Supabase), ao voltar para a aba e, por garantia, a cada
 * 2 minutos. Mostra o cabeçalho com as abas e guarda o painel da tarefa.
 */
export function SprintCasca({ id, children }: { id: string; children: React.ReactNode }) {
  const { usuario } = usePerfil();
  const { ehMaster } = useAcesso();
  const pathname = usePathname();
  const [dados, setDados] = useState<DadosSprint | null | undefined>(undefined);
  const [erro, setErro] = useState("");
  const [alvo, setAlvo] = useState<AlvoPainel | null>(null);
  const [semanaAberta, setSemanaAberta] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; erro?: boolean; n: number } | null>(null);

  const recarregar = useCallback(async () => {
    try {
      const d = await carregarSprint(id);
      setDados(d);
      setErro("");
    } catch (e) {
      setErro((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    let vivo = true;
    carregarSprint(id)
      .then((d) => vivo && setDados(d))
      .catch((e: Error) => vivo && setErro(e.message));
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void recarregar();
    }, 120_000);
    const aoVoltar = () => document.visibilityState === "visible" && void recarregar();
    document.addEventListener("visibilitychange", aoVoltar);

    // Tempo real: várias mudanças seguidas (arrastar, abrir semana) viram uma recarga só.
    let espera: ReturnType<typeof setTimeout> | undefined;
    const mudouAlgo = () => {
      clearTimeout(espera);
      espera = setTimeout(() => vivo && void recarregar(), 400);
    };
    const canal = supabaseBrowser()
      .channel(`sprint:${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "sprint_tarefas", filter: `sprint_id=eq.${id}` }, mudouAlgo)
      .on("postgres_changes", { event: "*", schema: "public", table: "sprint_semanas", filter: `sprint_id=eq.${id}` }, mudouAlgo)
      .on("postgres_changes", { event: "*", schema: "public", table: "sprint_participantes", filter: `sprint_id=eq.${id}` }, mudouAlgo)
      .on("postgres_changes", { event: "*", schema: "public", table: "sprints", filter: `id=eq.${id}` }, mudouAlgo)
      .subscribe();

    return () => {
      vivo = false;
      clearInterval(t);
      clearTimeout(espera);
      document.removeEventListener("visibilitychange", aoVoltar);
      void supabaseBrowser().removeChannel(canal);
    };
  }, [id, recarregar]);

  const avisar = useCallback((texto: string, erro?: boolean) => {
    setAviso({ texto, erro, n: Date.now() });
  }, []);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), aviso.erro ? 6000 : 3000);
    return () => clearTimeout(t);
  }, [aviso]);

  const ctx = useMemo<Ctx | null>(() => {
    if (!dados) return null;
    const eu = usuario.id;
    const minha = dados.pessoas.find((p) => p.id === eu && p.participa);
    const gestor = ehMaster || !!minha?.gestor;
    const papel: PapelNaSprint = {
      participo: !!minha,
      gestor,
      abreSemana: gestor || !!minha?.abre_semana,
      soLeitura: !minha && !ehMaster,
      acompanha: gestor || !minha,
    };
    const mapa = new Map(dados.pessoas.map((p) => [p.id, p]));
    return {
      ...dados,
      eu,
      papel,
      semana: dados.semanas.at(-1) ?? null,
      participantes: dados.pessoas.filter((p) => p.participa),
      pessoa: (pid) => mapa.get(pid),
      recarregar,
      trocarTarefa: (t) =>
        setDados((d) =>
          d ? { ...d, tarefas: d.tarefas.some((x) => x.id === t.id) ? d.tarefas.map((x) => (x.id === t.id ? t : x)) : [...d.tarefas, t] } : d,
        ),
      tirarTarefa: (tid) => setDados((d) => (d ? { ...d, tarefas: d.tarefas.filter((x) => x.id !== tid) } : d)),
      avisar,
      abrir: setAlvo,
      abrirSemana: () => setSemanaAberta(true),
    };
  }, [dados, usuario.id, ehMaster, recarregar, avisar]);

  if (dados === undefined) {
    return (
      <div className="p-4 md:p-6">
        {erro ? (
          <Card className="p-5 text-[0.9375rem]">
            Não deu para carregar a sprint agora. Confira a internet e recarregue a página.
          </Card>
        ) : (
          <p className="text-[0.9375rem] text-muted-foreground">Carregando a sprint…</p>
        )}
      </div>
    );
  }
  if (!ctx) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
        <Card className="space-y-2 p-6">
          <p className="text-lg font-semibold">Essa sprint não está disponível para você.</p>
          <p className="text-[0.9375rem] text-muted-foreground">
            Ela pode ter sido apagada, ou você não participa dela.
          </p>
        </Card>
        <Button variant="outline" asChild>
          <Link href="/sprint">
            <ArrowLeft aria-hidden />
            Minhas sprints
          </Link>
        </Button>
      </div>
    );
  }

  const base = `/sprint/${id}`;
  const { sprint, semana, papel } = ctx;
  const abas = ABAS.filter((a) => a.vale(papel));

  return (
    <SprintCtx.Provider value={ctx}>
      <div className="flex min-h-full flex-col">
        <header className="space-y-3 border-b bg-background px-4 pt-4 md:px-6 md:pt-5">
          <Link
            href="/sprint"
            className="inline-flex min-h-8 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft aria-hidden className="size-4" />
            Minhas sprints
          </Link>
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
            <div className="min-w-0">
              <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-tight text-balance">
                {sprint.nome}
                {sprint.arquivada_em && (
                  <span className="ml-2 align-middle text-sm font-semibold text-muted-foreground">(arquivada)</span>
                )}
              </h1>
              <p className="mt-1 text-[0.9375rem] text-muted-foreground">
                {semana ? (
                  <>
                    Período de <span className="font-semibold text-foreground">{intervaloTexto(semana.inicio, semana.fim)}</span>
                    {" · "}
                    {andamentoSemana(semana)}
                  </>
                ) : (
                  "Nenhum período aberto ainda."
                )}
                {papel.soLeitura && " · você acompanha, só vendo"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {papel.abreSemana && !sprint.arquivada_em && (
                <Button variant="outline" onClick={() => setSemanaAberta(true)}>
                  <CalendarPlus aria-hidden />
                  Abrir período
                </Button>
              )}
              {!papel.soLeitura && !sprint.arquivada_em && (
                <Button onClick={() => setAlvo({ nova: {} })}>
                  <Plus aria-hidden />
                  Nova tarefa
                </Button>
              )}
            </div>
          </div>
          <nav aria-label="Telas da sprint" className="-mb-px flex gap-1 overflow-x-auto">
            {abas.map((a) => {
              const href = base + a.seg;
              const ativo = pathname === href;
              return (
                <Link
                  key={a.seg}
                  href={href}
                  aria-current={ativo ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center border-b-2 px-3.5 text-[0.9375rem] font-semibold whitespace-nowrap transition-colors outline-none focus-visible:bg-muted",
                    ativo ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {a.rotulo}
                </Link>
              );
            })}
          </nav>
        </header>
        <div className="flex-1">{children}</div>
      </div>
      <PainelTarefa alvo={alvo} fechar={() => setAlvo(null)} />
      {semanaAberta && <AbrirSemanaDialog fechar={() => setSemanaAberta(false)} />}
      <AvisoFlutuante texto={aviso?.texto ?? ""} erro={aviso?.erro} />
    </SprintCtx.Provider>
  );
}
