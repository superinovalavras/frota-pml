/**
 * Regras das Consultas da Sala Mineira (docs/modulos/consultas.md), trazidas
 * da página antiga (sites/redesim-consulta/modelo.html) sem mudar o
 * comportamento: leitura de CEP e CNAE em qualquer formato, busca por
 * palavra sem acento e o veredito de zoneamento.
 */

export type Endereco = { cep: string; rua: string; zonas: string[] };
export type Atividade = { cod: string; desc: string; zonas: string[]; palavras: string[] };

export type Tabelas = {
  zonas: Record<string, string>;
  manuais: Set<string>;
  ceps: Map<string, Endereco>;
  cnaes: Map<string, Atividade>;
  /** Data dos dados de zoneamento (a mais nova entre Zona × CEP e Zona × CNAE). */
  versao: string;
  cadastros: { total: number; maior: number; versao: string };
  bases: Record<string, { dadosDe: string; atualizadoEm: string; linhas: number }>;
};

const PARADAS = new Set(["de", "da", "do", "das", "dos", "e", "a", "o", "em", "para", "com"]);
const MARCAS = /[̀-ͯ]/g;

/** Tira acentos e põe em minúsculas sem mudar o tamanho do texto. */
export function dobrar(s: string): string {
  let o = "";
  for (const ch of s) {
    const n = ch.normalize("NFD").replace(MARCAS, "").toLowerCase();
    o += n.length === 1 ? n : n[0] || " ";
  }
  return o;
}
export const palavras = (s: string) => dobrar(s).match(/[a-z0-9]+/g) ?? [];
export const soDigitos = (s: string) => String(s).replace(/\D/g, "");
export const temLetra = (s: string) => /[a-zA-ZÀ-ÿ]/.test(s);
export const fmtCep = (c: string) => `${c.slice(0, 5)}-${c.slice(5)}`;
export const numero = (n: number) => n.toLocaleString("pt-BR");
export const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);

/** "15/10/2026" a partir de "2026-10-15". */
export function dataBr(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split("-");
  return a && m && d ? `${d}/${m}/${a}` : iso;
}

/**
 * CNAE no formato do SINAL: 62023-00/00 = os 7 dígitos da subclasse e mais
 * 2 no fim. Guarda os 2 do fim quando vierem do SINAL; sem eles, mostra /00.
 */
export function fmtCnae(c: string, sufixos: Record<string, string> = {}): string {
  return `${c.slice(0, 5)}-${c.slice(5, 7)}/${sufixos[c] || "00"}`;
}

/** 7 dígitos (IBGE) ou 9 (SINAL); 6 e 8 são os mesmos sem o zero da frente. */
export function lerCodigo(d: string): { cod: string; suf: string } | null {
  if (d.length === 6 || d.length === 7) return { cod: d.padStart(7, "0"), suf: "" };
  if (d.length === 8 || d.length === 9) {
    const n = d.padStart(9, "0");
    return { cod: n.slice(0, 7), suf: n.slice(7) };
  }
  return null;
}

export function juntar(lista: string[], ultimo = "e"): string {
  if (lista.length <= 1) return lista.join("");
  return `${lista.slice(0, -1).join(", ")} ${ultimo} ${lista[lista.length - 1]}`;
}

export const descDe = (a: Atividade) =>
  a.desc || "Sem descrição: código fora da lista oficial do IBGE";

export function zonaLonga(t: Tabelas, z: string): string {
  return t.zonas[z] ? `${z} (${t.zonas[z]})` : z;
}

