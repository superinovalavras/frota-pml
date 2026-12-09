/**
 * Leitura das planilhas novas (Atualizar dados), trazida da página antiga:
 * lê .xlsx (sem biblioteca) ou CSV, reconhece cada planilha pelo conteúdo
 * das colunas e compara com os dados atuais antes de trocar.
 */
import {
  fmtCep,
  fmtCnae,
  juntar,
  lerCodigo,
  numero,
  soDigitos,
  type Tabelas,
} from "@/lib/consultas/regras";
import type { BaseConsultas } from "@/lib/data/consultas";

type Linhas = string[][];

/* ===== Arquivos ===== */

// O .xlsx é um zip de XMLs.
function abrirZip(buf: ArrayBuffer) {
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  const dec = new TextDecoder();
  let fim = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      fim = i;
      break;
    }
  }
  if (fim < 0) throw new Error("o arquivo está corrompido ou não é uma planilha.");
  const itens: Record<string, { metodo: number; tam: number; local: number }> = {};
  let p = dv.getUint32(fim + 16, true);
  for (let k = dv.getUint16(fim + 10, true); k > 0 && dv.getUint32(p, true) === 0x02014b50; k--) {
    const n = dv.getUint16(p + 28, true);
    const extra = dv.getUint16(p + 30, true);
    const coment = dv.getUint16(p + 32, true);
    itens[dec.decode(u8.subarray(p + 46, p + 46 + n))] = {
      metodo: dv.getUint16(p + 10, true),
      tam: dv.getUint32(p + 20, true),
      local: dv.getUint32(p + 42, true),
    };
    p += 46 + n + extra + coment;
  }
  return {
    async texto(nome: string): Promise<string | null> {
      const it = itens[nome];
      if (!it) return null;
      const ini = it.local + 30 + dv.getUint16(it.local + 26, true) + dv.getUint16(it.local + 28, true);
      const dados = u8.slice(ini, ini + it.tam);
      if (it.metodo === 0) return dec.decode(dados);
      if (it.metodo !== 8) {
        throw new Error("o arquivo usa uma compressão que a tela não lê. Salve de novo como .xlsx ou CSV.");
      }
      return new Response(
        new Blob([dados]).stream().pipeThrough(new DecompressionStream("deflate-raw")),
      ).text();
    },
  };
}

