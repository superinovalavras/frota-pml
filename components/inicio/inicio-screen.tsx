"use client";

import { SimboloMarca } from "@/components/simbolo-marca";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, CalendarDays, Megaphone, MonitorPlay } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { useFerramentas } from "@/components/barra-ferramentas";
import { usePerfil } from "@/lib/perfil-context";
import { useAgendamentos } from "@/lib/store/agendamentos-context";
import { useVeiculos } from "@/lib/store/veiculos-context";
import { formatHora, rotuloStatusAgendamento } from "@/lib/formatters";
import { MARCAS, SISTEMA } from "@/lib/sistema";
import { useUrlDoApp } from "@/lib/use-url-do-app";
import { useAcessoNav } from "@/lib/use-acesso-nav";
import { navItemsPara } from "@/lib/navigation";

/** O que cada ferramenta oferece, na linguagem do servidor. */
const DESCRICAO: Record<string, string> = {
  frota: "Reservar carro, ver os veículos e acompanhar as viagens.",
  ponto: "Abrir e fechar o ponto e ver as horas do dia.",
  "/sprint": "As tarefas da equipe e o que cada um está fazendo.",
  "/consultas": "Zoneamento e atividades permitidas em cada endereço.",
};

const ATIVAS = new Set(["pendente", "confirmado", "em_andamento"]);

function saudacao(): string {
  const h = Number(
    new Date().toLocaleString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      hour12: false,
    }),
  );
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

function dia(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  });
}

/**
 * Início da CGA: o que importa hoje para a pessoa e a porta de entrada de
 * cada ferramenta. Cresce com os módulos (tarefas da Sprint, novidades do
 * Diário…).
 */
export function InicioScreen() {
  const { usuario } = usePerfil();
  const { agendamentos } = useAgendamentos();
  const { veiculos } = useVeiculos();
  const ferramentas = useFerramentas().filter((f) => f.id !== "inicio");
  const url = useUrlDoApp();
  // Ferramentas da equipe (Sprint, Zoneamento…) com a mesma regra do menu.
  const { nav } = useAcessoNav();
  const daEquipe = navItemsPara(nav).filter((i) => i.bloco === "ferramentas");

  // Hora da abertura da tela (basta para "próximas").
  const [agora] = useState(() => Date.now());
  const proximas = useMemo(() => {
    return agendamentos
      .filter(
        (a) =>
          ATIVAS.has(a.status) &&
          new Date(a.fim).getTime() >= agora &&
          (a.solicitanteId === usuario.id ||
            a.motoristaId === usuario.id ||
            a.passageiros.some(
              (p) => p.tipo === "usuario" && p.usuarioId === usuario.id,
            )),
      )
      .sort((a, b) => a.inicio.localeCompare(b.inicio))
      .slice(0, 3);
  }, [agendamentos, usuario.id, agora]);

  const primeiroNome = usuario.nome.split(" ")[0];

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-4xl">
      <PageHeader
        titulo={`${saudacao()}, ${primeiroNome}`}
        descricao={`${SISTEMA.sigla} · ${SISTEMA.nome}`}
      />

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <CalendarDays className="size-4 text-primary" /> Suas próximas reservas
        </h2>
        {proximas.length === 0 ? (
          <Card className="p-4 text-sm text-muted-foreground">
            Nenhuma reserva marcada.{" "}
            <Link href={url("frota", "/reservas")} className="font-medium text-primary hover:underline">
              Reservar carro
            </Link>
          </Card>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-3">
            {proximas.map((a) => {
              const v = veiculos.find((x) => x.id === a.veiculoId);
              return (
                <li key={a.id}>
                  <Link
                    href={url("frota", `/reservas?modo=lista&abrir=${encodeURIComponent(a.id)}`)}
                    className="block h-full rounded-xl border bg-card p-3 transition-colors hover:border-primary/40 hover:bg-accent"
                  >
                    <p className="text-sm font-semibold capitalize">
                      {dia(a.inicio)}
                      {!a.diaTodo && ` · ${formatHora(a.inicio)}`}
                    </p>
                    <p className="truncate text-sm">
                      {v ? `${v.modelo} · ${v.placa}` : "Veículo"}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {a.destino || "Sem destino"} · {rotuloStatusAgendamento(a.status)}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Suas ferramentas</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {ferramentas.map((f) => {
            const Icone = f.icone;
            return (
              <li key={f.id}>
                <Link
                  href={url(f.app, f.href)}
                  className="group flex h-full items-start gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-accent"
                >
                  {f.marca === "cga" ? (
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
                      <Icone className="size-6" />
                    </span>
                  ) : (
                    <SimboloModulo src={MARCAS[f.marca].simbolo} />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block font-heading text-lg font-semibold">{f.rotulo}</span>
                    <span className="block text-sm text-muted-foreground">
                      {DESCRICAO[f.id] ?? ""}
                    </span>
                  </span>
                  <ArrowRight className="mt-1 size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            );
          })}
          {daEquipe.map((i) => {
            const Icone = i.icon;
            return (
              <li key={i.href}>
                <Link
                  href={url(i.app, i.href)}
                  className="group flex h-full items-start gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-accent"
                >
                  {SIMBOLO_ITEM[i.href] ? (
                    <SimboloModulo src={SIMBOLO_ITEM[i.href]} />
                  ) : (
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
                      <Icone className="size-6" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block font-heading text-lg font-semibold">{i.label}</span>
                    <span className="block text-sm text-muted-foreground">
                      {DESCRICAO[i.href] ?? ""}
                    </span>
                  </span>
                  <ArrowRight className="mt-1 size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            );
          })}
          <li>
            <Link
              href="/avisos"
              className="group flex h-full items-start gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-accent"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                <Megaphone className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Avisos</span>
                <span className="block text-sm text-muted-foreground">
                  Comunicados da sua secretaria e da Prefeitura.
                </span>
              </span>
              <ArrowRight className="mt-1 size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
          {/* Painel da TV da sala (docs/modulos/tv.md). */}
          <li>
            <Link
              href={url("cga", "/tv")}
              // Aba nova: a TV não tem menu e a CGA continua aberta na outra.
              target="_blank"
              rel="noopener"
              className="group flex h-full items-start gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-accent"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                <MonitorPlay className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">TV da equipe</span>
                <span className="block text-sm text-muted-foreground">
                  Sprints e carros em rodízio, para a TV da sala.
                </span>
              </span>
              <ArrowRight className="mt-1 size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
        </ul>
      </section>
    </div>
  );
}

/** Telas da casa que são módulos com símbolo próprio (guia da CGA §03). */
const SIMBOLO_ITEM: Record<string, string> = {
  "/sprint": "/marca/sprints-simbolo.svg",
  "/consultas": "/marca/zoneamento-simbolo.svg",
};

function SimboloModulo({ src }: { src: string }) {
  return <SimboloMarca src={src} tamanho={48} className="size-12 shrink-0" />;
}
