"use client";

import { useMemo, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import {
  ehDiaUtil,
  formatarDuracao,
  inicioDaSemana,
  JORNADA_PADRAO_MIN,
  limitesDoMes,
  porDia,
  resumirDia,
  somarDias,
  somarMeses,
  type Batida,
  type PeriodoPonto,
  type ResumoDia,
} from "@/lib/data/ponto";
import { useMeuPonto } from "@/components/ponto/use-meu-ponto";
import { usePeriodoPonto } from "@/components/ponto/use-periodo-ponto";
import { HojePonto } from "@/components/ponto/hoje-ponto";
import { SemanaPonto } from "@/components/ponto/semana-ponto";
import { MesPonto } from "@/components/ponto/mes-ponto";

function dataPorExtenso(dia: string): string {
  return new Date(`${dia}T12:00:00Z`).toLocaleDateString("pt-BR", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

/** Resumos de `de` a `ate`; o dia de hoje vem do estado ao vivo. */
function resumos(
  de: string,
  ate: string,
  periodo: PeriodoPonto | null,
  hoje: string,
  batidasDeHoje: Batida[],
  jornadaMin: number,
  agora: number,
): ResumoDia[] {
  const mapa = porDia(periodo?.batidas ?? []);
  const lista: ResumoDia[] = [];
  for (let d = de; d <= ate; d = somarDias(d, 1)) {
    const bs = d === hoje ? batidasDeHoje : (mapa.get(d) ?? []);
    lista.push(resumirDia(d, bs, jornadaMin, hoje, agora, periodo?.primeiroDia ?? hoje));
  }
  return lista;
}

/** Meu ponto: hoje numa linha do tempo, a semana e o espelho do mês. */
export function MeuPontoScreen() {
  const p = useMeuPonto();
  const hoje = p.dia;
  const [mesEscolhido, setMesEscolhido] = useState<string | null>(null);
  const mes = mesEscolhido ?? hoje?.slice(0, 7) ?? null;
  // Muda a cada batida ou desfazer, para reler a semana e o mês.
  const versao = `${hoje}:${p.batidas.length}:${p.batidas.filter((b) => b.desfeitaEm).length}`;
  const leitura = usePeriodoPonto(p.ligado ? hoje : null, p.ligado ? mes : null, versao);

  const periodoSemana = leitura.semana.periodo;
  const jornada = periodoSemana?.jornada ?? { cargaMin: JORNADA_PADRAO_MIN, padrao: true };
  const agora = p.agora;
  // Primeiro dia com ponto: o da leitura mais antiga que souber dizer.
  const primeiroDia = periodoSemana?.primeiroDia ?? leitura.mes.periodo?.primeiroDia ?? null;

  const semana = useMemo(() => {
    if (!hoje) return null;
    const seg = inicioDaSemana(hoje);
    const base = periodoSemana && { ...periodoSemana, primeiroDia };
    const todos = resumos(
      somarDias(seg, -3),
      somarDias(seg, 6),
      base ?? null,
      hoje,
      p.batidas,
      jornada.cargaMin,
      agora,
    );
    const daSemana = todos.slice(3);
    return {
      uteis: daSemana.filter((d) => ehDiaUtil(d.dia)),
      fimDeSemana: daSemana.filter((d) => !ehDiaUtil(d.dia) && d.batidas.length > 0),
      // Último dia útil antes de hoje (sexta, se hoje for segunda).
      anterior: todos.filter((d) => d.dia < hoje && ehDiaUtil(d.dia)).at(-1) ?? null,
    };
  }, [hoje, periodoSemana, primeiroDia, p.batidas, jornada.cargaMin, agora]);

  const diasDoMes = useMemo(() => {
    if (!hoje || !mes) return [];
    const { de, ate } = limitesDoMes(mes);
    const periodo = leitura.mes.periodo;
    const base = periodo && { ...periodo, primeiroDia };
    // Do mais recente para o mais antigo: o que importa está em cima.
    return resumos(de, ate < hoje ? ate : hoje, base ?? null, hoje, p.batidas, jornada.cargaMin, agora)
      .reverse();
  }, [hoje, mes, leitura.mes.periodo, primeiroDia, p.batidas, jornada.cargaMin, agora]);

  if (!p.carregado) {
    return <div className="p-4 md:p-6 text-sm text-muted-foreground">Carregando o ponto…</div>;
  }
  if (!p.ligado || !hoje) {
    return (
      <div className="p-4 md:p-6 space-y-6 max-w-3xl">
        <PageHeader titulo="Meu ponto" />
        <Card className="p-4 text-sm text-muted-foreground">
          O ponto ainda não está ligado para a sua secretaria.
        </Card>
      </div>
    );
  }

  const textoJornada = jornada.padrao
    ? "jornada padrão de 8h"
    : `jornada de ${formatarDuracao(jornada.cargaMin).replace("h00", "h")}`;
  const anterior = semana?.anterior;
  const ontemAberto = anterior?.situacao === "aberto";
  const nomeAnterior =
    anterior && anterior.dia === somarDias(hoje, -1)
      ? "Ontem"
      : anterior
        ? `Na ${dataPorExtenso(anterior.dia).split(",")[0]}`
        : "";

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-5xl">
      <PageHeader
        titulo="Meu ponto"
        descricao={
          <>
            Hoje, {dataPorExtenso(hoje)} · {textoJornada}
          </>
        }
      />

      {ontemAberto && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-st-aguardando-borda/40 bg-st-aguardando-bg p-4 text-sm text-st-aguardando"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-semibold">{nomeAnterior} você não fechou o ponto.</p>
            <p>
              As horas daquele dia contam só até a última batida. Avise quem cuida do ponto da
              sua equipe para pôr o horário de saída.
            </p>
          </div>
        </div>
      )}

      <Card className="p-5 md:p-6">
        <HojePonto
          batidas={p.batidas}
          estado={p.estado}
          trabalhado={p.totais.trabalhado}
          intervalo={p.totais.intervalo}
          agora={agora}
          jornadaMin={jornada.cargaMin}
          ocupado={p.ocupado}
          restaDesfazer={p.restaDesfazer}
        />
        <p className="mt-5 text-xs text-muted-foreground">
          A hora registrada é a do sistema, não a do aparelho. Errou? Use “Desfazer” em até 1
          minuto; depois disso, só o gestor corrige.
        </p>
      </Card>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Esta semana</h2>
        <Card className="p-5 md:p-6">
          {semana && (
            <SemanaPonto
              dias={semana.uteis}
              fimDeSemana={semana.fimDeSemana}
              jornadaMin={jornada.cargaMin}
            />
          )}
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Espelho do mês</h2>
        <Card className="p-5 md:p-6">
          {mes && (
            <MesPonto
              mes={mes}
              dias={diasDoMes}
              lendo={leitura.mes.lendo}
              erro={leitura.mes.erro}
              podeAvancar={mes < hoje.slice(0, 7)}
              onMes={(passo) => setMesEscolhido(somarMeses(mes, passo))}
            />
          )}
        </Card>
      </section>
    </div>
  );
}
