import { supabaseBrowser } from "@/lib/supabase/client";
import { todasAsLinhas } from "@/lib/data/paginar";
import type { TipoBatidaRow } from "@/lib/supabase/types";

/**
 * Módulo Ponto (migration 0033). A hora de toda batida é a do banco:
 * o app só pede "bater" e lê de volta.
 */

export type TipoBatida = TipoBatidaRow;

export type Batida = {
  id: number;
  tipo: TipoBatida;
  hora: string;
  origem: "celular" | "computador" | "gestor";
  desfeitaEm: string | null;
};

export type DiaPonto = {
  /** O módulo está ligado para a secretaria da pessoa. */
  ligado: boolean;
  /** Hora do servidor na leitura. */
  agora: string;
  /** Dia de trabalho (AAAA-MM-DD, fuso de Lavras). */
  dia: string;
  batidas: Batida[];
};

export type EstadoPonto = "fechado" | "aberto" | "intervalo";

export const ROTULO_BATIDA: Record<TipoBatida, string> = {
  entrada: "Abriu o ponto",
  intervalo_inicio: "Saiu para o intervalo",
  intervalo_fim: "Voltou do intervalo",
  saida: "Fechou o ponto",
};

type DiaBruto = {
  ligado: boolean;
  agora: string;
  dia: string;
  batidas: {
    id: number;
    tipo: TipoBatida;
    hora: string;
    origem: Batida["origem"];
    desfeita_em: string | null;
  }[];
};

function falhou(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function carregarMeuDia(): Promise<DiaPonto> {
  const { data, error } = await supabaseBrowser().rpc("ponto_meu_dia");
  falhou(error);
  const d = data as DiaBruto;
  return {
    ligado: d.ligado,
    agora: d.agora,
    dia: d.dia,
    batidas: d.batidas.map((b) => ({
      id: b.id,
      tipo: b.tipo,
      hora: b.hora,
      origem: b.origem,
      desfeitaEm: b.desfeita_em,
    })),
  };
}

/** Celular ou computador, só pelo tipo de aparelho (nada de local). */
function origemDoAparelho(): "celular" | "computador" {
  if (typeof navigator === "undefined") return "computador";
  return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)
    ? "celular"
    : "computador";
}

export async function baterPonto(tipo: TipoBatida): Promise<void> {
  const { error } = await supabaseBrowser().rpc("bater_ponto", {
    tipo,
    origem: origemDoAparelho(),
  });
  falhou(error);
}

export async function desfazerBatida(): Promise<void> {
  const { error } = await supabaseBrowser().rpc("desfazer_batida");
  falhou(error);
}

/** Batidas que valem (sem as desfeitas), em ordem. */
export function batidasValidas(batidas: Batida[]): Batida[] {
  return batidas.filter((b) => !b.desfeitaEm);
}

export function estadoDoPonto(batidas: Batida[]): EstadoPonto {
  const ultima = batidasValidas(batidas).at(-1);
  if (!ultima || ultima.tipo === "saida") return "fechado";
  if (ultima.tipo === "intervalo_inicio") return "intervalo";
  return "aberto";
}

/**
 * Minutos trabalhados e em intervalo no dia, contando até `agora` o trecho
 * que ainda está correndo.
 */
export function totaisDoDia(
  batidas: Batida[],
  agora: number,
): { trabalhado: number; intervalo: number; desdeUltima: number } {
  let trabalhado = 0;
  let intervalo = 0;
  let inicio: number | null = null;
  let estado: EstadoPonto = "fechado";
  const validas = batidasValidas(batidas);
  for (const b of validas) {
    const t = new Date(b.hora).getTime();
    if (inicio !== null) {
      if (estado === "aberto") trabalhado += t - inicio;
      if (estado === "intervalo") intervalo += t - inicio;
    }
    estado =
      b.tipo === "saida"
        ? "fechado"
        : b.tipo === "intervalo_inicio"
          ? "intervalo"
          : "aberto";
    inicio = t;
  }
  if (inicio !== null) {
    if (estado === "aberto") trabalhado += agora - inicio;
    if (estado === "intervalo") intervalo += agora - inicio;
  }
  const ultima = validas.at(-1);
  const desdeUltima = ultima ? agora - new Date(ultima.hora).getTime() : 0;
  const min = (ms: number) => Math.max(0, Math.floor(ms / 60000));
  return {
    trabalhado: min(trabalhado),
    intervalo: min(intervalo),
    desdeUltima: min(desdeUltima),
  };
}