function colunaDe(ref: string | null): number {
  const m = /^[A-Z]+/.exec(ref || "");
  if (!m) return -1;
  let n = 0;
  for (const ch of m[0]) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

async function lerXlsx(buf: ArrayBuffer): Promise<{ aba: string; linhas: Linhas }[]> {
  const zip = abrirZip(buf);
  const xml = (t: string) => new DOMParser().parseFromString(t, "application/xml");
  const tags = (no: Document | Element, nome: string) => [...no.getElementsByTagNameNS("*", nome)];
  const livro = await zip.texto("xl/workbook.xml");
  if (!livro) throw new Error("não parece uma planilha do Excel. Salve como .xlsx ou exporte em CSV.");
  const rels: Record<string, string> = {};
  const relsTxt = await zip.texto("xl/_rels/workbook.xml.rels");
  if (relsTxt) {
    for (const r of tags(xml(relsTxt), "Relationship")) rels[r.getAttribute("Id")!] = r.getAttribute("Target")!;
  }
  const textos: string[] = [];
  const ssTxt = await zip.texto("xl/sharedStrings.xml");
  if (ssTxt) {
    for (const si of tags(xml(ssTxt), "si")) textos.push(tags(si, "t").map((t) => t.textContent).join(""));
  }
  const abas: { aba: string; linhas: Linhas }[] = [];
  for (const aba of tags(xml(livro), "sheet")) {
    const rid =
      aba.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") ||
      aba.getAttribute("r:id");
    let alvo = rid ? rels[rid] : undefined;
    if (!alvo) continue;
    alvo = alvo.startsWith("/") ? alvo.slice(1) : `xl/${alvo.replace(/^\.\//, "")}`;
    const txt = await zip.texto(alvo);
    if (!txt) continue;
    const linhas: Linhas = [];
    for (const row of tags(xml(txt), "row")) {
      const linha: string[] = [];
      for (const c of tags(row, "c")) {
        const col = colunaDe(c.getAttribute("r"));
        const tipo = c.getAttribute("t");
        const v = tags(c, "v")[0];
        let valor = v ? (v.textContent ?? "") : "";
        if (tipo === "s") valor = textos[+valor] || "";
        else if (tipo === "inlineStr") valor = tags(c, "t").map((t) => t.textContent).join("");
        else if (tipo !== "str" && /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(valor)) {
          const n = Number(valor); // 4711302.0 ou 3.7200001E7 viram 4711302 e 37200001
          if (Number.isInteger(n)) valor = String(n);
        }
        linha[col >= 0 ? col : linha.length] = valor;
      }
      const r = parseInt(row.getAttribute("r") ?? "", 10);
      linhas[r > 0 ? r - 1 : linhas.length] = Array.from(linha, (x) => x || "");
    }
    abas.push({ aba: aba.getAttribute("name") || "", linhas: Array.from(linhas, (l) => l || []) });
  }
  return abas;
}

function lerCsv(texto: string): Linhas {
  texto = texto.replace(/^﻿/, "");
  const primeira = texto.split(/\r?\n/, 1)[0];
  const sep = [";", ",", "\t"]
    .map((s) => [s, primeira.split(s).length] as const)
    .sort((a, b) => b[1] - a[1])[0][0];
  const linhas: Linhas = [];
  let linha: string[] = [];
  let campo = "";
  let aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c !== '"') campo += c;
      else if (texto[i + 1] === '"') {
        campo += '"';
        i++;
      } else aspas = false;
    } else if (c === '"') aspas = true;
    else if (c === sep) {
      linha.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      linha.push(campo);
      linhas.push(linha);
      linha = [];
      campo = "";
    } else campo += c;
  }
  if (campo || linha.length) {
    linha.push(campo);
    linhas.push(linha);
  }
  return linhas;
}

async function lerArquivo(f: File): Promise<{ aba: string; linhas: Linhas }[]> {
  const buf = await f.arrayBuffer();
  const u8 = new Uint8Array(buf);
  if (u8[0] === 0xd0 && u8[1] === 0xcf) {
    throw new Error("é do Excel antigo (.xls). Abra no Excel e salve como .xlsx, ou exporte em CSV.");
  }
  if (u8[0] === 0x50 && u8[1] === 0x4b) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("este navegador não abre .xlsx. Exporte a planilha em CSV ou use o Chrome/Edge atualizado.");
    }
    return lerXlsx(buf);
  }
  let texto: string;
  try {
    texto = new TextDecoder("utf-8", { fatal: true }).decode(u8);
  } catch {
    texto = new TextDecoder("windows-1252").decode(u8); // CSV salvo pelo Excel em português
  }
  return [{ aba: "", linhas: lerCsv(texto) }];
}

/* ===== Reconhecer a planilha pelo conteúdo das colunas ===== */

const RE_ZONA = /^Z[A-Z]{1,6}$/;
const ehZona = (v: string) => RE_ZONA.test(v.toUpperCase());
const ehCep = (v: string) => /^[\d.\-\s]+$/.test(v) && soDigitos(v).length === 8;
const ehCnae = (v: string) => {
  const n = soDigitos(v).length;
  return /^[\d.\-/\s]+$/.test(v) && ([6, 7, 9].includes(n) || (n === 8 && v.includes("/"))); // 8 sem barra seria CEP
};
const ehTexto = (v: string) => /[a-zA-ZÀ-ÿ]/.test(v);
const cheia = (l: string[]) => l.some((c) => c);

// Planilha com tudo numa coluna só ("ZMA;37200-001"): separa em colunas
function separarCelulas(linhas: Linhas): Linhas {
  const usadas = linhas.filter(cheia);
  const juntas = usadas.filter((l) => l.filter(Boolean).length === 1 && /[;\t,]/.test(l.find(Boolean)!));
  if (!usadas.length || juntas.length / usadas.length < 0.8) return linhas;
  return linhas.map((l) => {
    const c = l.find(Boolean);
    if (!c) return [];
    return c.split(c.includes(";") ? ";" : c.includes("\t") ? "\t" : ",").map((x) => x.trim());
  });
}

