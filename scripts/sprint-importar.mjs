/**
 * Traz a sprint da Superintendência (superinova-plataforma, Supabase LVRS)
 * para uma sprint da CGA. Ver docs/modulos/sprint.md §4.
 *
 * Fonte (uma das duas):
 *   --de-json <arquivo>   export com { pessoas, tarefas, config } (as tabelas
 *                         da plataforma; config = linhas {chave, valor})
 *   --do-lvrs             lê do Supabase LVRS. Variáveis de ambiente (nunca em
 *                         arquivo do repositório):
 *                           LVRS_SUPABASE_URL
 *                           LVRS_SERVICE_ROLE_KEY            ou
 *                           LVRS_ANON_KEY + LVRS_EMAIL + LVRS_SENHA (membro da equipe)
 *
 *                         (URL e chave anon também saem do .env.local da plataforma:
 *                          VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY)
 *
 * Destino: --banco <url>, SPRINT_DESTINO_DB_URL ou SUPABASE_DB_URL (o do
 * .env.local da CGA); sem nada disso, o banco local
 * (supabase start). Banco que não é local só com --producao.
 *
 * Obrigatório: --gestores email1,email2 (os gestores da sprint; os nomes não
 * ficam no repositório).
 * Opcional:    --nome "Sprint da Superintendência"
 *              --gravar     (sem isso, só mostra o que faria)
 *              --atualizar  (tarefa já trazida é sobrescrita pela da fonte)
 *              --mapear "email@antigo=email@cga,Nome da Pessoa=email@cga"
 *                           (quem tem outro e-mail, ou nenhum, na plataforma)
 *
 * Quem não for achado na CGA fica com o nome nas observações da tarefa
 * ("Responsável na plataforma antiga: ..."). Sem semana na fonte, a sprint
 * começa com a semana atual (segunda a segunda).
 *
 * Liga as pessoas pelo e-mail ao profiles da CGA; quem não for achado sai
 * numa lista, e a tarefa entra sem aquele responsável. Roda de novo sem
 * duplicar (sprint pelo nome; tarefa pelo id_antigo; semana pelas datas).
 *
 * Ex.: node scripts/sprint-importar.mjs --de-json export.json --gestores a@x.gov.br,b@x.gov.br
 */
import { readFileSync } from "node:fs";
import pg from "pg";

// ---------------------------------------------------------------------
// Argumentos
// ---------------------------------------------------------------------
const args = process.argv.slice(2);
const opt = (n) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : undefined;
};
const tem = (n) => args.includes(n);

const NOME = opt("--nome") ?? "Sprint da Superintendência";
const GRAVAR = tem("--gravar");
const ATUALIZAR = tem("--atualizar");
const GESTORES = (opt("--gestores") ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);
// --mapear: chave = e-mail ou nome na plataforma (minúsculas, sem acento).
const semAcento = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const MAPA = new Map(
  (opt("--mapear") ?? "")
    .split(",")
    .map((par) => par.split("="))
    .filter((x) => x.length === 2 && x[0].trim() && x[1].trim())
    .map(([a, b]) => [semAcento(a), b.trim().toLowerCase()]),
);
const LOCAL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const BANCO = opt("--banco") ?? process.env.SPRINT_DESTINO_DB_URL ?? process.env.SUPABASE_DB_URL ?? LOCAL;

function parar(msg) {
  console.error(`ERRO: ${msg}`);
  process.exit(1);
}
if (!GESTORES.length) parar("passe --gestores email1,email2.");
if (!tem("--de-json") && !tem("--do-lvrs")) parar("escolha a fonte: --de-json <arquivo> ou --do-lvrs.");
const ehLocal = /@(127\.0\.0\.1|localhost)[:/]/.test(BANCO);
if (!ehLocal && !tem("--producao")) parar("o banco de destino não é local. Para gravar fora do local, passe --producao.");