/** 192 → "3h12". */
export function formatarDuracao(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}h${String(m).padStart(2, "0")}`;
}

export function formatarHoraBatida(iso: string): string {
  return new Date(iso).toLocaleTimeString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// ---------------------------------------------------------------------
// Jornada e período (migration 0038)
// ---------------------------------------------------------------------

/** Jornada diária padrão, em minutos (quando o gestor não ajustou). */
export const JORNADA_PADRAO_MIN = 480;

export type Jornada = {
  /** Carga diária em minutos. */
  cargaMin: number;
  /** true = não há ajuste para a pessoa (vale o padrão de 8h). */
  padrao: boolean;
};

export type BatidaDoDia = Batida & { dia: string };

export type PeriodoPonto = {
  hoje: string;
  /** Primeiro dia em que a pessoa bateu ponto (antes disso não há falta). */
  primeiroDia: string | null;
  jornada: Jornada;
  batidas: BatidaDoDia[];
};

type PeriodoBruto = {
  hoje: string;
  primeiro_dia: string | null;
  jornada: { carga_min: number; padrao: boolean };
  batidas: (DiaBruto["batidas"][number] & { dia: string })[];
};

/** Jornada e batidas da pessoa logada entre duas datas (AAAA-MM-DD, até 62 dias). */
export async function carregarMeuPeriodo(de: string, ate: string): Promise<PeriodoPonto> {
  const { data, error } = await supabaseBrowser().rpc("ponto_meu_periodo", { de, ate });
  falhou(error);
  const d = data as PeriodoBruto;
  return {
    hoje: d.hoje,
    primeiroDia: d.primeiro_dia,
    jornada: { cargaMin: d.jornada.carga_min, padrao: d.jornada.padrao },
    batidas: d.batidas.map((b) => ({
      id: b.id,
      tipo: b.tipo,
      hora: b.hora,
      dia: b.dia,
      origem: b.origem,
      desfeitaEm: b.desfeita_em,
    })),
  };
}

/** Jornadas ajustadas (quem não aparece está no padrão). RLS filtra quem pode ver. */
export async function listarJornadas(): Promise<Map<string, number>> {
  const { data, error } = await todasAsLinhas((de, ate) =>
    supabaseBrowser()
      .from("ponto_jornadas")
      .select("profile_id, carga_min")
      .order("profile_id")
      .range(de, ate),
  );
  falhou(error);
  return new Map((data ?? []).map((r) => [r.profile_id, r.carga_min]));
}

/** Ajusta a jornada de alguém (null = volta ao padrão de 8h). */
export async function definirJornada(pessoa: string, cargaMin: number | null): Promise<void> {
  const { error } = await supabaseBrowser().rpc("ponto_definir_jornada", {
    pessoa,
    carga_min: cargaMin,
  });
  falhou(error);
}

// ---------------------------------------------------------------------
// Contas do dia, da semana e do mês (datas em AAAA-MM-DD)
// ---------------------------------------------------------------------

/** Soma dias a uma data AAAA-MM-DD. */
export function somarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 = domingo … 6 = sábado. */
export function diaDaSemana(dia: string): number {
  return new Date(`${dia}T12:00:00Z`).getUTCDay();
}

export function ehDiaUtil(dia: string): boolean {
  const s = diaDaSemana(dia);
  return s >= 1 && s <= 5;
}

/** Segunda-feira da semana do dia. */
export function inicioDaSemana(dia: string): string {
  const s = diaDaSemana(dia);
  return somarDias(dia, s === 0 ? -6 : 1 - s);
}

/** Primeiro e último dia do mês ("AAAA-MM"). */
export function limitesDoMes(mes: string): { de: string; ate: string } {
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { de: `${mes}-01`, ate: `${mes}-${String(ultimo).padStart(2, "0")}` };
}

export function somarMeses(mes: string, n: number): string {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

/** Minutos desde a meia-noite de Lavras. */
export function minutoDoDia(iso: string | number): number {
  const d = new Date(typeof iso === "number" ? iso : new Date(iso).getTime());
  // Lavras: UTC−3, sem horário de verão.
  return (((d.getUTCHours() - 3 + 24) % 24) * 60 + d.getUTCMinutes()) | 0;
}

/** 870 → "14:30". */
export function formatarMinutoDoDia(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** −45 → "−0h45"; 30 → "+0h30". */
export function formatarSaldo(min: number): string {
  if (min === 0) return "0h00";
  return `${min > 0 ? "+" : "−"}${formatarDuracao(Math.abs(min))}`;
}

export type SituacaoDia =
  | "ok"
  | "falta"
  | "aberto"
  | "hoje"
  | "futuro"
  | "folga"
  /** Dia útil antes de a pessoa começar a bater ponto. */
  | "antes";

export type ResumoDia = {
  dia: string;
  batidas: Batida[];
  /** Primeira entrada e última saída (ISO), se houver. */
  entrada: string | null;
  saida: string | null;
  trabalhado: number;
  intervalo: number;
  /** Diferença para a jornada (null = ainda não conta). */
  saldo: number | null;
  situacao: SituacaoDia;
};

/**
 * Resumo de um dia. `hoje` é o dia de trabalho do servidor; para hoje os
 * tempos contam até `agora` e o saldo só entra depois de fechar o ponto.
 */
export function resumirDia(
  dia: string,
  batidas: Batida[],
  jornadaMin: number,
  hoje: string,
  agora: number,
  /** Antes deste dia o ponto não valia para a pessoa: sem falta. */
  inicio: string | null = null,
): ResumoDia {
  const validas = batidasValidas(batidas);
  const util = ehDiaUtil(dia);
  const fechado = estadoDoPonto(batidas) === "fechado";
  const t = totaisDoDia(batidas, dia === hoje ? agora : fimDoTrecho(validas));
  const entrada = validas.find((b) => b.tipo === "entrada")?.hora ?? null;
  const ultima = validas.at(-1);
  const saida = ultima?.tipo === "saida" ? ultima.hora : null;
  let situacao: SituacaoDia;
  let saldo: number | null = null;
  if (dia > hoje) situacao = "futuro";
  else if (validas.length === 0) {
    const antes = !inicio || dia < inicio;
    situacao = dia === hoje ? "hoje" : !util ? "folga" : antes ? "antes" : "falta";
    if (situacao === "falta") saldo = -jornadaMin;
  } else if (!fechado) situacao = dia === hoje ? "hoje" : "aberto";
  else {
    situacao = dia === hoje ? "hoje" : util ? "ok" : "folga";
    saldo = t.trabalhado - (util ? jornadaMin : 0);
  }
  return {
    dia,
    batidas,
    entrada,
    saida,
    trabalhado: t.trabalhado,
    intervalo: t.intervalo,
    saldo,
    situacao,
  };
}

/** Dia que ficou aberto: conta só até a última batida (não inventa horas). */
function fimDoTrecho(validas: Batida[]): number {
  const ultima = validas.at(-1);
  return ultima ? new Date(ultima.hora).getTime() : 0;
}

/** Agrupa batidas por dia. */
export function porDia(batidas: BatidaDoDia[]): Map<string, Batida[]> {
  const m = new Map<string, Batida[]>();
  for (const b of batidas) {
    const lista = m.get(b.dia) ?? [];
    lista.push(b);
    m.set(b.dia, lista);
  }
  return m;
}