type Classificada =
  | { tipo: "cadastro"; linhas: Linhas; ccep: number; ccad: number }
  | { tipo: "cep"; linhas: Linhas; cz: number; ccep: number; crua: number }
  | { tipo: "cnae"; linhas: Linhas; cz: number; ccnae: number }
  | { tipo: "zonas"; linhas: Linhas; cz: number; cnome: number; cman: number };

function classificar(brutas: Linhas): Classificada | null {
  const linhas = separarCelulas(brutas.map((l) => Array.from(l, (c) => String(c ?? "").trim())));
  const ncol = linhas.reduce((m, l) => Math.max(m, l.length), 0);
  const cab = linhas.find(cheia) || [];
  // O cabeçalho fica fora da contagem (numa tabela pequena ele pesaria demais)
  const corpo = linhas.filter(cheia).length > 1 ? linhas.filter((l) => l !== cab) : linhas;
  type Col = { j: number; cheios: number; z: number; cep: number; cnae: number; txt: number; num: number; nz: number; unicas: number };
  const cols: Col[] = [];
  for (let j = 0; j < ncol; j++) {
    let cheios = 0, z = 0, cep = 0, cnae = 0, txt = 0, num = 0;
    const unicas = new Set<string>();
    for (const l of corpo) {
      const v = l[j] || "";
      if (!v) continue;
      cheios++;
      if (/^\d{1,6}$/.test(v)) num++;
      if (ehZona(v)) {
        z++;
        unicas.add(v.toUpperCase());
      } else if (ehCep(v)) cep++;
      else if (ehCnae(v)) cnae++;
      else if (ehTexto(v)) txt++;
    }
    const f = (n: number) => (cheios ? n / cheios : 0);
    cols.push({ j, cheios, z: f(z), cep: f(cep), cnae: f(cnae), txt: f(txt), num: f(num), nz: z, unicas: unicas.size });
  }
  type Chave = "z" | "cep" | "cnae" | "txt";
  const melhor = (k: Chave, fora: number) =>
    cols.filter((c) => c.j !== fora && c[k] >= 0.8).sort((a, b) => b[k] - a[k] || b.cheios - a.cheios)[0];
  const cz = melhor("z", -1);
  if (!cz) {
    // Sem zona: pode ser a Cadastros × CEP (número do cadastro imobiliário + CEP)
    const ccep = melhor("cep", -1);
    if (!ccep) return null;
    const nums = cols.filter((c) => c.j !== ccep.j && c.num >= 0.8);
    const ccad =
      nums.find((c) => /cadastro|inscri|im[oó]vel/i.test(cab[c.j] || "")) ||
      nums.sort((a, b) => b.cheios - a.cheios)[0];
    return ccad ? { tipo: "cadastro", linhas, ccep: ccep.j, ccad: ccad.j } : null;
  }
  const ccep = melhor("cep", cz.j);
  if (ccep) {
    const textos = cols.filter((c) => c.j !== cz.j && c.j !== ccep.j && c.txt >= 0.5);
    const crua =
      textos.find((c) => /logradouro|rua|endere/i.test(cab[c.j] || "")) ||
      textos.sort((a, b) => b.cheios - a.cheios)[0];
    return { tipo: "cep", linhas, cz: cz.j, ccep: ccep.j, crua: crua ? crua.j : -1 };
  }
  const ccnae = melhor("cnae", cz.j);
  if (ccnae) return { tipo: "cnae", linhas, cz: cz.j, ccnae: ccnae.j };
  const cnome = melhor("txt", cz.j);
  // Lista de nomes: cada zona aparece uma vez só (descarta tabelas como "zona × tipo de uso")
  if (cnome && cz.unicas >= 0.9 * cz.nz) {
    return { tipo: "zonas", linhas, cz: cz.j, cnome: cnome.j, cman: cab.findIndex((c) => /manual/i.test(c)) };
  }
  return null;
}

type Item =
  | { cad: number; cep: string }
  | { z: string; cep: string; rua: string }
  | { z: string; cnae: string }
  | { z: string; nome: string; manual: boolean };

