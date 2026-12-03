"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AlertTriangle,
  RefreshCw,
  CircleAlert,
  Clock,
  MapPin,
  Search,
  Copy,
  Check,
  Gauge,
  CalendarClock,
  History,
  Monitor,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAgendamentos } from "@/lib/store/agendamentos-context";
import { useVeiculos } from "@/lib/store/veiculos-context";
import { useUsuarios } from "@/lib/store/usuarios-context";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { formatHora, formatTelefone } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { Agendamento, Usuario, Veiculo } from "@/lib/mock/types";
import { CLASSE_TOM } from "@/lib/status-visual";
import { PageHeader } from "@/components/page-header";
import { Placa } from "@/components/placa";
import { PainelTV, type ItemPainel } from "./painel-tv";

/** Tela de 1280px ou mais (TV/monitor): abre direto no modo painel. */
const MQ_TELA_GRANDE = "(min-width: 1280px)";
function assinarTela(aviso: () => void) {
  const mq = window.matchMedia(MQ_TELA_GRANDE);
  mq.addEventListener("change", aviso);
  return () => mq.removeEventListener("change", aviso);
}
const telaGrandeAgora = () => window.matchMedia(MQ_TELA_GRANDE).matches;

function mesmoDia(iso: string, ref: Date): boolean {
  const d = new Date(iso);
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
}

