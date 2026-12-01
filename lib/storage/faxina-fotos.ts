import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

/*
 * Fotos órfãs: arquivos do bucket "imagens" que nenhum registro usa mais
 * (ex.: a foto antiga de um carro depois de trocada). Usado pelo botão do
 * Master nos Relatórios e pela faxina diária do robô (/api/agendamentos/expirar).
 */
type Admin = SupabaseClient<Database>;

export const BUCKET_FOTOS = "imagens";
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

export async function fotosOrfas(admin: Admin) {
  const [todas, emUso] = await Promise.all([
    listarFotosNoStorage(admin),
    caminhosEmUso(admin),
  ]);
  const limite = Date.now() - CARENCIA_FOTO_MS;
  const orfas = todas.filter((f) => !emUso.has(f.caminho) && f.criadaEm < limite);
  return { total: todas.length, orfas };
}

/** Apaga as fotos órfãs (mais de 24 h sem uso). Devolve quantas e quantos bytes. */
export async function apagarFotosOrfasDoStorage(
  admin: Admin,
): Promise<{ apagadas: number; bytes: number }> {
  const { orfas } = await fotosOrfas(admin);
  for (let i = 0; i < orfas.length; i += 100) {
    const lote = orfas.slice(i, i + 100).map((f) => f.caminho);
    const { error } = await admin.storage.from(BUCKET_FOTOS).remove(lote);
    if (error) throw new Error(`Falha ao apagar fotos: ${error.message}`);
  }
  return {
    apagadas: orfas.length,
    bytes: orfas.reduce((soma, f) => soma + f.bytes, 0),
  };
}
