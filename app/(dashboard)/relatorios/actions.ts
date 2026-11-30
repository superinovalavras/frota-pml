"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { criarSupabaseAdmin, criarSupabaseServer } from "@/lib/supabase/server";
import { isoLocalParaTimestamptz } from "@/lib/data/mappers";
import type { Database } from "@/lib/supabase/types";

type Admin = SupabaseClient<Database>;

async function exigirMaster(): Promise<
  { ok: true; admin: Admin } | { ok: false; erro: string }
> {
  const supa = await criarSupabaseServer();
  const { data: auth } = await supa.auth.getUser();
  if (!auth.user) return { ok: false, erro: "Não autenticado." };
  const admin = criarSupabaseAdmin();
  const { data: ator } = await admin
    .from("profiles")
    .select("perfil")
    .eq("auth_user_id", auth.user.id)
    .maybeSingle();
  if (ator?.perfil !== "master") {
    return { ok: false, erro: "Apenas o Master pode fazer isso." };
  }
  return { ok: true, admin };
}

/**
 * Apaga reservas de um período JÁ ENCERRADAS (cujo fim já passou). Só o Master
 * pode executar. Usado depois de exportar o PDF do período, para liberar espaço
 * sem perder o registro (o PDF é o arquivo permanente).
 *
 * Segurança: nunca apaga viagens futuras ou em andamento — o filtro `fim < agora`
 * garante isso, mesmo que o período informado alcance datas futuras.
 *
 * @param inicioData "YYYY-MM-DD" (início do período, hora de Lavras)
 * @param fimData    "YYYY-MM-DD" (fim do período, inclusive)
 */
export async function apagarReservasEncerradas(
  inicioData: string,
  fimData: string,
): Promise<{ ok: true; apagadas: number } | { ok: false; erro: string }> {
  const aut = await exigirMaster();
  if (!aut.ok) return aut;
  const { admin } = aut;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(inicioData) || !/^\d{4}-\d{2}-\d{2}$/.test(fimData)) {
    return { ok: false, erro: "Período inválido." };
  }
  if (inicioData > fimData) {
    return { ok: false, erro: "A data inicial não pode ser depois da final." };
  }

  const inicioTs = isoLocalParaTimestamptz(`${inicioData}T00:00:00`);
  const fimTs = isoLocalParaTimestamptz(`${fimData}T23:59:59`);
  const agoraTs = new Date().toISOString();

  const { data, error } = await admin
    .from("agendamentos")
    .delete()
    .gte("inicio", inicioTs)
    .lte("inicio", fimTs)
    .lt("fim", agoraTs) // só as já encerradas
    .select("id");

  if (error) {
    return { ok: false, erro: `Falha ao apagar: ${error.message}` };
  }
  return { ok: true, apagadas: data?.length ?? 0 };
}

export type UsoArmazenamento = {
  bancoBytes: number;
  fotosBytes: number;
  fotosArquivos: number;
};

/**
 * Consumo atual de armazenamento (só Master): tamanho do banco + soma das fotos
 * no Storage. Lê via a função `uso_armazenamento` (migration 0012). Se a função
 * ainda não foi aplicada, devolve erro amigável (o medidor mostra "indisponível").
 */
export async function usoArmazenamento(): Promise<
  ({ ok: true } & UsoArmazenamento) | { ok: false; erro: string }
> {
  const aut = await exigirMaster();
  if (!aut.ok) return aut;
  // A função não está no schema tipado — chamada solta.
  const { data, error } = await (
    aut.admin as unknown as {
      rpc: (fn: string) => Promise<{ data: unknown; error: { message: string } | null }>;
    }
  ).rpc("uso_armazenamento");
  if (error || !data) {
    return {
      ok: false,
      erro: error?.message ?? "Medição indisponível (aplicar migration 0012).",
    };
  }
  const d = data as {
    banco_bytes: number;
    fotos_bytes: number;
    fotos_arquivos: number;
  };
  return {
    ok: true,
    bancoBytes: Number(d.banco_bytes) || 0,
    fotosBytes: Number(d.fotos_bytes) || 0,
    fotosArquivos: Number(d.fotos_arquivos) || 0,
  };
}