/** Monta as tabelas a partir da resposta de consultas_tabelas(). */
export function montarTabelas(bruto: {
  zonas: Record<string, string>;
  manuais: string[];
  ceps: [string, string, string[]][];
  cnaes: [string, string, string[]][];
  bases: Record<string, { dados_de: string; atualizado_em: string; linhas: number }>;
  cadastros: { total: number; maior: number };
}): Tabelas {
  const bases: Tabelas["bases"] = {};
  for (const [k, v] of Object.entries(bruto.bases ?? {})) {
    bases[k] = { dadosDe: v.dados_de, atualizadoEm: v.atualizado_em, linhas: v.linhas };
  }
  const datas = ["zona_cep", "zona_cnae"].map((b) => bases[b]?.dadosDe).filter(Boolean) as string[];
  return {
    zonas: bruto.zonas ?? {},
    manuais: new Set(bruto.manuais ?? []),
    ceps: new Map((bruto.ceps ?? []).map(([cep, rua, zonas]) => [cep, { cep, rua, zonas }])),
    cnaes: new Map(
      (bruto.cnaes ?? []).map(([cod, desc, zonas]) => [
        cod,
        { cod, desc, zonas, palavras: palavras(desc) },
      ]),
    ),
    versao: datas.length ? dataBr(datas.sort().at(-1)!) : "",
    cadastros: {
      total: bruto.cadastros?.total ?? 0,
      maior: bruto.cadastros?.maior ?? 0,
      versao: bases.cadastro_cep ? dataBr(bases.cadastro_cep.dadosDe) : "",
    },
    bases,
  };
}

/* ===== CEP ===== */

/** Acha o CEP com ou sem ponto, traço ou espaço. */
const CEP_NO_TEXTO = /(?:^|\D)(\d{2})\.?(\d{3})[-\s.]?(\d{3})(?!\d)/;

/**
 * Lê o CEP digitado. `final` = a pessoa terminou de digitar (Enter ou saiu
 * do campo); só aí avisa CEP incompleto.
 */
export function lerCep(
  t: Tabelas,
  texto: string,
  final: boolean,
): { end: Endereco | null; erro: string } {
  const q = texto.trim();
  if (!q) return { end: null, erro: "" };
  const m = q.match(CEP_NO_TEXTO);
  const dig = soDigitos(q);
  if (m) {
    const cep = m[1] + m[2] + m[3];
    const end = t.ceps.get(cep) ?? null;
    if (end) return { end, erro: "" };
    // Lavras vai de 37200-000 a 37209-999 (372xx também é Itumirim, Ingaí, Ijaci)
    return {
      end: null,
      erro: cep.startsWith("3720")
        ? `O CEP ${fmtCep(cep)} não está na tabela de zoneamento. Confira os números.`
        : `O CEP ${fmtCep(cep)} não é de Lavras. Os CEPs da cidade vão de 37200-000 a 37209-999.`,
    };
  }
  if (temLetra(q)) return { end: null, erro: "Digite só o CEP, com ou sem ponto e traço." };
  if (dig.length > 8) return { end: null, erro: "Esse número tem mais de 8 dígitos. Confira o CEP." };
  if (final) {
    const f = 8 - dig.length;
    return { end: null, erro: `O CEP tem 8 números. ${f === 1 ? "Falta 1" : `Faltam ${f}`}.` };
  }
  return { end: null, erro: "" };
}

/** Põe o traço do CEP enquanto a pessoa digita (37200001 vira 37200-001). */
export function mascararCep(v: string): string {
  if (temLetra(v)) return v;
  const d = soDigitos(v);
  if (d.length > 8) return v;
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

/* ===== Busca de CNAE ===== */

const termos = (q: string) => palavras(q).filter((t) => !PARADAS.has(t));

/** Pontuação (0 = não serve). Números soltos que não batem com nada são ignorados. */
function pontuar(ts: string[], ps: string[]): number {
  let total = 0;
  for (const t of ts) {
    let melhor = 0;
    for (const p of ps) {
      if (p === t) {
        melhor = 3;
        break;
      }
      if (p.startsWith(t)) melhor = 2;
    }
    if (!melhor && /^\d+$/.test(t)) continue;
    if (!melhor) return 0;
    total += melhor;
  }
  return total;
}

/** Pedaços do texto que bateram com a busca, para destacar. */
export function trechos(texto: string, ts: string[]): { t: string; forte: boolean }[] {
  if (!ts.length) return [{ t: texto, forte: false }];
  const d = dobrar(texto);
  const marcas = new Array<boolean>(texto.length).fill(false);
  const re = /[a-z0-9]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(d))) {
    for (const t of ts) {
      if (m[0].startsWith(t)) for (let i = 0; i < t.length; i++) marcas[m.index + i] = true;
    }
  }
  const partes: { t: string; forte: boolean }[] = [];
  for (let i = 0; i < texto.length; i++) {
    const ult = partes.at(-1);
    if (ult && ult.forte === marcas[i]) ult.t += texto[i];
    else partes.push({ t: texto[i], forte: marcas[i] });
  }
  return partes;
}