type Extraida = { tipo: Classificada["tipo"]; itens: Item[]; ignoradas: number[]; temManual: boolean; origem: string };

function extrair(t: Classificada, origem: string): Extraida {
  const res: Extraida = { tipo: t.tipo, itens: [], ignoradas: [], temManual: t.tipo === "zonas" && t.cman >= 0, origem };
  let primeira = true;
  t.linhas.forEach((l, i) => {
    if (!cheia(l)) return;
    let item: Item | null = null;
    if (t.tipo === "cadastro") {
      const cad = soDigitos(l[t.ccad] || "").replace(/^0+/, "");
      const cep = soDigitos(l[t.ccep] || "");
      if (cad && cad.length <= 9 && cep.length === 8) item = { cad: +cad, cep };
    } else {
      const z = (l[t.cz] || "").toUpperCase();
      if (RE_ZONA.test(z)) {
        if (t.tipo === "cep") {
          const cep = soDigitos(l[t.ccep] || "");
          if (cep.length === 8) item = { z, cep, rua: t.crua >= 0 ? l[t.crua] || "" : "" };
        } else if (t.tipo === "cnae") {
          const lido = lerCodigo(soDigitos(l[t.ccnae] || ""));
          if (lido) item = { z, cnae: lido.cod };
        } else {
          item = {
            z,
            nome: l[t.cnome] || "",
            manual: t.cman >= 0 && /^(sim|s|x|1|true|verdadeiro)$/i.test(l[t.cman] || ""),
          };
        }
      }
    }
    if (item) res.itens.push(item);
    else if (!primeira) res.ignoradas.push(i + 1); // a primeira linha que não serve é o cabeçalho
    primeira = false;
  });
  return res;
}

/** Lê os arquivos enviados e separa o que foi reconhecido. */
export async function lerPlanilhas(arquivos: File[]) {
  const tabelas: Extraida[] = [];
  const naoReconhecidas: string[] = [];
  const erros: string[] = [];
  for (const f of arquivos) {
    try {
      for (const aba of await lerArquivo(f)) {
        if (!aba.linhas.some((l) => l.some((c) => String(c).trim()))) continue; // aba vazia
        const origem = aba.aba ? `${f.name} (aba ${aba.aba})` : f.name;
        const t = classificar(aba.linhas);
        if (t) tabelas.push(extrair(t, origem));
        else naoReconhecidas.push(origem);
      }
    } catch (err) {
      erros.push(`${f.name}: ${(err as Error).message}`);
    }
  }
  return { tabelas, naoReconhecidas, erros };
}

/* ===== Comparar com os dados atuais ===== */

export type Bloco = {
  titulo: string;
  origens: string[];
  resumo: string[];
  avisos: string[];
  mudancas: string[];
};

export type Troca = { base: BaseConsultas; linhas: (string | number | boolean)[][] };

const amostra = (lista: string[], n = 8) =>
  lista.slice(0, n).join(", ") + (lista.length > n ? ` e mais ${numero(lista.length - n)}` : "");
const avisoIgnoradas = (lista: string[], motivo: string) =>
  `${lista.length === 1 ? "1 linha ignorada" : `${numero(lista.length)} linhas ignoradas`} (${motivo}): ${amostra(lista)}.`;
function frasesMudanca(partes: [number, string, string][]) {
  const ditas = partes.filter(([n]) => n).map(([n, um, varios]) => (n === 1 ? um : `${numero(n)} ${varios}`));
  return ditas.length ? `Em relação aos dados atuais: ${juntar(ditas)}.` : "Nenhuma mudança em relação aos dados atuais.";
}

/**
 * Junta as planilhas reconhecidas, compara com os dados atuais e monta as
 * trocas (uma por base). `cadastrosAtuais` só é usado se veio a Cadastros × CEP.
 */
