import { supabaseBrowser } from "@/lib/supabase/client";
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
