"use client";

import { Coffee, LogIn, LogOut, Play, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  batidasValidas,
  formatarDuracao,
  formatarMinutoDoDia,
  minutoDoDia,
  type Batida,
  type EstadoPonto,
  type TipoBatida,
} from "@/lib/data/ponto";
import { bater, desfazer } from "@/lib/store/ponto";

type Acao = { tipo: TipoBatida; rotulo: string; icone: typeof LogIn };

const ABRIR: Acao = { tipo: "entrada", rotulo: "Abrir o ponto", icone: LogIn };
const INTERVALO: Acao = { tipo: "intervalo_inicio", rotulo: "Sair para o intervalo", icone: Coffee };
const VOLTAR: Acao = { tipo: "intervalo_fim", rotulo: "Voltar do intervalo", icone: Play };
const FECHAR: Acao = { tipo: "saida", rotulo: "Fechar o ponto", icone: LogOut };

/**
 * O próximo passo natural vira o botão principal. Com o ponto aberto: se
 * ainda não houve intervalo e falta mais de 2h, é sair para o intervalo;
 * senão, fechar o ponto.
 */
function acoesDoEstado(
  estado: EstadoPonto,
  intervaloFeito: number,
  falta: number,
): { principal: Acao; outras: Acao[] } {
  if (estado === "intervalo") return { principal: VOLTAR, outras: [] };
  if (estado === "fechado") return { principal: ABRIR, outras: [] };
  if (intervaloFeito === 0 && falta > 120) return { principal: INTERVALO, outras: [FECHAR] };
  return { principal: FECHAR, outras: [INTERVALO] };
}

type Trecho = { de: number; ate: number; tipo: "trabalho" | "intervalo" };

/** Trechos do dia em minutos (fuso de Lavras), o último até agora. */
function trechosDoDia(batidas: Batida[], agoraMin: number, estado: EstadoPonto): Trecho[] {
  const validas = batidasValidas(batidas);
  const trechos: Trecho[] = [];
  validas.forEach((b, i) => {
    if (b.tipo === "saida") return;
    const prox = validas[i + 1];
    const ate = prox ? minutoDoDia(prox.hora) : estado !== "fechado" ? agoraMin : null;
    if (ate === null) return;
    trechos.push({
      de: minutoDoDia(b.hora),
      ate: Math.max(ate, minutoDoDia(b.hora)),
      tipo: b.tipo === "intervalo_inicio" ? "intervalo" : "trabalho",
    });
  });
  return trechos;
}