export function comparar(
  t: Tabelas,
  tabelas: Extraida[],
  cadastrosAtuais: Map<number, string> | null,
) {
  const grupo = (tipo: Extraida["tipo"]) => {
    const ts = tabelas.filter((x) => x.tipo === tipo);
    if (!ts.length) return null;
    return {
      origens: ts.map((x) => x.origem),
      itens: ts.flatMap((x) => x.itens),
      ignoradas: ts.flatMap((x) => x.ignoradas.map((n) => (ts.length > 1 ? `${x.origem}, linha ${n}` : `linha ${n}`))),
      temManual: ts.some((x) => x.temManual),
    };
  };
  const gc = grupo("cep");
  const gn = grupo("cnae");
  const gz = grupo("zonas");
  const gk = grupo("cadastro");
  const zonas: Record<string, string> = { ...t.zonas };
  let manuais = [...t.manuais];
  const blocos: Bloco[] = [];
  const trocas: Troca[] = [];
  let total = 0;

  if (gz) {
    const mud: string[] = [];
    for (const it of gz.itens as { z: string; nome: string; manual: boolean }[]) {
      if (it.nome && it.nome !== zonas[it.z]) mud.push(`${it.z}: ${zonas[it.z] ? `${zonas[it.z]} → ` : ""}${it.nome}`);
      if (it.nome) zonas[it.z] = it.nome;
      else if (!(it.z in zonas)) zonas[it.z] = "";
    }
    if (gz.temManual) {
      const novas = (gz.itens as { z: string; manual: boolean }[]).filter((i) => i.manual).map((i) => i.z);
      if ([...novas].sort().join() !== [...manuais].sort().join()) {
        mud.push(`Zonas de análise manual: ${novas.join(", ") || "nenhuma"}`);
      }
      manuais = novas;
    }
    total += mud.length;
    if (mud.length) {
      trocas.push({ base: "zonas", linhas: Object.entries(zonas).map(([z, nome]) => [z, nome, manuais.includes(z)]) });
    }
    blocos.push({
      titulo: "Nomes das zonas",
      origens: gz.origens,
      mudancas: mud,
      resumo: [
        `${numero(gz.itens.length)} zonas.`,
        mud.length
          ? `${numero(mud.length)} ${mud.length === 1 ? "mudança" : "mudanças"} em relação aos dados atuais.`
          : "Nenhuma mudança em relação aos dados atuais.",
      ],
      avisos: gz.ignoradas.length ? [avisoIgnoradas(gz.ignoradas, "sem código de zona")] : [],
    });
  }

  const semNome = new Set<string>();
  const ordem = () => Object.keys(zonas);
  const ordenar = (zs: string[]) => [...zs].sort((a, b) => ordem().indexOf(a) - ordem().indexOf(b));
  const chave = (zs: string[]) => [...zs].sort().join(",");
  const marcarSemNome = (zs: Iterable<string>) => {
    for (const z of zs) {
      if (!(z in zonas)) {
        zonas[z] = "";
        semNome.add(z);
      }
    }
  };

  if (gc) {
    const itens = gc.itens as { z: string; cep: string; rua: string }[];
    const m = new Map<string, { ruas: Set<string>; zonas: Set<string> }>();
    for (const it of itens) {
      let e = m.get(it.cep);
      if (!e) m.set(it.cep, (e = { ruas: new Set(), zonas: new Set() }));
      if (it.rua) e.ruas.add(it.rua);
      e.zonas.add(it.z);
    }
    for (const e of m.values()) marcarSemNome(e.zonas);
    const antes = new Map([...t.ceps.values()].map((c) => [c.cep, c.zonas]));
    const depois = new Map([...m].map(([cep, e]) => [cep, ordenar([...e.zonas])]));
    const novos: string[] = [];
    const sairam: string[] = [];
    const mudaram: string[] = [];
    for (const [cep, zs] of depois) {
      const v = antes.get(cep);
      if (!v) novos.push(`${fmtCep(cep)} (novo): ${zs.join(", ")}`);
      else if (chave(v) !== chave(zs)) mudaram.push(`${fmtCep(cep)}: ${v.join(", ")} → ${zs.join(", ")}`);
    }
    for (const [cep, v] of antes) if (!depois.has(cep)) sairam.push(`${fmtCep(cep)} (saiu da planilha): era ${v.join(", ")}`);
    const avisos: string[] = [];
    if (gc.ignoradas.length) avisos.push(avisoIgnoradas(gc.ignoradas, "sem CEP ou zona válidos"));
    const fora = [...depois.keys()].filter((c) => !c.startsWith("3720")).map(fmtCep);
    if (fora.length) {
      avisos.push(`${fora.length === 1 ? "1 CEP não é" : `${numero(fora.length)} CEPs não são`} de Lavras (fora de 37200-000 a 37209-999): ${amostra(fora)}.`);
    }
    if (depois.size < 0.7 * t.ceps.size) {
      avisos.push(`A planilha nova tem bem menos CEPs que a atual (${numero(depois.size)} contra ${numero(t.ceps.size)}). Confira se ela está completa antes de usar.`);
    }
    const n = novos.length + sairam.length + mudaram.length;
    total += n;
    // A rua só muda se a planilha nova trouxer; sem rua, fica a de antes.
    const linhas: Troca["linhas"] = [];
    for (const [cep, e] of m) {
      const ruas = e.ruas.size ? [...e.ruas] : (t.ceps.get(cep)?.rua.split(" / ").filter(Boolean) ?? [""]);
      for (const z of e.zonas) for (const rua of ruas.length ? ruas : [""]) linhas.push([z, cep, rua]);
    }
    if (n) trocas.push({ base: "zona_cep", linhas });
    blocos.push({
      titulo: "Zona × CEP",
      origens: gc.origens,
      mudancas: [...mudaram, ...novos, ...sairam],
      avisos,
      resumo: [
        `${numero(itens.length)} linhas, ${numero(depois.size)} CEPs.`,
        frasesMudanca([
          [mudaram.length, "1 CEP mudou de zona", "CEPs mudaram de zona"],
          [novos.length, "1 CEP novo", "CEPs novos"],
          [sairam.length, "1 CEP saiu", "CEPs saíram"],
        ]),
      ],
    });
  }

  if (gn) {
    const itens = gn.itens as { z: string; cnae: string }[];
    const m = new Map<string, Set<string>>();
    const pares = new Set<string>();
    for (const it of itens) {
      pares.add(`${it.z}|${it.cnae}`);
      let zs = m.get(it.cnae);
      if (!zs) m.set(it.cnae, (zs = new Set()));
      zs.add(it.z);
    }
    for (const zs of m.values()) marcarSemNome(zs);
    const antes = new Map([...t.cnaes.values()].filter((c) => c.zonas.length).map((c) => [c.cod, c.zonas]));
    const depois = new Map([...m].map(([c, zs]) => [c, ordenar([...zs])]));
    const mudaram: string[] = [];
    const ganharam: string[] = [];
    const perderam: string[] = [];
    for (const [c, zs] of depois) {
      const v = antes.get(c);
      if (!v) ganharam.push(`${fmtCnae(c)} (passou a ter regra): ${zs.join(", ")}`);
      else if (chave(v) !== chave(zs)) {
        const entrou = zs.filter((z) => !v.includes(z));
        const saiu = v.filter((z) => !zs.includes(z));
        mudaram.push(`${fmtCnae(c)}: ${[entrou.length ? `entrou ${entrou.join(", ")}` : "", saiu.length ? `saiu ${saiu.join(", ")}` : ""].filter(Boolean).join(" · ")}`);
      }
    }
    for (const [c, v] of antes) if (!depois.has(c)) perderam.push(`${fmtCnae(c)} (ficou sem nenhuma zona): era ${v.join(", ")}`);
    const avisos: string[] = [];
    if (gn.ignoradas.length) avisos.push(avisoIgnoradas(gn.ignoradas, "sem CNAE ou zona válidos"));
    const estranhos = [...depois.keys()].filter((c) => !t.cnaes.get(c)?.desc).map((c) => fmtCnae(c));
    if (estranhos.length) {
      avisos.push(`${estranhos.length === 1 ? "1 código não existe" : `${numero(estranhos.length)} códigos não existem`} na lista oficial de CNAEs. Confira se não é erro de digitação: ${amostra(estranhos)}.`);
    }
    const paresAntes = [...antes.values()].reduce((s, zs) => s + zs.length, 0);
    if (pares.size < 0.7 * paresAntes) {
      avisos.push(`A planilha nova tem bem menos combinações que a atual (${numero(pares.size)} contra ${numero(paresAntes)}). Confira se ela está completa antes de usar.`);
    }
    const n = mudaram.length + ganharam.length + perderam.length;
    total += n;
    if (n) trocas.push({ base: "zona_cnae", linhas: [...pares].map((p) => p.split("|")) });
    blocos.push({
      titulo: "Zona × CNAE",
      origens: gn.origens,
      mudancas: [...mudaram, ...ganharam, ...perderam],
      avisos,
      resumo: [
        `${numero(pares.size)} combinações, ${numero(depois.size)} CNAEs com regra.`,
        frasesMudanca([
          [mudaram.length, "1 CNAE mudou de zonas", "CNAEs mudaram de zonas"],
          [ganharam.length, "1 passou a ter regra", "passaram a ter regra"],
          [perderam.length, "1 ficou sem nenhuma zona", "ficaram sem nenhuma zona"],
        ]),
      ],
    });
  }

  if (gk) {
    const antes = cadastrosAtuais ?? new Map<number, string>();
    const depois = new Map<number, string>();
    const repetidos: string[] = [];
    for (const it of gk.itens as { cad: number; cep: string }[]) {
      if (depois.has(it.cad) && depois.get(it.cad) !== it.cep) repetidos.push(String(it.cad));
      depois.set(it.cad, it.cep);
    }
    const novos: string[] = [];
    const sairam: string[] = [];
    const mudaram: string[] = [];
    for (const [n, cep] of depois) {
      const v = antes.get(n);
      if (!v) novos.push(`Cadastro ${n} (novo): ${fmtCep(cep)}`);
      else if (v !== cep) mudaram.push(`Cadastro ${n}: ${fmtCep(v)} → ${fmtCep(cep)}`);
    }
    for (const [n, v] of antes) if (!depois.has(n)) sairam.push(`Cadastro ${n} (saiu da planilha): era ${fmtCep(v)}`);
    const avisos: string[] = [];
    if (gk.ignoradas.length) avisos.push(avisoIgnoradas(gk.ignoradas, "sem cadastro ou CEP válidos"));
    if (repetidos.length) {
      avisos.push(`${repetidos.length === 1 ? "1 cadastro aparece" : `${numero(repetidos.length)} cadastros aparecem`} com CEPs diferentes; ficou o último: ${amostra(repetidos)}.`);
    }
    const fora = [...new Set(depois.values())].filter((c) => !c.startsWith("3720")).map(fmtCep);
    if (fora.length) avisos.push(`${fora.length === 1 ? "1 CEP não é" : `${numero(fora.length)} CEPs não são`} de Lavras: ${amostra(fora)}.`);
    if (depois.size < 0.7 * antes.size) {
      avisos.push(`A planilha nova tem bem menos cadastros que a atual (${numero(depois.size)} contra ${numero(antes.size)}). Confira se ela está completa antes de usar.`);
    }
    const n = novos.length + sairam.length + mudaram.length;
    total += n;
    if (n) trocas.push({ base: "cadastro_cep", linhas: [...depois].map(([cad, cep]) => [cad, cep]) });
    blocos.push({
      titulo: "Cadastros × CEP",
      origens: gk.origens,
      mudancas: [...mudaram, ...novos, ...sairam],
      avisos,
      resumo: [
        `${numero(depois.size)} cadastros, ${numero(new Set(depois.values()).size)} CEPs diferentes.`,
        frasesMudanca([
          [mudaram.length, "1 cadastro mudou de CEP", "cadastros mudaram de CEP"],
          [novos.length, "1 cadastro novo", "cadastros novos"],
          [sairam.length, "1 cadastro saiu", "cadastros saíram"],
        ]),
      ],
    });
  }

  const avisosGerais = semNome.size
    ? [
        `${semNome.size === 1 ? "A zona" : "As zonas"} ${juntar([...semNome])} não ${semNome.size === 1 ? "tem" : "têm"} nome cadastrado e ${semNome.size === 1 ? "aparece" : "aparecem"} só com o código. Para dar nome, envie junto uma planilha com o código e o nome das zonas.`,
      ]
    : [];
  return { blocos, trocas, total, avisosGerais };
}