const BUCKET_FOTOS = "imagens";
const PASTAS_FOTOS = ["veiculos", "perfis", "marca"];
/** Foto enviada há menos que isso ainda pode estar aguardando o "Salvar" do formulário. */
const CARENCIA_FOTO_MS = 24 * 60 * 60 * 1000;
const REGEX_CAMINHO_FOTO = /\/storage\/v1\/object\/public\/imagens\/([^?#\s"\\]+)/g;

type FotoNoStorage = { caminho: string; bytes: number; criadaEm: number };

async function listarFotosNoStorage(admin: Admin): Promise<FotoNoStorage[]> {
  const fotos: FotoNoStorage[] = [];
  for (const pasta of PASTAS_FOTOS) {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await admin.storage
        .from(BUCKET_FOTOS)
        .list(pasta, { limit: 1000, offset });
      if (error) throw new Error(`Listar ${pasta}: ${error.message}`);
      for (const item of data ?? []) {
        // Pastas vêm com id nulo; só arquivos interessam.
        if (!item.id) continue;
        fotos.push({
          caminho: `${pasta}/${item.name}`,
          bytes: Number(item.metadata?.size) || 0,
          criadaEm: Date.parse(item.created_at ?? ""),
        });
      }
      if (!data || data.length < 1000) break;
    }
  }
  return fotos;
}

/** Caminhos do bucket citados em qualquer campo de foto (perfil, veículo, check-in, logo). */
async function caminhosEmUso(admin: Admin): Promise<Set<string>> {
  const [perfis, veiculos, agendamentos, config] = await Promise.all([
    admin.from("profiles").select("foto_url"),
    admin.from("veiculos").select("foto_url"),
    admin.from("agendamentos").select("foto_saida_url, foto_retorno_url"),
    admin.from("configuracoes").select("valor"),
  ]);
  for (const r of [perfis, veiculos, agendamentos, config]) {
    if (r.error) throw new Error(r.error.message);
  }
  const textos: unknown[] = [
    ...(perfis.data ?? []).map((r) => r.foto_url),
    ...(veiculos.data ?? []).map((r) => r.foto_url),
    ...(agendamentos.data ?? []).flatMap((r) => [r.foto_saida_url, r.foto_retorno_url]),
    ...(config.data ?? []).map((r) => r.valor),
  ];
  const emUso = new Set<string>();
  for (const t of textos) {
    if (t == null) continue;
    for (const m of JSON.stringify(t).matchAll(REGEX_CAMINHO_FOTO)) {
      try {
        emUso.add(decodeURIComponent(m[1]));
      } catch {
        emUso.add(m[1]);
      }
    }
  }
  return emUso;
}

async function fotosOrfas(admin: Admin) {
  const [todas, emUso] = await Promise.all([
    listarFotosNoStorage(admin),
    caminhosEmUso(admin),
  ]);
  const limite = Date.now() - CARENCIA_FOTO_MS;
  const orfas = todas.filter((f) => !emUso.has(f.caminho) && f.criadaEm < limite);
  return { total: todas.length, orfas };
}

export type ResumoFotosOrfas = {
  fotosNoStorage: number;
  orfas: number;
  bytesOrfas: number;
};

/** Conta as fotos órfãs sem apagar nada (só Master). */
export async function analisarFotosOrfas(): Promise<
  ({ ok: true } & ResumoFotosOrfas) | { ok: false; erro: string }
> {
  const aut = await exigirMaster();
  if (!aut.ok) return aut;
  try {
    const { total, orfas } = await fotosOrfas(aut.admin);
    return {
      ok: true,
      fotosNoStorage: total,
      orfas: orfas.length,
      bytesOrfas: orfas.reduce((soma, f) => soma + f.bytes, 0),
    };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Falha ao analisar fotos." };
  }
}

/**
 * Apaga do Storage as fotos que nenhum registro referencia (só Master). A lista é
 * recalculada no servidor — o cliente não envia caminhos.
 */
export async function apagarFotosOrfas(): Promise<
  { ok: true; apagadas: number; bytes: number } | { ok: false; erro: string }
> {
  const aut = await exigirMaster();
  if (!aut.ok) return aut;
  try {
    const { orfas } = await fotosOrfas(aut.admin);
    for (let i = 0; i < orfas.length; i += 100) {
      const lote = orfas.slice(i, i + 100).map((f) => f.caminho);
      const { error } = await aut.admin.storage.from(BUCKET_FOTOS).remove(lote);
      if (error) {
        return { ok: false, erro: `Falha ao apagar fotos: ${error.message}` };
      }
    }
    return {
      ok: true,
      apagadas: orfas.length,
      bytes: orfas.reduce((soma, f) => soma + f.bytes, 0),
    };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Falha ao apagar fotos." };
  }
}
