/**
 * Regras e textos do módulo Sprint (docs/modulos/sprint.md). Sem acesso ao
 * banco: datas, colunas, prioridades e a situação de cada tarefa.
 * Datas sempre como texto AAAA-MM-DD, no dia de Lavras.
 */

export type PapelColuna = "ideias" | "normal" | "entregue";

export type Coluna = { id: string; nome: string; cor: CorSprint; papel: PapelColuna };
export type TipoAtividade = { id: string; nome: string; cor: CorSprint; secao?: string };
/** Frente de trabalho. A primeira da lista da sprint é a padrão. */
export type Frente = { id: string; nome: string; cor: CorSprint };

export type Prioridade = "urgente" | "alta" | "media" | "baixa" | "irrelevante";

export type Tarefa = {
  id: string;
  sprint_id: string;
  titulo: string;
  coluna: string;
  prioridade: Prioridade | null;
  tipo: string | null;
  frente: string | null;
  responsaveis: string[];
  inicio: string | null;
  fim: string | null;
  concluido_em: string | null;
  no_historico: boolean;
  obs: string | null;
  conteudo: string | null;
  criada_por: string | null;
  criada_em: string;
  atualizada_por: string | null;
  atualizada_em: string;
};

export type Sprint = {
  id: string;
  nome: string;
  secretaria_id: string;
  superintendencia_id: string | null;
  colunas: Coluna[];
  tipos: TipoAtividade[];
  frentes: Frente[];
  arquivada_em: string | null;
  criada_por: string | null;
  criada_em: string;
};

export type Semana = { id: string; inicio: string; fim: string; aberta_por: string | null; aberta_em: string };

export type PessoaSprint = {
  id: string;
  nome: string;
  cargo: string | null;
  foto_url: string | null;
  unidade: string | null;
  participa: boolean;
  gestor: boolean;
  abre_semana: boolean;
};

// ---------------------------------------------------------------------
// Cores (nomes guardados no banco; as classes ficam aqui, literais, para
// o Tailwind achar). Ponto = bolinha da coluna; etiqueta = fundo suave.
// ---------------------------------------------------------------------
export const CORES = ["cinza", "azul", "roxo", "rosa", "vermelho", "laranja", "amarelo", "verde"] as const;
export type CorSprint = (typeof CORES)[number];

export const NOME_COR: Record<CorSprint, string> = {
  cinza: "Cinza",
  azul: "Azul",
  roxo: "Roxo",
  rosa: "Rosa",
  vermelho: "Vermelho",
  laranja: "Laranja",
  amarelo: "Amarelo",
  verde: "Verde",
};