// ---------------------------------------------------------------------
// Domínio da plataforma antiga → CGA
// ---------------------------------------------------------------------
const COLUNAS = [
  { antigo: "Backlog", id: "backlog", nome: "Backlog", cor: "cinza", papel: "ideias" },
  { antigo: "Rotinas", id: "rotinas", nome: "Rotinas", cor: "laranja", papel: "normal" },
  { antigo: "A fazer", id: "afazer", nome: "A fazer", cor: "vermelho", papel: "normal" },
  { antigo: "Agarrado", id: "agarrado", nome: "Agarrado", cor: "laranja", papel: "normal" },
  { antigo: "Em andamento", id: "andamento", nome: "Em andamento", cor: "azul", papel: "normal" },
  { antigo: "Revisão", id: "revisao", nome: "Revisão", cor: "roxo", papel: "normal" },
  { antigo: "Concluído", id: "concluido", nome: "Concluído", cor: "verde", papel: "entregue" },
];
// Os 7 OKRs + Extra, com a seção do relatório quadrimestral oficial.
const TIPOS = [
  { antigo: "OKR 01 - Time", id: "okr01", nome: "Time", cor: "azul", secao: "3. GOVERNANÇA DO ECOSSISTEMA" },
  { antigo: "OKR 02 - LVRS+ 2040", id: "okr02", nome: "LVRS+ 2040", cor: "roxo", secao: "1. PACTO PELA INOVAÇÃO – LVRS+ 2040" },
  { antigo: "OKR 03 - Legislação e Ambiente Regulatório", id: "okr03", nome: "Legislação", cor: "rosa", secao: "2. BASE LEGISLATIVA E AMBIENTE REGULATÓRIO" },
  { antigo: "OKR 04 - Desenvolvimento Econômico e Startups", id: "okr04", nome: "Startups", cor: "amarelo", secao: "4. DESENVOLVIMENTO ECONÔMICO E STARTUPS" },
  { antigo: "OKR 05 - Governo Digital", id: "okr05", nome: "Governo Digital", cor: "laranja", secao: "5. GOVERNO DIGITAL E MODERNIZAÇÃO ADMINISTRATIVA" },
  { antigo: "OKR 06 - Ecossistema", id: "okr06", nome: "Ecossistema", cor: "vermelho", secao: "6. FORTALECIMENTO DO ECOSSISTEMA E RELACIONAMENTO INSTITUCIONAL" },
  { antigo: "OKR 07 - Branding e Comunicação", id: "okr07", nome: "Comunicação", cor: "verde", secao: "7. COMUNICAÇÃO ESTRATÉGICA — VALE DOS IPÊS" },
  { antigo: "EXTRA", id: "extra", nome: "Extra", cor: "cinza", secao: "6. FORTALECIMENTO DO ECOSSISTEMA E RELACIONAMENTO INSTITUCIONAL" },
];
// Frentes da plataforma (SMDEUI era a padrão: tarefa sem frente vira SMDEUI).
const FRENTES = [
  { antigo: "SMDEUI", id: "smdeui", nome: "SMDEUI", cor: "azul" },
  { antigo: "SUBPRU", id: "subpru", nome: "SUBPRU", cor: "verde" },
  { antigo: "LVRS+", id: "lvrs", nome: "LVRS+", cor: "roxo" },
  { antigo: "Redesim+Livre", id: "redesim-livre", nome: "Redesim+Livre", cor: "laranja" },
];
const frenteDe = new Map(FRENTES.map((f) => [f.antigo, f.id]));
const PRIORIDADE = { URGENTE: "urgente", ALTA: "alta", "MÉDIA": "media", MEDIA: "media", BAIXA: "baixa", IRRELEVANTE: "irrelevante" };
// Data AAAA-MM-DD que existe de verdade (descarta 2026-02-30, ano 0202 etc.).
const dataOk = (d) => {
  if (typeof d !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(d)) return null;
  const x = d.slice(0, 10);
  const ano = Number(x.slice(0, 4));
  if (ano < 2000 || ano > 2100) return null;
  const dt = new Date(x + "T12:00:00Z");
  return !isNaN(dt) && dt.toISOString().slice(0, 10) === x ? x : null;
};
const momentoOk = (d) => (d && !isNaN(new Date(d)) && dataOk(new Date(d).toISOString()) ? d : null);

