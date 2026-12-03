"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  CheckCheck,
  ChevronRight,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAgendamentos } from "@/lib/store/agendamentos-context";
import { useVeiculos } from "@/lib/store/veiculos-context";
import { useUsuarios } from "@/lib/store/usuarios-context";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { formatHora } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { Agendamento, Usuario, Veiculo } from "@/lib/mock/types";
import { CLASSE_TOM, type TomStatus } from "@/lib/status-visual";
import { PageHeader } from "@/components/page-header";
import { Placa } from "@/components/placa";
import { StatusChip } from "@/components/status-chip";
import { AgendamentoDetalhe } from "@/components/agenda/agendamento-detalhe";

/** Busca dados novos no banco a cada 2 min (o botão Atualizar força). */
const RELEITURA_MS = 2 * 60_000;
/** O relógio da tela anda a cada minuto, sem consultar o banco. */
const RELOGIO_MS = 60_000;
/** Na busca, até quantas viagens mostrar. */
const LIMITE_BUSCA = 30;

/** Reserva de pé que ainda não saiu (desde 0030 todas nascem confirmadas). */
const VAI_SAIR = new Set(["pendente", "confirmado"]);

type Grupo = "abertas" | "futuras" | "fechadas";

const GRUPOS: Record<
  Grupo,
  {
    rotulo: string;
    titulo: string;
    tom: TomStatus;
    icone: typeof Navigation;
    vazio: string;
  }
> = {
  abertas: {
    rotulo: "Abertas",
    titulo: "Carros na rua agora",
    tom: "livre",
    icone: Navigation,
    vazio: "Nenhum carro na rua agora.",
  },
  futuras: {
    rotulo: "Futuras",
    titulo: "Vão sair hoje",
    tom: "emuso",
    icone: CalendarClock,
    vazio: "Nenhuma saída prevista para o resto de hoje.",
  },
  fechadas: {
    rotulo: "Fechadas",
    titulo: "Voltaram hoje",
    tom: "indisponivel",
    icone: CheckCheck,
    vazio: "Nenhuma viagem encerrada hoje ainda.",
  },
};

function mesmoDia(iso: string, ref: Date): boolean {
  const d = new Date(iso);
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
}

/** "Hoje", "Ontem", "Amanhã" ou "seg., 01/12". */
function rotuloDia(iso: string, agora: Date): string {
  const d = new Date(iso);
  const desloca = (n: number) => {
    const x = new Date(agora);
    x.setDate(x.getDate() + n);
    return x;
  };
  if (mesmoDia(iso, agora)) return "Hoje";
  if (mesmoDia(iso, desloca(-1))) return "Ontem";
  if (mesmoDia(iso, desloca(1))) return "Amanhã";
  return d.toLocaleDateString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    ...(d.getFullYear() !== agora.getFullYear() ? { year: "numeric" } : {}),
  });
}

