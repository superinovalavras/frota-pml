"use client";

import { Clock, Coffee, LogIn, LogOut, Monitor, Play, Smartphone, Undo2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { cn } from "@/lib/utils";
import {
  formatarDuracao,
  formatarHoraBatida,
  ROTULO_BATIDA,
  type TipoBatida,
} from "@/lib/data/ponto";
import { bater, desfazer } from "@/lib/store/ponto";
import { useMeuPonto } from "@/components/ponto/use-meu-ponto";

const ICONE: Record<TipoBatida, typeof LogIn> = {
  entrada: LogIn,
  intervalo_inicio: Coffee,
  intervalo_fim: Play,
  saida: LogOut,
};

function dataPorExtenso(dia: string): string {
  return new Date(`${dia}T12:00:00Z`).toLocaleDateString("pt-BR", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

/** Meu ponto (P1): o dia de hoje — estado, tempos, ações e batidas. */
export function MeuPontoScreen() {
  const p = useMeuPonto();

  if (!p.carregado) {
    return <div className="p-4 md:p-6 text-sm text-muted-foreground">Carregando o ponto…</div>;
  }
  if (!p.ligado) {
    return (
      <div className="p-4 md:p-6 space-y-6 max-w-3xl">
        <PageHeader titulo="Meu ponto" />
        <Card className="p-4 text-sm text-muted-foreground">
          O ponto ainda não está ligado para a sua secretaria.
        </Card>
      </div>
    );
  }

  const { estado, totais } = p;
  const titulo =
    estado === "aberto"
      ? "Ponto aberto"
      : estado === "intervalo"
        ? "Em intervalo"
        : p.batidas.some((b) => !b.desfeitaEm)
          ? "Ponto fechado"
          : "Você ainda não abriu o ponto hoje";

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-3xl">
      <PageHeader
        titulo="Meu ponto"
        descricao={p.dia ? `Hoje, ${dataPorExtenso(p.dia)}` : undefined}
      />

      <Card className="p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="flex items-center gap-2 text-lg font-semibold">
              <span
                aria-hidden
                className={cn(
                  "size-2.5 rounded-full",
                  estado === "aberto" && "bg-emerald-600",
                  estado === "intervalo" && "bg-amber-500",
                  estado === "fechado" && "bg-muted-foreground/50",
                )}
              />
              {titulo}
            </p>
            {estado === "intervalo" && (
              <p className="text-sm text-muted-foreground">
                Há {formatarDuracao(totais.desdeUltima)}
              </p>
            )}
          </div>
          <dl className="flex gap-6 text-right">
            <div>
              <dt className="text-xs text-muted-foreground">Trabalhado hoje</dt>
              <dd className="text-2xl font-bold tabular-nums">
                {formatarDuracao(totais.trabalhado)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Intervalo</dt>
              <dd className="text-2xl font-bold tabular-nums">
                {formatarDuracao(totais.intervalo)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="flex flex-wrap gap-2">
          {estado === "fechado" && (
            <Button size="lg" disabled={p.ocupado} onClick={() => void bater("entrada")}>
              <LogIn /> Abrir ponto
            </Button>
          )}
          {estado === "aberto" && (
            <>
              <Button
                size="lg"
                variant="outline"
                disabled={p.ocupado}
                onClick={() => void bater("intervalo_inicio")}
              >
                <Coffee /> Sair para o intervalo
              </Button>
              <Button size="lg" disabled={p.ocupado} onClick={() => void bater("saida")}>
                <LogOut /> Fechar o ponto
              </Button>
            </>
          )}
          {estado === "intervalo" && (
            <Button size="lg" disabled={p.ocupado} onClick={() => void bater("intervalo_fim")}>
              <Play /> Voltar do intervalo
            </Button>
          )}
          {p.restaDesfazer > 0 && (
            <Button
              size="lg"
              variant="ghost"
              disabled={p.ocupado}
              onClick={() => void desfazer()}
            >
              <Undo2 /> Desfazer ({p.restaDesfazer}s)
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          A hora registrada é a do sistema, não a do aparelho. Errou? Use
          “Desfazer” em até 1 minuto; depois disso, só o gestor corrige.
        </p>
      </Card>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Clock className="size-4 text-primary" /> Batidas de hoje
        </h2>
        {p.batidas.length === 0 ? (
          <Card className="p-4 text-sm text-muted-foreground">Nenhuma batida hoje.</Card>
        ) : (
          <Card className="divide-y p-0">
            {p.batidas.map((b) => {
              const Icone = ICONE[b.tipo];
              const desfeita = !!b.desfeitaEm;
              return (
                <div
                  key={b.id}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3",
                    desfeita && "text-muted-foreground",
                  )}
                >
                  <span className="w-14 text-base font-semibold tabular-nums">
                    {formatarHoraBatida(b.hora)}
                  </span>
                  <Icone className="size-4 shrink-0" />
                  <span className={cn("flex-1 text-sm", desfeita && "line-through")}>
                    {ROTULO_BATIDA[b.tipo]}
                  </span>
                  {desfeita ? (
                    <span className="text-xs">desfeita</span>
                  ) : (
                    <span
                      className="text-muted-foreground"
                      title={b.origem === "celular" ? "Pelo celular" : "Pelo computador"}
                    >
                      {b.origem === "celular" ? (
                        <Smartphone className="size-4" />
                      ) : (
                        <Monitor className="size-4" />
                      )}
                    </span>
                  )}
                </div>
              );
            })}
          </Card>
        )}
      </section>
    </div>
  );
}