export type Sugestoes = { itens: Atividade[]; termos: string[]; nota: string; vazio: string };

export function sugestoesCnae(t: Tabelas, q: string): Sugestoes {
  const dig = soDigitos(q);
  if (!temLetra(q)) {
    if (dig.length < 2) return { itens: [], termos: [], nota: "", vazio: "" };
    const base = dig.slice(0, 7); // no formato do SINAL, os 2 dígitos do fim não mudam a atividade
    const achados = [...t.cnaes.values()].filter(
      (c) => c.cod.startsWith(base) || (base.length < 7 && c.cod.startsWith(`0${base}`)),
    );
    return {
      itens: achados.slice(0, 40),
      termos: [],
      nota:
        achados.length > 40
          ? `${numero(achados.length)} CNAEs começam com ${dig}. Continue digitando.`
          : "",
      vazio: `Nenhum CNAE começa com ${dig}. Confira os números.`,
    };
  }
  const ts = termos(q);
  if (!ts.length) return { itens: [], termos: [], nota: "", vazio: "" };
  const achados: [number, Atividade][] = [];
  for (const c of t.cnaes.values()) {
    const p = pontuar(ts, c.palavras);
    if (p) achados.push([p, c]);
  }
  achados.sort((a, b) => b[0] - a[0] || a[1].desc.length - b[1].desc.length);
  return {
    itens: achados.slice(0, 40).map(([, c]) => c),
    termos: ts,
    nota:
      achados.length > 40
        ? `${numero(achados.length)} atividades encontradas. Digite mais palavras para filtrar.`
        : "",
    vazio:
      "Nenhuma atividade com essas palavras. As descrições seguem o texto oficial do IBGE: tente um sinônimo ou só o começo da palavra.",
  };
}

/** Acha todos os códigos num texto colado: 62023-00/00, 6202-3/00, 62.02-3-00, 6202300, 111301… */
export function extrairCodigos(t: Tabelas, texto: string) {
  const validos: string[] = [];
  const invalidos: string[] = [];
  const classes: string[] = [];
  const sufixos: Record<string, string> = {};
  for (const bruto of texto.match(/\d[\d.\-/]*\d|\d/g) ?? []) {
    const d = soDigitos(bruto);
    if (d.length < 5) continue;
    const lido = lerCodigo(d);
    if (lido) {
      if (!t.cnaes.has(lido.cod)) {
        invalidos.push(bruto.trim());
        continue;
      }
      validos.push(lido.cod);
      if (lido.suf) sufixos[lido.cod] = lido.suf;
    } else if (d.length === 5) {
      const subs = [...t.cnaes.values()].filter((c) => c.cod.startsWith(d));
      if (subs.length === 1) validos.push(subs[0].cod);
      else if (subs.length) classes.push(d);
      else invalidos.push(d);
    } else invalidos.push(bruto.trim());
  }
  return { validos, invalidos, classes, sufixos };
}

/** Texto colado tem algum código de CNAE (5 dígitos ou mais)? */
export const temCodigo = (texto: string) =>
  (texto.match(/\d[\d.\-/]*\d/g) ?? []).some((b) => soDigitos(b).length >= 5);

/* ===== Veredito ===== */

export type Status = { a: Atividade; aqui: string[]; ok: boolean | null };
export type Avaliacao = {
  tipo: "sim" | "nao" | "manual";
  status: Status[];
  barradas: Status[];
  semRegra: Status[];
};

/**
 * Regra da Sala Mineira: quando o CEP passa por mais de uma zona, não dá
 * para saber só pelo CEP em qual delas fica o imóvel. Basta a atividade ser
 * permitida em pelo menos uma zona do CEP para deferir.
 */
export function avaliar(end: Endereco, ativs: Atividade[]): Avaliacao {
  const status = ativs.map((a) => {
    const aqui = end.zonas.filter((z) => a.zonas.includes(z));
    return { a, aqui, ok: a.zonas.length ? aqui.length > 0 : null }; // null = fora da tabela
  });
  const barradas = status.filter((s) => s.ok === false);
  const semRegra = status.filter((s) => s.ok === null);
  const tipo = barradas.length ? "nao" : semRegra.length ? "manual" : "sim";
  return { tipo, status, barradas, semRegra };
}