/** "25 min" / "1h10" entre dois instantes. */
function duracao(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}h${m > 0 ? String(m).padStart(2, "0") : ""}`;
}

function nomeVeiculo(v: Veiculo | undefined): string {
  if (!v) return "Veículo";
  return [v.marca, v.modelo].filter(Boolean).join(" ").trim() || v.modelo;
}

/** Placa sem traço nem espaço, para achar "abc1d23" ou "ABC-1D23". */
const normalizar = (s: string) => s.toLowerCase().replace(/[\s-]/g, "");

export function PortariaScreen() {
  const {
    agendamentos,
    carregando: carA,
    recarregar: recarregarAgendamentos,
  } = useAgendamentos();
  const {
    veiculos,
    carregando: carV,
    recarregar: recarregarVeiculos,
  } = useVeiculos();
  const { buscarPorId: buscarUsuario } = useUsuarios();
  const { buscarPorId: buscarOrgao } = useOrgaos();

  const [grupo, setGrupo] = useState<Grupo>("abertas");
  const [busca, setBusca] = useState("");
  const [aberta, setAberta] = useState<Agendamento | null>(null);

  // Relógio local: "passou X min" anda sozinho sem ir ao banco.
  const [agora, setAgora] = useState(() => new Date());
  const [atualizadoEm, setAtualizadoEm] = useState(() => new Date());
  const [atualizando, setAtualizando] = useState(false);

  const atualizar = useCallback(async () => {
    setAtualizando(true);
    try {
      await Promise.all([recarregarAgendamentos(), recarregarVeiculos()]);
      const d = new Date();
      setAtualizadoEm(d);
      setAgora(d);
    } finally {
      setAtualizando(false);
    }
  }, [recarregarAgendamentos, recarregarVeiculos]);

  useEffect(() => {
    const relogio = setInterval(() => setAgora(new Date()), RELOGIO_MS);
    const releitura = setInterval(() => void atualizar(), RELEITURA_MS);
    return () => {
      clearInterval(relogio);
      clearInterval(releitura);
    };
  }, [atualizar]);

  const veiculoPorId = useMemo(
    () => new Map(veiculos.map((v) => [v.id, v])),
    [veiculos],
  );

  const t = agora.getTime();

  const listas = useMemo(() => {
    // Abertas: viagem iniciada, carro na rua. Quem deve voltar antes, em cima.
    const abertas = agendamentos
      .filter((a) => a.status === "em_andamento")
      .sort((x, y) => x.fim.localeCompare(y.fim));
    // Futuras: ainda não saíram e o horário não acabou; só as de hoje.
    const futuras = agendamentos
      .filter(
        (a) =>
          VAI_SAIR.has(a.status) &&
          new Date(a.fim).getTime() > t &&
          (mesmoDia(a.inicio, agora) || new Date(a.inicio).getTime() <= t),
      )
      .sort((x, y) => x.inicio.localeCompare(y.inicio));
    // Fechadas: viagens que voltaram hoje. A última a chegar, em cima.
    const fechadas = agendamentos
      .filter(
        (a) =>
          a.status === "concluido" && mesmoDia(a.checkoutEm ?? a.fim, agora),
      )
      .sort((x, y) =>
        (y.checkoutEm ?? y.fim).localeCompare(x.checkoutEm ?? x.fim),
      );
    return { abertas, futuras, fechadas };
  }, [agendamentos, agora, t]);

  const condutorDe = useCallback(
    (a: Agendamento): Usuario | undefined =>
      buscarUsuario(a.motoristaId ?? a.solicitanteId),
    [buscarUsuario],
  );

  // Busca em qualquer dia: o carro chega no portão e a pessoa digita a placa.
  const q = normalizar(busca.trim());
  const resultados = useMemo(() => {
    if (!q) return [];
    const ordem = (a: Agendamento) =>
      a.status === "em_andamento" ? 0 : VAI_SAIR.has(a.status) ? 1 : 2;
    return agendamentos
      .filter((a) => a.status !== "cancelado" && a.status !== "substituido")
      .filter((a) => {
        const v = veiculoPorId.get(a.veiculoId);
        const u = condutorDe(a);
        return normalizar(
          [v?.placa, nomeVeiculo(v), u?.nome, a.destino].join(" "),
        ).includes(q);
      })
      .sort((x, y) => {
        const d = ordem(x) - ordem(y);
        if (d !== 0) return d;
        // Na rua e vão sair: o mais próximo primeiro; voltaram: o mais recente.
        return ordem(x) === 2
          ? (y.checkoutEm ?? y.fim).localeCompare(x.checkoutEm ?? x.fim)
          : x.inicio.localeCompare(y.inicio);
      })
      .slice(0, LIMITE_BUSCA);
  }, [agendamentos, q, veiculoPorId, condutorDe]);

  if (carA || carV) {
    return <div className="p-6 text-sm text-muted-foreground">Carregando…</div>;
  }

  const siglaSec = (u: Usuario | undefined): string =>
    u ? (buscarOrgao(u.secretariaId)?.sigla ?? "") : "";

  const item = (a: Agendamento, comDia: boolean) => (
    <ItemViagem
      key={a.id}
      a={a}
      agora={agora}
      comDia={comDia}
      veiculo={veiculoPorId.get(a.veiculoId)}
      condutor={condutorDe(a)}
      sigla={siglaSec(condutorDe(a))}
      onAbrir={() => setAberta(a)}
    />
  );

  const g = GRUPOS[grupo];
  const lista = listas[grupo];

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
      <PageHeader
        titulo="Portaria"
        descricao="Carros na rua, saídas de hoje e o que já voltou. Toque numa viagem para ver os detalhes."
        acao={
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">
              Atualizado às {formatHora(atualizadoEm.toISOString())}
            </span>
            <Button
              variant="outline"
              onClick={() => void atualizar()}
              disabled={atualizando}
            >
              <RefreshCw
                className={cn("size-4", atualizando && "animate-spin")}
              />
              Atualizar
            </Button>
          </div>
        }
      />

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar placa, nome ou destino"
          aria-label="Buscar placa, nome ou destino"
          className="h-11 pl-9 pr-10 text-base"
        />
        {busca && (
          <button
            type="button"
            onClick={() => setBusca("")}
            aria-label="Limpar busca"
            className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {/* Abas como as do Chrome: a escolhida tem o fundo da lista e se
          emenda nela; as outras são só texto. Na busca, nenhuma fica ativa.
          O recuo de 24px deixa espaço para os "pezinhos" curvos da aba. */}
      <div>
        <div
          role="tablist"
          aria-label="Viagens de hoje"
          className="grid grid-cols-3 items-end px-6 sm:w-fit sm:grid-cols-[repeat(3,11rem)]"
        >
          {(Object.keys(GRUPOS) as Grupo[]).map((k) => (
            <AbaGrupo
              key={k}
              grupo={k}
              valor={listas[k].length}
              ativa={!q && grupo === k}
              onClick={() => {
                setGrupo(k);
                setBusca("");
              }}
            />
          ))}
        </div>
        <section
          role={q ? undefined : "tabpanel"}
          aria-label={q ? "Resultado da busca" : g.titulo}
          className="overflow-hidden rounded-2xl border bg-card shadow-xs"
          >
          <header className="flex items-center gap-2 border-b px-4 py-3 sm:px-5">
            <h2 className="text-base font-semibold">
              {q ? "Resultado da busca" : g.titulo}
            </h2>
            {q && (
              <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
                {resultados.length}
              </span>
            )}
          </header>
          {q ? (
            resultados.length === 0 ? (
              <Vazio>Nenhuma viagem encontrada para “{busca.trim()}”.</Vazio>
            ) : (
              <ul className="divide-y">{resultados.map((a) => item(a, true))}</ul>
            )
          ) : lista.length === 0 ? (
            <Vazio>{g.vazio}</Vazio>
          ) : (
            <ul className="divide-y">{lista.map((a) => item(a, false))}</ul>
          )}
        </section>
      </div>

      <AgendamentoDetalhe agendamento={aberta} onClose={() => setAberta(null)} />
    </div>
  );
}

/**
 * "Pezinhos" da aba ativa: um quarto de círculo de cada lado que curva a
 * borda da aba para fora até a borda da lista, como no Chrome. Fora do arco
 * é transparente; dentro, a cor do cartão; no arco, 1px da cor da borda.
 */
const PEZINHOS =
  "before:absolute before:-left-3 before:bottom-0 before:size-3 before:bg-[radial-gradient(circle_at_0_0,transparent_11px,var(--border)_11px,var(--border)_12px,var(--card)_12.5px)] " +
  "after:absolute after:-right-3 after:bottom-0 after:size-3 after:bg-[radial-gradient(circle_at_100%_0,transparent_11px,var(--border)_11px,var(--border)_12px,var(--card)_12.5px)]";

/**
 * Aba com o número do grupo. A ativa tem o fundo da lista, um traço fino no
 * tom do grupo em cima e desce 1px por cima da borda da lista: as duas viram
 * uma peça só. As outras são só texto, com fundo leve ao passar o mouse.
 */
function AbaGrupo({
  grupo,
  valor,
  ativa,
  onClick,
}: {
  grupo: Grupo;
  valor: number;
  ativa: boolean;
  onClick: () => void;
}) {
  const { rotulo, tom, icone: Icone } = GRUPOS[grupo];
  return (
    <button
      type="button"
      role="tab"
      aria-selected={ativa}
      onClick={onClick}
      className={cn(
        "relative block min-w-0 border border-transparent px-3 pt-3 pb-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:px-4",
        ativa
          ? cn("z-10 -mb-px rounded-t-xl border-border border-b-0 bg-card", PEZINHOS)
          : "mb-1 rounded-xl text-muted-foreground hover:bg-muted/80",
      )}
    >
      {ativa && (
        <span
          className={cn(
            "absolute inset-x-3 top-0 h-[3px] rounded-b-full sm:inset-x-4",
            CLASSE_TOM[tom].ponto,
          )}
          aria-hidden
        />
      )}
      <span className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "text-3xl leading-none font-extrabold tabular-nums",
            CLASSE_TOM[tom].texto,
            !ativa && "opacity-70",
          )}
        >
          {valor}
        </span>
        <Icone
          className={cn(
            "size-5 shrink-0",
            CLASSE_TOM[tom].texto,
            !ativa && "opacity-60",
          )}
          aria-hidden
        />
      </span>
      <span
        className={cn(
          "mt-1.5 block truncate text-sm font-semibold",
          ativa ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {rotulo}
      </span>
    </button>
  );
}

function Vazio({ children }: { children: React.ReactNode }) {
  return (
    <p className="px-5 py-10 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

/**
 * A hora que o porteiro confere, conforme o momento da viagem:
 * na rua → quando volta; vai sair → quando sai; voltou → quando voltou.
 */
function horaPrincipal(a: Agendamento): { rotulo: string; hora: string } {
  if (a.status === "em_andamento") return { rotulo: "Volta", hora: a.fim };
  if (a.status === "concluido")
    return { rotulo: "Voltou", hora: a.checkoutEm ?? a.fim };
  return { rotulo: "Sai", hora: a.inicio };
}

/** Uma viagem da lista: botão que abre os detalhes. */
function ItemViagem({
  a,
  agora,
  comDia,
  veiculo,
  condutor,
  sigla,
  onAbrir,
}: {
  a: Agendamento;
  agora: Date;
  comDia: boolean;
  veiculo: Veiculo | undefined;
  condutor: Usuario | undefined;
  sigla: string;
  onAbrir: () => void;
}) {
  const principal = horaPrincipal(a);
  const passou =
    a.status === "em_andamento"
      ? agora.getTime() - new Date(a.fim).getTime()
      : 0;
  const kmRodados =
    a.kmSaida !== undefined && a.kmRetorno !== undefined
      ? a.kmRetorno - a.kmSaida
      : undefined;

  // Linha de apoio com o outro horário da viagem.
  const apoio =
    a.status === "em_andamento"
      ? a.checkinEm
        ? `Saiu ${formatHora(a.checkinEm)}`
        : "Em viagem"
      : a.status === "concluido"
        ? [
            `Saiu ${formatHora(a.checkinEm ?? a.inicio)}`,
            kmRodados !== undefined
              ? `${kmRodados.toLocaleString("pt-BR")} km`
              : null,
          ]
            .filter(Boolean)
            .join(" · ")
        : `Volta prevista ${formatHora(a.fim)}`;

  return (
    <li>
      <button
        type="button"
        onClick={onAbrir}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none sm:gap-4 sm:px-5"
      >
        <span className="block w-16 shrink-0 sm:w-20">
          <span className="block text-xs font-semibold text-muted-foreground">
            {comDia ? rotuloDia(principal.hora, agora) : principal.rotulo}
          </span>
          <span className="block text-2xl font-extrabold leading-tight tabular-nums">
            {formatHora(principal.hora)}
          </span>
        </span>

        <span className="block min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="truncate text-base font-semibold">
              {nomeVeiculo(veiculo)}
            </span>
            {veiculo?.placa && <Placa placa={veiculo.placa} tamanho="sm" />}
          </span>
          <span className="mt-0.5 block truncate text-sm">
            {condutor?.nome ?? "—"}
            {sigla && <span className="text-muted-foreground"> · {sigla}</span>}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            {a.destino && (
              <span className="inline-flex min-w-0 items-center gap-1">
                <MapPin className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate">{a.destino}</span>
              </span>
            )}
            <span className="tabular-nums">{apoio}</span>
            {passou > 0 && (
              <span
                className={cn(
                  "font-semibold tabular-nums",
                  CLASSE_TOM.indisponivel.texto,
                )}
              >
                passou {duracao(passou)} da hora
              </span>
            )}
          </span>
          {comDia && (
            <StatusChip agendamento={a.status} tamanho="sm" className="mt-1.5" />
          )}
        </span>

        <ChevronRight
          className="size-5 shrink-0 text-muted-foreground"
          aria-hidden
        />
      </button>
    </li>
  );
}