// ---------------------------------------------------------------------
// Fonte
// ---------------------------------------------------------------------
async function lerFonte() {
  if (tem("--de-json")) {
    const j = JSON.parse(readFileSync(opt("--de-json"), "utf8"));
    return { pessoas: j.pessoas ?? [], tarefas: j.tarefas ?? [], config: j.config ?? [] };
  }
  const { createClient } = await import("@supabase/supabase-js");
  // Aceita os nomes do .env.local da superinova-plataforma (VITE_*).
  const url = process.env.LVRS_SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const anon = process.env.LVRS_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY;
  if (!url) parar("defina LVRS_SUPABASE_URL.");
  let sb;
  if (process.env.LVRS_SERVICE_ROLE_KEY) {
    sb = createClient(url, process.env.LVRS_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  } else {
    const { LVRS_EMAIL, LVRS_SENHA } = process.env;
    if (!anon || !LVRS_EMAIL || !LVRS_SENHA) parar("defina LVRS_SERVICE_ROLE_KEY, ou LVRS_ANON_KEY + LVRS_EMAIL + LVRS_SENHA.");
    sb = createClient(url, anon, { auth: { persistSession: false } });
    const { error } = await sb.auth.signInWithPassword({ email: LVRS_EMAIL, password: LVRS_SENHA });
    if (error) parar(`login no LVRS: ${error.message}`);
  }
  const ler = async (q) => {
    const { data, error } = await q;
    if (error) parar(`leitura no LVRS: ${error.message}`);
    return data ?? [];
  };
  const [pessoas, tarefas, config] = await Promise.all([
    ler(sb.from("pessoas").select("*")),
    ler(sb.from("tarefas").select("*").range(0, 19999)),
    ler(sb.from("config").select("*").in("chave", ["ordem_colunas", "sprints"])),
  ]);
  return { pessoas, tarefas, config };
}

// ---------------------------------------------------------------------
// Principal
// ---------------------------------------------------------------------
const fonte = await lerFonte();
const cfg = (chave) => fonte.config.find((c) => c.chave === chave)?.valor;
const semanasAntigas = Array.isArray(cfg("sprints")) ? cfg("sprints") : [];
const ordem = cfg("ordem_colunas")?.status ?? [];

// Colunas na ordem que a equipe usava.
const colunas = [...COLUNAS]
  .sort((a, b) => {
    const ia = ordem.indexOf(a.antigo), ib = ordem.indexOf(b.antigo);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  })
  .map((c) => ({ id: c.id, nome: c.nome, cor: c.cor, papel: c.papel }));
const tipos = TIPOS.map((t) => ({ id: t.id, nome: t.nome, cor: t.cor, secao: t.secao }));
const colunaDe = new Map(COLUNAS.map((c) => [c.antigo, c.id]));
const tipoDe = new Map(TIPOS.map((t) => [t.antigo, t.id]));

const db = new pg.Client({
  connectionString: BANCO,
  ssl: ehLocal ? false : { rejectUnauthorized: false },
  connectionTimeoutMillis: 15000,
});
await db.connect();

try {
  // Pessoas → profiles pelo e-mail.
  // E-mail da pessoa na CGA: o do --mapear (por e-mail ou nome) ou o mesmo da plataforma.
  const emailCga = (p) =>
    MAPA.get(semAcento(p.email)) ?? MAPA.get(semAcento(p.nome)) ?? (p.email ?? "").trim().toLowerCase();
  const emails = [...new Set([...fonte.pessoas.map(emailCga).filter(Boolean), ...GESTORES])];
  const { rows: perfis } = await db.query(
    "select id, lower(email) as email, ativo, secretaria_id, superintendencia_id from public.profiles where lower(email) = any($1)",
    [emails],
  );
  const perfilDoEmail = new Map(perfis.map((p) => [p.email, p]));
  const perfilDaPessoa = new Map();
  const naoAchadas = [];
  for (const p of fonte.pessoas) {
    const pf = perfilDoEmail.get(emailCga(p));
    if (pf) perfilDaPessoa.set(p.id, pf.id);
    else naoAchadas.push(`${p.nome}${p.email ? ` <${p.email}>` : " (sem e-mail)"}${p.ativo === false ? " — inativa lá" : ""}`);
  }
  const gestores = GESTORES.map((e) => perfilDoEmail.get(e));
  GESTORES.forEach((e, i) => {
    if (!gestores[i]) parar(`gestor ${e} não está no profiles da CGA.`);
    if (!gestores[i].ativo) parar(`gestor ${e} está inativo na CGA.`);
  });
  const dono = gestores[0];

  // Participantes: os ativos da plataforma achados na CGA + os gestores.
  const ativosAchados = fonte.pessoas
    .filter((p) => p.ativo !== false && perfilDaPessoa.has(p.id))
    .map((p) => perfilDaPessoa.get(p.id));
  const { rows: ativosCga } = await db.query("select id from public.profiles where id = any($1) and ativo", [ativosAchados]);
  const participantes = new Set([...ativosCga.map((r) => r.id), ...gestores.map((g) => g.id)]);

  // Tarefas
  const tarefas = [];
  const semResp = new Map();
  const nomeAntigo = new Map(fonte.pessoas.map((p) => [p.id, p.nome]));
  for (const t of fonte.tarefas) {
    const status = t.status ?? "A fazer";
    const coluna = colunaDe.get(status) ?? (status === "Histórico" ? "concluido" : "afazer");
    const resp = [];
    const fora = [];
    for (const r of t.responsaveis ?? []) {
      const pid = perfilDaPessoa.get(r);
      if (pid) resp.push(pid);
      else {
        semResp.set(r, (semResp.get(r) ?? 0) + 1);
        if (nomeAntigo.get(r)) fora.push(nomeAntigo.get(r));
      }
    }
    const frenteAntiga = (t.frente ?? "").trim() || "SMDEUI";
    const frente = frenteDe.get(frenteAntiga) ?? null;
    const obs =
      [
        t.obs?.trim(),
        frente ? "" : `Frente: ${frenteAntiga}`,
        fora.length ? `Responsável na plataforma antiga: ${fora.join(", ")}` : "",
      ]
        .filter(Boolean)
        .join("\n") || null;
    const inicio = dataOk(t.inicio), fim = dataOk(t.fim);
    tarefas.push({
      id_antigo: String(t.id),
      titulo: (t.titulo ?? "").trim().slice(0, 300) || "(sem título)",
      coluna,
      no_historico: status === "Histórico",
      prioridade: PRIORIDADE[(t.prioridade ?? "").toUpperCase()] ?? null,
      tipo: tipoDe.get(t.okr) ?? null,
      frente,
      responsaveis: [...new Set(resp)],
      inicio: inicio && fim && fim < inicio ? fim : inicio,
      fim: inicio && fim && fim < inicio ? inicio : fim,
      concluido_em: dataOk(t.concluido_em),
      obs: obs?.slice(0, 4000) ?? null,
      conteudo: t.conteudo ? String(t.conteudo).slice(0, 20000) : null,
      criada_em: momentoOk(t.criado_em),
      atualizada_em: momentoOk(t.atualizado_em) ?? momentoOk(t.criado_em),
    });
  }

  let semanas = semanasAntigas
    .map((s) => ({ inicio: dataOk(s.inicio), fim: dataOk(s.fim), aberta_em: s.aberta_em ?? null, aberta_por: perfilDaPessoa.get(s.aberta_por) ?? null }))
    .filter((s) => s.inicio && s.fim && s.fim >= s.inicio && (Date.parse(s.fim) - Date.parse(s.inicio)) / 864e5 <= 62);

  // Sem semana na fonte: começa com a semana atual (segunda a segunda, em Lavras).
  let semanaPadrao = false;
  if (!semanas.length) {
    const h = new Date(Date.now() - 3 * 3600e3);
    h.setUTCDate(h.getUTCDate() - ((h.getUTCDay() + 6) % 7));
    const ini = h.toISOString().slice(0, 10);
    h.setUTCDate(h.getUTCDate() + 7);
    semanas = [{ inicio: ini, fim: h.toISOString().slice(0, 10), aberta_em: null, aberta_por: null }];
    semanaPadrao = true;
  }

  // Resumo
  console.log(`Fonte: ${fonte.pessoas.length} pessoas, ${fonte.tarefas.length} tarefas, ${semanasAntigas.length} semanas.`);
  console.log(`Destino: ${ehLocal ? "banco local" : "banco NÃO local"} · sprint "${NOME}".`);
  console.log(`Participantes: ${participantes.size} (gestores: ${gestores.length}).`);
  console.log(`Tarefas: ${tarefas.length} (${tarefas.filter((t) => t.no_historico).length} no Histórico).`);
  console.log(
    semanaPadrao
      ? `Semanas: nenhuma na fonte; a sprint começa com a semana de ${semanas[0].inicio} a ${semanas[0].fim}.`
      : `Semanas válidas: ${semanas.length}.`,
  );
  if (MAPA.size) console.log(`Mapeados pelo --mapear: ${MAPA.size}.`);
  if (naoAchadas.length) {
    console.log(`\nNão achadas na CGA pelo e-mail (${naoAchadas.length}) — as tarefas entram sem elas:`);
    for (const n of naoAchadas) console.log(`  - ${n}`);
  }
  const respSoltos = [...semResp.values()].reduce((a, b) => a + b, 0);
  if (respSoltos) console.log(`\n${respSoltos} atribuições ficaram sem responsável (pessoa não achada); o nome vai nas observações da tarefa.`);

  if (!GRAVAR) {
    console.log("\nNada gravado. Rode de novo com --gravar para gravar.");
    process.exit(0);
  }

  await db.query("begin");
  // Sprint (pelo nome; se já existe, mantém a configuração de lá).
  let { rows } = await db.query("select id from public.sprints where nome = $1 order by criada_em limit 1", [NOME]);
  let sid = rows[0]?.id;
  if (!sid) {
    ({ rows } = await db.query(
      `insert into public.sprints (nome, secretaria_id, superintendencia_id, colunas, tipos, frentes, criada_por)
       values ($1, $2, $3, $4, $5, $6, $7) returning id`,
      [NOME, dono.secretaria_id, dono.superintendencia_id, JSON.stringify(colunas), JSON.stringify(tipos),
        JSON.stringify(FRENTES.map((f) => ({ id: f.id, nome: f.nome, cor: f.cor }))), dono.id],
    ));
    sid = rows[0].id;
    console.log(`\nSprint criada (${sid}).`);
  } else {
    console.log(`\nSprint já existia (${sid}); colunas e tipos de lá ficam como estão.`);
  }

  // Participantes: põe quem falta; os indicados viram gestores.
  for (const pid of participantes) {
    const g = gestores.some((x) => x.id === pid);
    await db.query(
      `insert into public.sprint_participantes (sprint_id, profile_id, gestor, abre_semana)
       values ($1, $2, $3, $3)
       on conflict (sprint_id, profile_id) do update set gestor = public.sprint_participantes.gestor or excluded.gestor`,
      [sid, pid, g],
    );
  }

  // Semanas que ainda não estão lá.
  let semanasNovas = 0;
  for (const s of semanas) {
    const r = await db.query(
      `insert into public.sprint_semanas (sprint_id, inicio, fim, aberta_por, aberta_em)
       select $1, $2::date, $3::date, $4, coalesce($5::timestamptz, $2::date::timestamptz)
       where not exists (select 1 from public.sprint_semanas w where w.sprint_id = $1 and w.inicio = $2::date and w.fim = $3::date)`,
      [sid, s.inicio, s.fim, s.aberta_por, s.aberta_em],
    );
    semanasNovas += r.rowCount;
  }

  // Tarefas (id_antigo evita duplicar).
  let novas = 0, atualizadas = 0;
  const conflito = ATUALIZAR
    ? `do update set titulo = excluded.titulo, coluna = excluded.coluna, no_historico = excluded.no_historico,
         prioridade = excluded.prioridade, tipo = excluded.tipo, frente = excluded.frente, responsaveis = excluded.responsaveis,
         inicio = excluded.inicio, fim = excluded.fim, concluido_em = excluded.concluido_em,
         obs = excluded.obs, conteudo = excluded.conteudo, atualizada_em = excluded.atualizada_em`
    : "do nothing";
  const puladas = [];
  for (const t of tarefas) {
    await db.query("savepoint tarefa");
    let r;
    try {
      r = await db.query(
      `insert into public.sprint_tarefas
         (sprint_id, id_antigo, titulo, coluna, no_historico, prioridade, tipo, frente, responsaveis,
          inicio, fim, concluido_em, obs, conteudo, criada_em, atualizada_em)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
               coalesce($15::timestamptz, now()), coalesce($16::timestamptz, now()))
       on conflict (sprint_id, id_antigo) where id_antigo is not null ${conflito}
       returning (xmax = 0) as nova`,
      [sid, t.id_antigo, t.titulo, t.coluna, t.no_historico, t.prioridade, t.tipo, t.frente, t.responsaveis,
        t.inicio, t.fim, t.concluido_em, t.obs, t.conteudo, t.criada_em, t.atualizada_em],
      );
      await db.query("release savepoint tarefa");
    } catch (e) {
      await db.query("rollback to savepoint tarefa");
      puladas.push(`  - "${t.titulo.slice(0, 60)}" (id antigo ${t.id_antigo}): ${e.message}`);
      continue;
    }
    if (r.rows[0]?.nova) novas++;
    else if (r.rowCount) atualizadas++;
  }
  await db.query("commit");
  const jaLa = tarefas.length - novas - atualizadas - puladas.length;
  console.log(`Gravado: ${novas} tarefas novas, ${atualizadas} atualizadas, ${jaLa} já estavam lá; ${semanasNovas} semanas novas.`);
  if (puladas.length) console.log(`\nTarefas que deram erro e ficaram de fora (${puladas.length}):\n${puladas.join("\n")}`);
} catch (e) {
  await db.query("rollback").catch(() => {});
  console.error(`ERRO (nada foi gravado): ${e.message}`);
  process.exitCode = 1;
} finally {
  await db.end();
}