export function HojePonto({
  batidas,
  estado,
  trabalhado,
  intervalo,
  agora,
  jornadaMin,
  ocupado,
  restaDesfazer,
}: {
  batidas: Batida[];
  estado: EstadoPonto;
  trabalhado: number;
  intervalo: number;
  agora: number;
  jornadaMin: number;
  ocupado: boolean;
  restaDesfazer: number;
}) {
  const agoraMin = minutoDoDia(agora);
  const validas = batidasValidas(batidas);
  const abriu = validas.length > 0;
  const falta = Math.max(0, jornadaMin - trabalhado);
  const extra = Math.max(0, trabalhado - jornadaMin);
  const trechos = trechosDoDia(batidas, agoraMin, estado);
  const correndo = estado !== "fechado";
  // Saída prevista: agora + o que falta (no intervalo, contando que volte agora).
  const saidaPrevista = correndo && falta > 0 ? agoraMin + falta : null;
  const { principal, outras } = acoesDoEstado(estado, intervalo, falta);

  // Escala da barra: pelo menos 7h–19h, esticando para caber o dia.
  const pontos = [7 * 60, 19 * 60, agoraMin];
  for (const t of trechos) pontos.push(t.de, t.ate);
  if (saidaPrevista !== null) pontos.push(saidaPrevista);
  const ini = Math.max(0, Math.floor((Math.min(...pontos) - 30) / 60) * 60);
  const fim = Math.min(24 * 60, Math.ceil((Math.max(...pontos) + 30) / 60) * 60);
  const pos = (m: number) => `${(((Math.min(Math.max(m, ini), fim) - ini) / (fim - ini)) * 100).toFixed(2)}%`;
  const larg = (de: number, ate: number) =>
    `${(((Math.min(ate, fim) - Math.max(de, ini)) / (fim - ini)) * 100).toFixed(2)}%`;
  const passo = fim - ini > 10 * 60 ? 120 : 60;
  const marcas: number[] = [];
  for (let m = Math.ceil(ini / passo) * passo; m <= fim; m += passo) marcas.push(m);

  const titulo =
    estado === "aberto"
      ? "Ponto aberto"
      : estado === "intervalo"
        ? "Em intervalo"
        : abriu
          ? "Ponto fechado"
          : "Você ainda não abriu o ponto hoje";

  let podeSair: { valor: string; nota: string };
  if (saidaPrevista !== null) {
    podeSair = {
      valor: formatarMinutoDoDia(saidaPrevista),
      nota:
        estado === "intervalo"
          ? "se voltar do intervalo agora"
          : intervalo === 0 && falta > 120
            ? "sem contar o intervalo"
            : "mantendo o ritmo de agora",
    };
  } else if (correndo) {
    podeSair = { valor: "Já pode", nota: "a jornada de hoje está completa" };
  } else if (!abriu) {
    podeSair = {
      valor: formatarMinutoDoDia(agoraMin + jornadaMin),
      nota: "se abrir agora, sem contar o intervalo",
    };
  } else if (falta > 0) {
    podeSair = { valor: "—", nota: "abra o ponto de novo para completar o dia" };
  } else {
    podeSair = { valor: "Dia completo", nota: "jornada de hoje cumprida" };
  }

  return (
    <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_15rem]">
      <div className="min-w-0 space-y-5">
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

        {/* Linha do tempo do dia */}
        <figure className="space-y-2" aria-label="Linha do tempo de hoje">
          <div className="relative h-11 rounded-lg bg-muted">
            {trechos.map((t, i) => (
              <div
                key={i}
                title={`${t.tipo === "trabalho" ? "Trabalhando" : "Intervalo"}: ${formatarMinutoDoDia(t.de)}–${formatarMinutoDoDia(t.ate)}`}
                className={cn(
                  "absolute inset-y-1.5 rounded-md",
                  t.tipo === "trabalho" ? "bg-primary" : "bg-muted-foreground/35",
                )}
                style={{ left: pos(t.de), width: larg(t.de, t.ate) }}
              />
            ))}
            {saidaPrevista !== null && (
              <div
                title={`Saída prevista: ${formatarMinutoDoDia(saidaPrevista)}`}
                className="absolute inset-y-1.5 rounded-md border-2 border-dashed border-primary/60"
                style={{ left: pos(agoraMin), width: larg(agoraMin, saidaPrevista) }}
              />
            )}
            <div
              className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
              style={{ left: pos(agoraMin) }}
              aria-hidden
            />
          </div>
          <div className="relative h-4 text-[0.6875rem] text-muted-foreground tabular-nums">
            {marcas.map((m) => (
              <span
                key={m}
                className="absolute -translate-x-1/2"
                style={{ left: pos(m) }}
              >
                {formatarMinutoDoDia(m).replace(":00", "h")}
              </span>
            ))}
          </div>
          <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm bg-primary" aria-hidden /> Trabalhado
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm bg-muted-foreground/35" aria-hidden /> Intervalo
            </span>
            {saidaPrevista !== null && (
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-4 rounded-sm border-2 border-dashed border-primary/60" aria-hidden />
                Até a saída prevista
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-0.5 rounded-full bg-foreground" aria-hidden /> Agora
            </span>
          </figcaption>
        </figure>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="lg" disabled={ocupado} onClick={() => void bater(principal.tipo)}>
            <principal.icone /> {principal.rotulo}
          </Button>
          {outras.map((a) => (
            <Button
              key={a.tipo}
              variant="outline"
              disabled={ocupado}
              onClick={() => void bater(a.tipo)}
            >
              <a.icone /> {a.rotulo}
            </Button>
          ))}
          {restaDesfazer > 0 && (
            <Button variant="ghost" disabled={ocupado} onClick={() => void desfazer()}>
              <Undo2 /> Desfazer ({restaDesfazer}s)
            </Button>
          )}
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-4 border-t pt-5 lg:grid-cols-1 lg:content-start lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
        <div>
          <dt className="text-xs text-muted-foreground">Trabalhado</dt>
          <dd className="text-2xl font-bold tabular-nums sm:text-3xl">
            {formatarDuracao(trabalhado)}
          </dd>
          {intervalo > 0 && (
            <dd className="text-xs text-muted-foreground">
              + {formatarDuracao(intervalo)} de intervalo
            </dd>
          )}
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">
            {extra > 0 ? "Além da jornada" : "Falta"}
          </dt>
          <dd
            className={cn(
              "text-2xl font-bold tabular-nums sm:text-3xl",
              extra > 0 && "text-emerald-700 dark:text-emerald-400",
            )}
          >
            {extra > 0 ? `+${formatarDuracao(extra)}` : formatarDuracao(falta)}
          </dd>
          <dd className="text-xs text-muted-foreground">
            de {formatarDuracao(jornadaMin)} hoje
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">
            {/^\d/.test(podeSair.valor) ? "Pode sair às" : "Saída"}
          </dt>
          <dd className="text-2xl font-bold tabular-nums sm:text-3xl">{podeSair.valor}</dd>
          <dd className="text-xs text-muted-foreground">{podeSair.nota}</dd>
        </div>
      </dl>
    </div>
  );
}