function labelAtraso(fimIso: string, agora: Date): string {
  const min = Math.floor(
    (agora.getTime() - new Date(fimIso).getTime()) / 60000,
  );
  if (min < 60) return `atrasado ${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `atrasado ${h}h${m > 0 ? `${m}min` : ""}`;
}

/** "há 25 min" / "há 1h10" desde `iso`. */
function haQuanto(iso: string, agora: Date): string {
  const min = Math.max(
    0,
    Math.floor((agora.getTime() - new Date(iso).getTime()) / 60000),
  );
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `há ${h}h${m > 0 ? `${m}` : ""}`;
}

/** Tolerância para a saída: a mesma de "atraso" dos Relatórios. */
const TOLERANCIA_MS = 15 * 60_000;
/** Busca dados novos no banco a cada 2 min (o botão Atualizar força). */
const RELEITURA_MS = 2 * 60_000;
/** O relógio da tela (atrasos) anda a cada minuto, sem consultar o banco. */
const RELOGIO_MS = 60_000;

/** "Hoje", "Ontem" ou "seg., 01/12" (com o ano se não for o atual). */
function rotuloDia(iso: string): string {
  const d = new Date(iso);
  const hoje = new Date();
  const ontem = new Date(hoje);
  ontem.setDate(hoje.getDate() - 1);
  if (mesmoDia(iso, hoje)) return "Hoje";
  if (mesmoDia(iso, ontem)) return "Ontem";
  return d.toLocaleDateString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    ...(d.getFullYear() !== hoje.getFullYear() ? { year: "numeric" } : {}),
  });
}

function nomeVeiculo(v: Veiculo | undefined): string {
  if (!v) return "Veículo";
  return [v.marca, v.modelo].filter(Boolean).join(" ").trim() || v.modelo;
}

/** Situações de uma reserva ainda "de pé" (não cancelada nem substituída). */
const AGUARDANDO_SAIDA = new Set(["pendente", "confirmado"]);

type Etiqueta = { texto: string; tom: "indisponivel" | "aguardando" | "neutro" | "livre" };

/** Aba ativa em azul, como o seletor da Equipe. */
const ABA =
  "gap-2 px-3 py-2 sm:px-4 data-active:bg-primary data-active:text-primary-foreground dark:data-active:bg-primary dark:data-active:text-primary-foreground";

type Linha = {
  a: Agendamento;
  detalhe: string;
  etiquetas: Etiqueta[];
  /** Pede atenção (fundo rosado e telefone em destaque). */
  alerta?: boolean;
};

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

  const [aba, setAba] = useState("hoje");
  // Modo painel (TV): padrão em telas grandes; a pessoa pode entrar e sair.
  const telaGrande = useSyncExternalStore(assinarTela, telaGrandeAgora, () => false);
  const [escolhaPainel, setEscolhaPainel] = useState<boolean | null>(null);
  const painel = escolhaPainel ?? telaGrande;
  const sairDoPainel = useCallback(() => setEscolhaPainel(false), []);
  const [busca, setBusca] = useState("");

  // Relógio local: recalcula atrasos a cada minuto sem ir ao banco.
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

  const condutorDe = (a: Agendamento): Usuario | undefined =>
    buscarUsuario(a.motoristaId ?? a.solicitanteId);
  const siglaSec = (u: Usuario | undefined): string =>
    u ? (buscarOrgao(u.secretariaId)?.sigla ?? "") : "";

  const t = agora.getTime();
  const naoAprovada = (a: Agendamento): Etiqueta[] =>
    a.status === "pendente" ? [{ texto: "não confirmada", tom: "aguardando" }] : [];

  // AGORA — carros na rua (corrida aberta), atrasados primeiro.
  const naRua = useMemo<Linha[]>(() => {
    return agendamentos
      .filter((a) => a.status === "em_andamento")
      .map((a) => {
        const atrasado = new Date(a.fim).getTime() < t;
        return {
          a,
          alerta: atrasado,
          detalhe:
            (a.checkinEm ? `saiu ${formatHora(a.checkinEm)}` : "em viagem") +
            ` · volta prev. ${formatHora(a.fim)}`,
          etiquetas: atrasado
            ? [{ texto: labelAtraso(a.fim, agora), tom: "indisponivel" as const }]
            : [],
        };
      })
      .sort((x, y) => {
        if (!!x.alerta !== !!y.alerta) return x.alerta ? -1 : 1;
        return (x.a.checkinEm ?? x.a.inicio).localeCompare(
          y.a.checkinEm ?? y.a.inicio,
        );
      });
  }, [agendamentos, agora, t]);

  // AGORA — no horário da reserva, mas a corrida não foi aberta (inclui as
  // que ninguém confirmou: o carro pode ter saído mesmo assim).
  const emVigencia = useMemo<Linha[]>(() => {
    return agendamentos
      .filter(
        (a) =>
          AGUARDANDO_SAIDA.has(a.status) &&
          new Date(a.inicio).getTime() <= t &&
          new Date(a.fim).getTime() > t,
      )
      .sort((x, y) => x.inicio.localeCompare(y.inicio))
      .map((a) => {
        const passou = new Date(a.inicio).getTime() + TOLERANCIA_MS < t;
        return {
          a,
          alerta: passou,
          detalhe: `saída prevista ${formatHora(a.inicio)} (${haQuanto(a.inicio, agora)}) · volta prev. ${formatHora(a.fim)}`,
          etiquetas: [
            ...naoAprovada(a),
            passou
              ? { texto: "corrida não aberta", tom: "indisponivel" as const }
              : { texto: "saindo agora", tom: "neutro" as const },
          ],
        };
      });
  }, [agendamentos, agora, t]);

  // FUTURO — o que ainda vai sair hoje.
  const proximas = useMemo<Linha[]>(() => {
    return agendamentos
      .filter(
        (a) =>
          AGUARDANDO_SAIDA.has(a.status) &&
          new Date(a.inicio).getTime() > t &&
          mesmoDia(a.inicio, agora),
      )
      .sort((x, y) => x.inicio.localeCompare(y.inicio))
      .map((a) => ({
        a,
        detalhe: `saída ${formatHora(a.inicio)} · volta prev. ${formatHora(a.fim)}`,
        etiquetas: naoAprovada(a),
      }));
  }, [agendamentos, agora, t]);

  // PASSADO — reservas que terminaram hoje: as que voltaram e as que nunca
  // tiveram a corrida aberta (inclusive as que o sistema encerrou sozinho).
  const encerradas = useMemo<Linha[]>(() => {
    return agendamentos
      .filter((a) => {
        if (a.status === "concluido") {
          return mesmoDia(a.checkoutEm ?? a.fim, agora);
        }
        return (
          AGUARDANDO_SAIDA.has(a.status) &&
          new Date(a.fim).getTime() <= t &&
          mesmoDia(a.fim, agora)
        );
      })
      .sort((x, y) =>
        (y.checkoutEm ?? y.fim).localeCompare(x.checkoutEm ?? x.fim),
      )
      .map((a) => {
        const semCorrida = a.status !== "concluido" || !a.checkinEm;
        return {
          a,
          alerta: semCorrida,
          detalhe: semCorrida
            ? `reservado ${formatHora(a.inicio)}–${formatHora(a.fim)}`
            : `saiu ${formatHora(a.checkinEm ?? a.inicio)} · voltou ${formatHora(a.checkoutEm ?? a.fim)}`,
          etiquetas: semCorrida
            ? [
                ...naoAprovada(a),
                { texto: "corrida não aberta", tom: "indisponivel" as const },
              ]
            : [{ texto: "voltou", tom: "livre" as const }],
        };
      });
  }, [agendamentos, agora, t]);

  const totalAtrasados = naRua.filter((x) => x.alerta).length;
  const disponiveis = veiculos.filter((v) => v.status === "disponivel").length;

  const historico = useMemo(() => {
    const q = busca.trim().toLowerCase();
    // Concluídas + reservas cujo horário passou sem a corrida ser aberta
    // (ficam no nome de quem reservou — decisão de 01/12/2026).
    const base = agendamentos
      .filter(
        (a) =>
          a.status === "concluido" ||
          (a.status === "confirmado" &&
            new Date(a.fim).getTime() < agora.getTime()),
      )
      .sort((x, y) =>
        (y.checkoutEm ?? y.fim).localeCompare(x.checkoutEm ?? x.fim),
      );
    if (!q) return base.slice(0, 15);
    return base
      .filter((a) => {
        const v = veiculoPorId.get(a.veiculoId);
        const u = condutorDe(a);
        const alvo = [v?.placa, nomeVeiculo(v), u?.nome, a.destino]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return alvo.includes(q);
      })
      .slice(0, 30);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agendamentos, busca, veiculoPorId, agora]);

  if (carA || carV) {
    return <div className="p-6 text-sm text-muted-foreground">Carregando…</div>;
  }

  if (painel) {
    // Ordem fixa: Atrasados → Na rua → Próximas (as que já deviam ter
    // saído primeiro). Encerradas ficam recolhidas no rodapé.
    const itensPainel: ItemPainel[] = [
      ...naRua
        .filter((x) => x.alerta)
        .map((x) => ({
          a: x.a,
          palavra: "Atrasado",
          tom: "indisponivel" as const,
          hora: `volta ${formatHora(x.a.fim)}`,
          nota: labelAtraso(x.a.fim, agora),
        })),
      ...naRua
        .filter((x) => !x.alerta)
        .map((x) => ({
          a: x.a,
          palavra: "Na rua",
          tom: "emuso" as const,
          hora: `volta ${formatHora(x.a.fim)}`,
        })),
      ...[...emVigencia, ...proximas].map((x) => ({
        a: x.a,
        palavra: `Sai ${formatHora(x.a.inicio)}`,
        tom: "aguardando" as const,
        hora: `volta ${formatHora(x.a.fim)}`,
        nota: x.alerta ? "corrida não aberta" : undefined,
      })),
    ];
    const encerradasPainel: ItemPainel[] = encerradas.map((x) => ({
      a: x.a,
      palavra: x.alerta ? "Não saiu" : "Voltou",
      tom: x.alerta ? ("encerrada" as const) : ("livre" as const),
    }));
    return (
      <PainelTV
        itens={itensPainel}
        encerradas={encerradasPainel}
        numeros={{
          naRua: naRua.length,
          saemHoje: emVigencia.length + proximas.length,
          atrasados: totalAtrasados,
          noPatio: disponiveis,
        }}
        atualizadoEm={atualizadoEm}
        veiculoPorId={veiculoPorId}
        condutorDe={condutorDe}
        siglaSec={siglaSec}
        onSair={sairDoPainel}
      />
    );
  }

  const lista = (itens: Linha[], vazio: string) => (
    <ListaDia
      itens={itens}
      vazio={vazio}
      veiculoPorId={veiculoPorId}
      condutorDe={condutorDe}
      siglaSec={siglaSec}
    />
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader
        titulo="Portaria"
        descricao="Quem está na rua, quem sai hoje e o que já voltou. Só para conferir."
        acao={
          <Button variant="outline" onClick={() => setEscolhaPainel(true)}>
            <Monitor />
            Abrir painel da TV
          </Button>
        }
      />
      <Tabs value={aba} onValueChange={setAba} className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList className="h-auto border bg-card p-1 shadow-xs">
            <TabsTrigger value="hoje" className={ABA}>
              <CalendarClock className="size-4" />
              Hoje
            </TabsTrigger>
            <TabsTrigger value="historico" className={ABA}>
              <History className="size-4" />
              Histórico
            </TabsTrigger>
          </TabsList>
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
        </div>

        <TabsContent value="hoje" className="space-y-6">
          {/* Contadores */}
          <div
            className={cn(
              // gap-px sobre fundo de borda = linhas finas entre os contadores
              "grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border",
              totalAtrasados > 0 ? "sm:grid-cols-5" : "sm:grid-cols-4",
            )}
          >
            {totalAtrasados > 0 && (
              <Contador
                rotulo="Atrasados"
                valor={totalAtrasados}
                tom="indisponivel"
                icone={<AlertTriangle className="size-3.5" />}
              />
            )}
            <Contador
              rotulo="No horário, não abertas"
              valor={emVigencia.length}
              tom={emVigencia.some((x) => x.alerta) ? "indisponivel" : undefined}
              icone={<CircleAlert className="size-3.5" />}
            />
            <Contador rotulo="Na rua agora" valor={naRua.length} tom="emuso" />
            <Contador rotulo="Próximas hoje" valor={proximas.length} />
            <Contador rotulo="Disponíveis" valor={disponiveis} tom="livre" />
          </div>

          <div className="grid items-start gap-4 lg:grid-cols-3">
            <Coluna
              tom="passado"
              total={encerradas.length}
              titulo="Já encerradas hoje"
              explicacao="Voltaram ou nunca tiveram a corrida aberta. Nas sem corrida, confira se o carro está no pátio."
            >
              {lista(encerradas, "Nenhuma reserva terminou hoje ainda.")}
            </Coluna>

            <Coluna
              tom="agora"
              total={naRua.length + emVigencia.length}
              titulo="Agora"
              explicacao="Carros na rua e reservas no horário que ninguém abriu."
            >
              <Subtitulo total={naRua.length}>Na rua</Subtitulo>
              {lista(naRua, "Nenhum veículo na rua agora.")}
              <Subtitulo total={emVigencia.length}>
                No horário, corrida não aberta
              </Subtitulo>
              {lista(emVigencia, "Nenhuma reserva parada no horário.")}
            </Coluna>

            <Coluna
              tom="futuro"
              total={proximas.length}
              titulo="Próximas de hoje"
              explicacao="Saídas que ainda vão acontecer hoje."
            >
              {lista(proximas, "Nada mais previsto para hoje.")}
            </Coluna>
          </div>
        </TabsContent>

        <TabsContent value="historico" className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por placa, pessoa ou destino"
              className="pl-9"
            />
          </div>
          {historico.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              {busca ? "Nada encontrado." : "Sem viagens concluídas ainda."}
            </p>
          ) : (
            <Card className="divide-y p-0">
              {historico.map((a) => {
                const v = veiculoPorId.get(a.veiculoId);
                const u = condutorDe(a);
                const kmRodados =
                  a.kmSaida !== undefined && a.kmRetorno !== undefined
                    ? a.kmRetorno - a.kmSaida
                    : undefined;
                return (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-3 p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium">
                        {nomeVeiculo(v)}
                        {v?.placa && (
                          <span className="ml-1.5 font-mono text-sm text-muted-foreground">
                            {v.placa}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {u?.nome ?? "—"}
                        {a.destino ? ` · ${a.destino}` : ""}
                      </div>
                      {a.status === "confirmado" && (
                        <span className={cn("mt-1 inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold", CLASSE_TOM.indisponivel.chip)}>
                          corrida não aberta
                        </span>
                      )}
                    </div>
                    <div className="shrink-0 text-right text-xs text-muted-foreground">
                      <div className="font-medium text-foreground">
                        {rotuloDia(a.checkoutEm ?? a.fim)}
                      </div>
                      <div className="tabular-nums">
                        {formatHora(a.checkinEm ?? a.inicio)} –{" "}
                        {formatHora(a.checkoutEm ?? a.fim)}
                      </div>
                      {kmRodados !== undefined && (
                        <div className="inline-flex items-center gap-1 tabular-nums">
                          <Gauge className="size-3" />
                          {kmRodados.toLocaleString("pt-BR")} km
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

/** Pontinho de cor que identifica cada coluna (a cor fica só nele). */
const TOM_COLUNA = {
  passado: "bg-st-encerrada-borda",
  agora: "bg-primary",
  futuro: "bg-st-aguardando-borda",
} as const;

/** Painel de uma coluna do dia: cartão branco, título com contagem. */
function Coluna({
  tom,
  titulo,
  total,
  explicacao,
  children,
}: {
  tom: keyof typeof TOM_COLUNA;
  titulo: string;
  total: number;
  explicacao: string;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border bg-card">
      <header className="border-b px-5 pb-3.5 pt-4">
        <div className="flex items-center gap-2">
          <span className={cn("size-2.5 rounded-full", TOM_COLUNA[tom])} />
          <h2 className="text-base font-semibold">{titulo}</h2>
          <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
            {total}
          </span>
        </div>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {explicacao}
        </p>
      </header>
      <div>{children}</div>
    </section>
  );
}

function Subtitulo({
  total,
  children,
}: {
  total: number;
  children: React.ReactNode;
}) {
  return (
    <h3 className="flex items-center justify-between border-b bg-muted/40 px-5 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
      {children}
      <span className="tabular-nums">{total}</span>
    </h3>
  );
}

const TOM_ETIQUETA: Record<Etiqueta["tom"], string> = {
  indisponivel: CLASSE_TOM.indisponivel.chip,
  aguardando: CLASSE_TOM.aguardando.chip,
  livre: CLASSE_TOM.livre.chip,
  neutro: "border-border bg-muted text-muted-foreground",
};

/** Lista de reservas de uma coluna do dia. */
function ListaDia({
  itens,
  vazio,
  veiculoPorId,
  condutorDe,
  siglaSec,
}: {
  itens: Linha[];
  vazio: string;
  veiculoPorId: Map<string, Veiculo>;
  condutorDe: (a: Agendamento) => Usuario | undefined;
  siglaSec: (u: Usuario | undefined) => string;
}) {
  if (itens.length === 0) {
    return (
      <p className="border-b px-5 py-6 text-sm text-muted-foreground last:border-b-0">
        {vazio}
      </p>
    );
  }
  return (
    <ul className="divide-y border-b last:border-b-0">
      {itens.map(({ a, detalhe, etiquetas, alerta }) => {
        const v = veiculoPorId.get(a.veiculoId);
        const u = condutorDe(a);
        return (
          <li
            key={a.id}
            className={cn(
              "relative px-5 py-4",
              // Alerta: só uma barra fina à esquerda, sem pintar o cartão.
              alerta &&
                "before:absolute before:inset-y-3 before:left-0 before:w-[3px] before:rounded-r-full before:bg-st-indisponivel-borda",
            )}
          >
            <div className="flex items-baseline justify-between gap-2">
              <div className="truncate text-base font-semibold">
                {nomeVeiculo(v)}
              </div>
              {v?.placa && <Placa placa={v.placa} tamanho="sm" />}
            </div>
            <div className="truncate text-sm text-muted-foreground">
              {u?.nome ?? "—"}
              {siglaSec(u) ? ` · ${siglaSec(u)}` : ""}
            </div>
            <div className="mt-2 space-y-1 text-sm text-foreground/85">
              <div className="flex items-start gap-1.5">
                <MapPin className="mt-px size-3.5 shrink-0 text-muted-foreground" />
                <span>{a.destino || "—"}</span>
              </div>
              <div className="flex items-start gap-1.5">
                <Clock className="mt-px size-3.5 shrink-0 text-muted-foreground" />
                <span className="tabular-nums">{detalhe}</span>
              </div>
            </div>
            {(etiquetas.length > 0 || u?.telefone) && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {etiquetas.map((e) => (
                    <span
                      key={e.texto}
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-xs font-semibold",
                        TOM_ETIQUETA[e.tom],
                      )}
                    >
                      {e.texto}
                    </span>
                  ))}
                </div>
                {u?.telefone && (
                  <TelefoneCopiavel
                    telefone={u.telefone}
                    compacto
                    destaque={alerta}
                  />
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Contador({
  rotulo,
  valor,
  tom,
  icone,
}: {
  rotulo: string;
  valor: number;
  tom?: "indisponivel" | "emuso" | "livre";
  icone?: React.ReactNode;
}) {
  const corValor = tom ? CLASSE_TOM[tom].texto : "";
  return (
    // Ímpar e último numa grade de 2 colunas (celular): ocupa a linha toda.
    <div className="bg-card px-5 py-4 odd:last:col-span-2 sm:odd:last:col-span-1">
      <div
        className={cn(
          "flex items-center gap-1.5 text-sm",
          tom === "indisponivel"
            ? cn("font-semibold", CLASSE_TOM.indisponivel.texto)
            : "text-muted-foreground",
        )}
      >
        {icone}
        {rotulo}
      </div>
      <div
        className={cn("mt-1 text-3xl font-extrabold tabular-nums leading-none", corValor)}
      >
        {valor}
      </div>
    </div>
  );
}

/** Número de telefone selecionável + botão "copiar" com confirmação visual. */
function TelefoneCopiavel({
  telefone,
  destaque,
  compacto,
}: {
  telefone: string;
  destaque?: boolean;
  compacto?: boolean;
}) {
  const [copiado, setCopiado] = useState(false);
  const formatado = formatTelefone(telefone);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(formatado);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    } catch {
      // Sem permissão de clipboard: o `select-all` deixa copiar manualmente.
    }
  }

  return (
    <button
      type="button"
      onClick={copiar}
      title="Copiar número"
      aria-label={`Copiar telefone ${formatado}`}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-sm transition-colors",
        destaque
          ? cn(CLASSE_TOM.indisponivel.chip, "hover:brightness-95")
          : "hover:bg-muted",
        compacto && "border-0 px-1.5 py-0.5 text-xs",
      )}
    >
      {copiado ? (
        <>
          <Check className="size-3.5 text-st-livre" />
          <span className="text-st-livre">copiado</span>
        </>
      ) : (
        <>
          <Copy className="size-3.5" />
          <span className="select-all tabular-nums">{formatado}</span>
        </>
      )}
    </button>
  );
}
