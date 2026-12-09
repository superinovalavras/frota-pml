// Carga das tabelas das Consultas da Sala Mineira (migration 0034) a partir
// dos CSVs da página antiga (sites/redesim-consulta/dados). Ver
// docs/modulos/consultas.md. Os CSVs não vêm para o repo: a pasta é argumento.
//
// Uso:
//   node scripts/consultas-carga.mjs [pasta]              → banco LOCAL (Docker)
//   node scripts/consultas-carga.mjs [pasta] --producao   → banco do .env.local
//
// Pasta padrão: ../redesim-consulta/dados. Cada base é trocada inteira pela
// função consultas_trocar (a mesma que a tela "Atualizar dados" usa), com a
// data do arquivo como "dados de". No dia a dia, quem atualiza é a tela.
import { execSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const producao = args.includes("--producao");
const pasta = path.resolve(
  args.find((a) => !a.startsWith("--")) ??
    path.join(import.meta.dirname, "..", "..", "redesim-consulta", "dados"),
);

function conexaoLocal() {
  const pastasDocker = [
    "C:/Program Files/Docker/Docker/resources/bin",
    path.join(process.env.LOCALAPPDATA ?? "", "Programs", "DockerDesktop", "resources", "bin"),
  ].filter((p) => existsSync(p));
  process.env.PATH = [process.env.PATH, ...pastasDocker].join(path.delimiter);
  let saida;
  try {
    saida = execSync("npx supabase status -o env", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch {
    console.error("Supabase local não está rodando. Rode: npm run db:start");
    process.exit(1);
  }
  const vars = Object.fromEntries(
    saida
      .split(/\r?\n/)
      .map((l) => l.match(/^([A-Z_]+)="?(.*?)"?$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2]]),
  );
  return { url: vars.API_URL, chave: vars.SERVICE_ROLE_KEY || vars.SECRET_KEY };
}

function conexaoProducao() {
  const env = Object.fromEntries(
    readFileSync(path.join(import.meta.dirname, "..", ".env.local"), "utf8")
      .split(/\r?\n/)
      .map((l) => l.match(/^([A-Z_]+)=(.*)$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2].replace(/^"|"$/g, "")]),
  );
  return { url: env.NEXT_PUBLIC_SUPABASE_URL, chave: env.SUPABASE_SERVICE_ROLE_KEY };
}

/** Lê um CSV com ; ou , (o Google Sheets exporta com vírgula), sem o cabeçalho. */
function lerCsv(nome) {
  const arquivo = path.join(pasta, nome);
  const texto = readFileSync(arquivo, "utf8").replace(/^\uFEFF/, "");
  const cab = texto.split(/\r?\n/)[0];
  const sep = (cab.match(/;/g) ?? []).length >= (cab.match(/,/g) ?? []).length ? ";" : ",";
  const linhas = [];
  let linha = [], campo = "", aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      linha.push(campo); linhas.push(linha); linha = []; campo = "";
    } else campo += c;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  const dadosDe = statSync(arquivo).mtime.toISOString().slice(0, 10);
  return {
    linhas: linhas.slice(1).filter((l) => l.some((c) => c.trim())).map((l) => l.map((c) => c.trim())),
    dadosDe,
  };
}

const manual = (v) => /^(sim|s|x|1|true|verdadeiro)$/i.test(v ?? "");

const BASES = [
  ["zonas", "zonas.csv", (l) => [l[0], l[1] ?? "", manual(l[2])]],
  ["cnaes", "cnae_descricoes.csv", (l) => [l[0], l[1] ?? ""]],
  ["zona_cnae", "zona_cnae.csv", (l) => [l[0], l[1]]],
  ["zona_cep", "zona_cep.csv", (l) => [l[1], l[2], l[0]]], // CSV: Logradouro;Zona;CEP
  ["cadastro_cep", "cadastro_cep.csv", (l) => [l[0], l[1]]],
];

const { url, chave } = producao ? conexaoProducao() : conexaoLocal();
if (!url || !chave) {
  console.error("Faltam a URL ou a chave de serviço do Supabase.");
  process.exit(1);
}
if (!producao && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url)) {
  console.error(`Recusado: ${url} não é o banco local. Para produção use --producao.`);
  process.exit(1);
}
console.log(`Banco: ${url}${producao ? " (PRODUÇÃO)" : " (local)"}\nPasta: ${pasta}\n`);

let falhas = 0;
for (const [base, arquivo, montar] of BASES) {
  const { linhas, dadosDe } = lerCsv(arquivo);
  const resp = await fetch(`${url}/rest/v1/rpc/consultas_trocar`, {
    method: "POST",
    headers: {
      apikey: chave,
      Authorization: `Bearer ${chave}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_base: base, p_linhas: linhas.map(montar), p_dados_de: dadosDe }),
  });
  const corpo = await resp.text();
  if (!resp.ok) {
    falhas++;
    console.error(`✗ ${base}: ${resp.status} ${corpo.slice(0, 300)}`);
    continue;
  }
  const n = Number(corpo);
  const fora = linhas.length - n;
  console.log(`✓ ${base}: ${n} linhas (dados de ${dadosDe})${fora ? ` · ${fora} ignoradas (repetidas ou inválidas)` : ""}`);
}
process.exit(falhas ? 1 : 0);