export const CLASSE_COR: Record<CorSprint, { ponto: string; etiqueta: string; barra: string }> = {
  cinza: { ponto: "bg-slate-400", etiqueta: "bg-slate-500/10 text-slate-700 dark:text-slate-300", barra: "bg-slate-400" },
  azul: { ponto: "bg-primary", etiqueta: "bg-primary/10 text-primary", barra: "bg-primary" },
  roxo: { ponto: "bg-violet-500", etiqueta: "bg-violet-500/10 text-violet-700 dark:text-violet-300", barra: "bg-violet-500" },
  rosa: { ponto: "bg-pink-500", etiqueta: "bg-pink-500/10 text-pink-700 dark:text-pink-300", barra: "bg-pink-500" },
  vermelho: { ponto: "bg-red-500", etiqueta: "bg-red-500/10 text-red-700 dark:text-red-300", barra: "bg-red-500" },
  laranja: { ponto: "bg-orange-500", etiqueta: "bg-orange-500/10 text-orange-700 dark:text-orange-300", barra: "bg-orange-500" },
  amarelo: { ponto: "bg-amber-400", etiqueta: "bg-amber-400/15 text-amber-800 dark:text-amber-300", barra: "bg-amber-400" },
  verde: { ponto: "bg-emerald-500", etiqueta: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300", barra: "bg-emerald-500" },
};

export const corValida = (c: unknown): CorSprint =>
  (CORES as readonly string[]).includes(c as string) ? (c as CorSprint) : "cinza";

// ---------------------------------------------------------------------
// Modelos de colunas (passo 1 do Criar sprint)
// ---------------------------------------------------------------------
export const MODELO_SIMPLES: Coluna[] = [
  { id: "afazer", nome: "A fazer", cor: "vermelho", papel: "normal" },
  { id: "fazendo", nome: "Fazendo", cor: "azul", papel: "normal" },
  { id: "pronto", nome: "Pronto", cor: "verde", papel: "entregue" },
];

export const MODELO_COMPLETO: Coluna[] = [
  { id: "backlog", nome: "Backlog", cor: "cinza", papel: "ideias" },
  { id: "rotinas", nome: "Rotinas", cor: "laranja", papel: "normal" },
  { id: "afazer", nome: "A fazer", cor: "vermelho", papel: "normal" },
  { id: "agarrado", nome: "Agarrado", cor: "laranja", papel: "normal" },
  { id: "andamento", nome: "Em andamento", cor: "azul", papel: "normal" },
  { id: "revisao", nome: "Revisão", cor: "roxo", papel: "normal" },
  { id: "concluido", nome: "Concluído", cor: "verde", papel: "entregue" },
];

/** Coluna em que a tarefa nova cai: "A fazer", se houver; senão a primeira normal. */
export function colunaInicial(colunas: Coluna[]): string {
  return (
    colunas.find((c) => normalizar(c.nome) === "a fazer")?.id ??
    colunas.find((c) => c.papel === "normal")?.id ??
    colunas[0]?.id ??
    ""
  );
}

export const colunaEntregue = (colunas: Coluna[]) => colunas.find((c) => c.papel === "entregue");
export const papelDe = (colunas: Coluna[], id: string): PapelColuna | undefined =>
  colunas.find((c) => c.id === id)?.papel;

/** Id novo para coluna ou tipo, a partir do nome (sem repetir os que já há). */
export function novoIdDe(nome: string, usados: string[]): string {
  const base = normalizar(nome).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "item";
  let id = base;
  for (let i = 2; usados.includes(id); i++) id = `${base}-${i}`;
  return id;
}

// ---------------------------------------------------------------------
// Prioridade
// ---------------------------------------------------------------------
export const PRIORIDADES: Prioridade[] = ["urgente", "alta", "media", "baixa", "irrelevante"];
export const NOME_PRIORIDADE: Record<Prioridade, string> = {
  urgente: "Urgente",
  alta: "Alta",
  media: "Média",
  baixa: "Baixa",
  irrelevante: "Irrelevante",
};
export const COR_PRIORIDADE: Record<Prioridade, CorSprint> = {
  urgente: "vermelho",
  alta: "laranja",
  media: "amarelo",
  baixa: "azul",
  irrelevante: "cinza",
};
const PESO: Record<Prioridade, number> = { urgente: 0, alta: 1, media: 2, baixa: 3, irrelevante: 4 };
export const pesoPrioridade = (p: Prioridade | null) => (p ? PESO[p] : 9);

// ---------------------------------------------------------------------
// Datas
// ---------------------------------------------------------------------
export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** Hoje em Lavras (UTC−3, sem horário de verão). */
export function hoje(): string {
  return new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
}
export function somaDias(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const difDias = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
export const diaSemana = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();
export const segundaDe = (iso: string) => somaDias(iso, -((diaSemana(iso) + 6) % 7));
/** A próxima segunda (depois de hoje). */
export const proximaSegunda = (iso: string) => somaDias(segundaDe(iso), 7);

export const curta = (iso?: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");
export const dataBR = (iso?: string | null) =>
  iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "";
export const longa = (iso?: string | null) =>
  iso ? `${+iso.slice(8, 10)} de ${MESES[+iso.slice(5, 7) - 1]} de ${iso.slice(0, 4)}` : "";
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export const nomeDia = (iso: string) => DIAS[diaSemana(iso)];

export function intervaloTexto(a: string, b: string): string {
  const da = +a.slice(8, 10), db = +b.slice(8, 10), ma = +a.slice(5, 7), mb = +b.slice(5, 7);
  if (a.slice(0, 4) !== b.slice(0, 4)) return `${longa(a)} a ${longa(b)}`;
  return ma === mb ? `${da} a ${db} de ${MESES[mb - 1]}` : `${da} de ${MESES[ma - 1]} a ${db} de ${MESES[mb - 1]}`;
}

/** "dia 3 de 6", ou o que falta / já passou. */
export function andamentoSemana(w: { inicio: string; fim: string }, h = hoje()): string {
  const total = difDias(w.inicio, w.fim) + 1;
  if (h < w.inicio) return `começa em ${difDias(h, w.inicio)} dia${difDias(h, w.inicio) === 1 ? "" : "s"}`;
  if (h > w.fim) return "já terminou";
  return `dia ${difDias(w.inicio, h) + 1} de ${total}`;
}

// ---------------------------------------------------------------------
// Situação da tarefa
// ---------------------------------------------------------------------
export const fechada = (t: Pick<Tarefa, "coluna" | "no_historico">, colunas: Coluna[]) =>
  t.no_historico || papelDe(colunas, t.coluna) === "entregue";

export type SituacaoPrazo = "" | "atrasada" | "perto";
export function situacaoPrazo(t: Tarefa, colunas: Coluna[], h = hoje()): SituacaoPrazo {
  if (!t.fim || fechada(t, colunas) || papelDe(colunas, t.coluna) === "ideias") return "";
  const d = difDias(h, t.fim);
  return d < 0 ? "atrasada" : d <= 3 ? "perto" : "";
}

/** Parada há 7 dias ou mais numa coluna de trabalho (não ideias, não entregue). */
export function parada(t: Tarefa, colunas: Coluna[], h = hoje()): boolean {
  return (
    !t.no_historico &&
    papelDe(colunas, t.coluna) === "normal" &&
    difDias(t.atualizada_em.slice(0, 10), h) >= 7
  );
}

export const dataCurtaTarefa = (t: Pick<Tarefa, "inicio" | "fim">) =>
  t.inicio && t.fim && t.inicio !== t.fim ? `${curta(t.inicio)} → ${curta(t.fim)}` : curta(t.fim || t.inicio);

export const porPrazo = (a: Tarefa, b: Tarefa) =>
  (a.fim ?? "9") < (b.fim ?? "9") ? -1 : (a.fim ?? "9") > (b.fim ?? "9") ? 1 : pesoPrioridade(a.prioridade) - pesoPrioridade(b.prioridade);

// ---------------------------------------------------------------------
// Texto
// ---------------------------------------------------------------------
export const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export const iniciais = (n: string) =>
  n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

/** Primeiro nome + último (para caber nos cartões). */
export function nomeCurto(n: string): string {
  const p = n.split(/\s+/).filter(Boolean);
  return p.length <= 2 ? p.join(" ") : `${p[0]} ${p[p.length - 1]}`;
}

/** Tira a marcação (negrito, links) para a planilha e as buscas. */
export const textoSimples = (s?: string | null) =>
  String(s ?? "")
    .replace(/[#*`>]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
