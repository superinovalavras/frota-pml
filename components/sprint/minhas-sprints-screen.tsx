"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ChevronRight, Plus, ShieldCheck, Users } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { minhasSprints, possoCriarSprint, type CartaoSprint } from "@/lib/data/sprint";
import { andamentoSemana, intervaloTexto } from "@/lib/sprint/dominio";

/** Minhas sprints (/sprint): um cartão por sprint; com uma só, vai direto. */
export function MinhasSprintsScreen() {
  const router = useRouter();
  const [cartoes, setCartoes] = useState<CartaoSprint[] | null>(null);
  const [criar, setCriar] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let vivo = true;
    Promise.all([minhasSprints(), possoCriarSprint().catch(() => false)])
      .then(([c, p]) => {
        if (!vivo) return;
        const ativas = c.filter((s) => !s.arquivada_em);
        // Quem participa de uma sprint só (e não cria nem acompanha) vai direto.
        if (!p && c.length === 1 && ativas.length === 1 && ativas[0].participo) {
          router.replace(`/sprint/${ativas[0].id}`);
          return;
        }
        setCartoes(c);
        setCriar(p);
      })
      .catch((e: Error) => vivo && setErro(e.message));
    return () => {
      vivo = false;
    };
  }, [router]);

  const ativas = cartoes?.filter((s) => !s.arquivada_em) ?? [];
  const gere = ativas.filter((s) => s.participo && s.sou_gestor);
  const participa = ativas.filter((s) => s.participo && !s.sou_gestor);
  const acompanha = ativas.filter((s) => !s.participo);
  const arquivadas = cartoes?.filter((s) => s.arquivada_em) ?? [];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-8 p-4 md:p-6">
      <PageHeader
        titulo="Sprint"
        descricao="Os quadros de trabalho de que você participa. Clique em um para ver as tarefas."
        acao={
          criar && (
            <Button size="lg" asChild>
              <Link href="/sprint/nova">
                <Plus aria-hidden />
                Criar sprint
              </Link>
            </Button>
          )
        }
      />

      {erro ? (
        <Card className="p-5 text-[0.9375rem]">
          Não deu para carregar as sprints agora. Confira a internet e recarregue a página.
        </Card>
      ) : !cartoes ? (
        <p className="text-[0.9375rem] text-muted-foreground">Carregando as sprints…</p>
      ) : !cartoes.length ? (
        <Card className="space-y-3 p-6 md:p-8">
          <p className="text-lg font-semibold">Você ainda não está em nenhuma sprint.</p>
          <p className="max-w-prose text-[0.9375rem] text-muted-foreground">
            {criar
              ? "Crie a primeira: dê um nome, escolha quem participa e a semana. Leva um minuto."
              : "Quando um gestor puser você numa sprint, ela aparece aqui."}
          </p>
          {criar && (
            <Button size="lg" asChild className="mt-2">
              <Link href="/sprint/nova">
                <Plus aria-hidden />
                Criar sprint
              </Link>
            </Button>
          )}
        </Card>
      ) : (
        <>
          <Grupo titulo="Que você gere" cartoes={gere} />
          <Grupo titulo={gere.length ? "Que você participa" : ""} cartoes={participa} />
          <Grupo
            titulo="Da sua secretaria"
            descricao="Sprints das unidades abaixo da sua. Você acompanha, só vendo."
            cartoes={acompanha}
          />
          {arquivadas.length > 0 && (
            <details className="group">
              <summary className="cursor-pointer text-[0.9375rem] font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:underline">
                Arquivadas ({arquivadas.length})
              </summary>
              <div className="mt-4">
                <Grupo titulo="" cartoes={arquivadas} />
              </div>
            </details>
          )}
        </>
      )}
    </div>
  );
}

function Grupo({ titulo, descricao, cartoes }: { titulo: string; descricao?: string; cartoes: CartaoSprint[] }) {
  if (!cartoes.length) return null;
  return (
    <section className="space-y-3">
      {titulo && (
        <div>
          <h2 className="text-lg font-bold tracking-tight">{titulo}</h2>
          {descricao && <p className="text-sm text-muted-foreground">{descricao}</p>}
        </div>
      )}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cartoes.map((c) => (
          <li key={c.id}>
            <CartaoDaSprint c={c} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function CartaoDaSprint({ c }: { c: CartaoSprint }) {
  const pct = c.compromisso ? Math.round((c.entregues_semana / c.compromisso) * 100) : null;
  return (
    <Link
      href={`/sprint/${c.id}`}
      className={cn(
        "group flex h-full flex-col gap-4 rounded-2xl border bg-card p-5 transition-[box-shadow,border-color] outline-none",
        "hover:border-primary/40 hover:shadow-[0_6px_20px_-8px_rgb(32_57_239/0.35)] focus-visible:ring-3 focus-visible:ring-ring/50",
        c.arquivada_em && "opacity-75",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-lg leading-snug font-bold text-balance">{c.nome}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {c.unidade ? `${c.unidade} · ` : ""}
            <Users aria-hidden className="mb-0.5 inline size-3.5" /> {c.participantes}{" "}
            {c.participantes === 1 ? "pessoa" : "pessoas"}
          </p>
        </div>
        <ChevronRight
          aria-hidden
          className="mt-1 size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
        />
      </div>

      {c.sou_gestor && c.participo && (
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
          <ShieldCheck aria-hidden className="size-3.5" />
          Você é gestor
        </span>
      )}

      <div className="mt-auto space-y-2">
        {c.semana_inicio && c.semana_fim ? (
          <>
            <p className="text-sm">
              <span className="font-semibold">Semana de {intervaloTexto(c.semana_inicio, c.semana_fim)}</span>
              <span className="text-muted-foreground"> · {andamentoSemana({ inicio: c.semana_inicio, fim: c.semana_fim })}</span>
            </p>
            <div className="flex items-center gap-3">
              <div
                className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
                role="img"
                aria-label={pct === null ? "Nada combinado para a semana" : `${pct}% do combinado entregue`}
              >
                <div className="h-full rounded-full bg-primary" style={{ width: `${pct ?? 0}%` }} />
              </div>
              <span className="w-28 text-right text-sm font-semibold tabular-nums">
                {pct === null ? "—" : `${pct}% entregue`}
              </span>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Nenhuma semana aberta.</p>
        )}
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span>
            <span className="font-semibold text-foreground tabular-nums">{c.abertas}</span> {c.abertas === 1 ? "aberta" : "abertas"}
          </span>
          {c.atrasadas > 0 ? (
            <span className="inline-flex items-center gap-1 font-semibold text-destructive">
              <AlertTriangle aria-hidden className="size-3.5" />
              {c.atrasadas} atrasada{c.atrasadas === 1 ? "" : "s"}
            </span>
          ) : (
            <span>nenhuma atrasada</span>
          )}
        </p>
      </div>
    </Link>
  );
}