export function textoVeredito(
  t: Tabelas,
  end: Endereco,
  ativs: Atividade[],
  r: Avaliacao,
  sufixos: Record<string, string>,
): { titulo: string; linhas: string[] } {
  const z = end.zonas;
  const n = ativs.length;
  const f = (c: string) => fmtCnae(c, sufixos);
  if (r.tipo === "sim") {
    return {
      titulo: "Pode deferir",
      linhas: [
        z.length === 1
          ? `${n === 1 ? "A atividade é permitida" : `As ${n} atividades são permitidas`} na zona deste CEP (${zonaLonga(t, z[0])}).`
          : `Este CEP passa por ${z.length} zonas (${juntar(z)}) e ${n === 1 ? "a atividade é permitida" : "cada atividade é permitida"} em pelo menos uma delas.`,
      ],
    };
  }
  if (r.tipo === "nao") {
    const b = r.barradas.map((s) => f(s.a.cod));
    const linhas = [
      `${b.length === 1 ? "A atividade" : "As atividades"} ${juntar(b)} ${b.length === 1 ? "não é permitida" : "não são permitidas"} ${z.length === 1 ? `na zona deste CEP (${z[0]})` : `em nenhuma das zonas deste CEP (${juntar(z)})`}.`,
    ];
    const livres = r.status.length - r.barradas.length - r.semRegra.length;
    if (livres) {
      linhas.push(
        `${livres === 1 ? "A outra atividade está liberada" : `As outras ${livres} atividades estão liberadas`}: sem ${b.length === 1 ? "essa" : "essas"}, o pedido poderia ser deferido.`,
      );
    }
    return { titulo: "Não pode deferir", linhas };
  }
  const s = r.semRegra.map((x) => f(x.a.cod));
  const livres = r.status.length - s.length;
  const linhas = [
    `${s.length === 1 ? "A atividade" : "As atividades"} ${juntar(s)} ${s.length === 1 ? "não está" : "não estão"} na tabela de zoneamento, então a consulta não consegue responder por ${s.length === 1 ? "ela" : "elas"}.`,
  ];
  if (livres) {
    linhas.push(
      livres === 1 ? "A outra atividade está liberada." : `As outras ${livres} atividades estão liberadas.`,
    );
  }
  return { titulo: "Peça orientação antes de decidir", linhas };
}

/** Resumo para copiar e colar no processo. */
export function resumo(
  t: Tabelas,
  end: Endereco,
  r: Avaliacao,
  v: { titulo: string; linhas: string[] },
  sufixos: Record<string, string>,
): string {
  const agora = new Date();
  const linhas = [
    "CONSULTA DE ZONEAMENTO · LAVRAS/MG",
    `CEP ${fmtCep(end.cep)}${end.rua ? ` (${end.rua})` : ""} · ${plural(end.zonas.length, "zona", "zonas")} ${juntar(end.zonas)}`,
    "",
    `Resultado: ${v.titulo.toUpperCase()}`,
    ...v.linhas,
    "",
    "Atividades:",
  ];
  for (const s of r.status) {
    const st =
      s.ok === null
        ? "fora da tabela de zoneamento"
        : s.ok
          ? `permitida (${s.aqui.join(", ")})`
          : "não permitida neste CEP";
    linhas.push(`- ${fmtCnae(s.a.cod, sufixos)} ${descDe(s.a)}: ${st}`);
  }
  linhas.push(
    "",
    `Fonte: planilhas Zona × CEP e Zona × CNAE do Redesim + Livre (dados de ${t.versao}). Consulta em ${agora.toLocaleDateString("pt-BR")} às ${agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.`,
  );
  return linhas.join("\n");
}

/* ===== Cadastro imobiliário ===== */

/** Números de cadastro num texto (vários, separados por espaço, vírgula ou ;). */
export function lerCadastros(q: string): { numeros: string[]; erro: string } {
  if (temLetra(q)) return { numeros: [], erro: "Digite só o número do cadastro, sem letras." };
  const vistos = new Set<string>();
  for (const tok of q.trim().split(/[\s,;]+/)) {
    const d = soDigitos(tok).replace(/^0+/, "");
    if (d) vistos.add(d);
  }
  return { numeros: [...vistos], erro: "" };
}
