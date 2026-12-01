// Roda o app (next dev, porta 3001) apontando para o Supabase LOCAL (Docker),
// nunca para a produção. As chaves vêm de `supabase status`; variáveis do
// processo têm prioridade sobre o .env.local, então a produção fica de fora.
// E-mail desligado: a chave do Resend vai inválida de propósito.
//
// Uso: npm run db:start (1ª vez: npm run db:reset) e depois npm run dev:local
import { execSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

// O Docker Desktop nem sempre entra no PATH de processos já abertos.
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
} catch (e) {
  console.error(String(e.stderr ?? e.message ?? e).slice(0, 500));
  console.error(
    "Supabase local não está rodando. Abra o Docker Desktop e rode: npm run db:start",
  );
  process.exit(1);
}

const vars = Object.fromEntries(
  saida
    .split(/\r?\n/)
    .map((l) => l.match(/^([A-Z_]+)="?(.*?)"?$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
);
const url = vars.API_URL;
const anon = vars.PUBLISHABLE_KEY || vars.ANON_KEY;
const service = vars.SECRET_KEY || vars.SERVICE_ROLE_KEY;
if (!url || !anon || !service) {
  console.error("Não achei API_URL/chaves em `supabase status`:\n" + saida);
  process.exit(1);
}
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)) {
  console.error(`URL do Supabase não é local (${url}). Abortando.`);
  process.exit(1);
}

const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: url,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: anon,
  SUPABASE_SERVICE_ROLE_KEY: service,
  NEXT_PUBLIC_SITE_URL: "http://localhost:3001",
  RESEND_API_KEY: "desligado-no-banco-local",
  EMAIL_REMETENTE: "Frota local <nao-envia@teste.local>",
  CRON_SECRET: "local",
};
console.log(`Frota PML local → ${url} (app em http://localhost:3001)`);
const filho = spawn("npx", ["next", "dev", "-p", "3001"], {
  env,
  stdio: "inherit",
  shell: true,
});
filho.on("exit", (c) => process.exit(c ?? 0));
