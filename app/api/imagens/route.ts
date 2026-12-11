import { NextResponse } from "next/server";
import { criarSupabaseAdmin } from "@/lib/supabase/server";
import { obterAtor } from "@/lib/api/autenticar";

/**
 * Upload de imagem para o bucket `imagens` do Supabase Storage.
 * Recebe um data URL (já recortado/comprimido no cliente) e devolve a URL
 * pública do arquivo salvo. Exige sessão autenticada.
 */
const PASTAS = new Set(["veiculos", "perfis", "marca"]);
const BUCKET = "imagens";

type Corpo = { dataUrl?: unknown; pasta?: unknown };

export async function POST(req: Request) {
  // Exige login e cadastro ativo — sem isso qualquer um poderia encher o
  // bucket de imagens.
  const aut = await obterAtor();
  if (!aut.ok) {
    return NextResponse.json({ erro: aut.mensagem }, { status: aut.status });
  }

  let corpo: Corpo;
  try {
    corpo = (await req.json()) as Corpo;
  } catch {
    return NextResponse.json({ erro: "JSON inválido" }, { status: 400 });
  }

  const { dataUrl, pasta } = corpo;
  if (typeof dataUrl !== "string" || typeof pasta !== "string" || !PASTAS.has(pasta)) {
    return NextResponse.json({ erro: "Parâmetros inválidos" }, { status: 400 });
  }
  // A marca só o Master grava (política wr_configuracoes, 0003).
  if (pasta === "marca" && aut.ator.perfil !== "master") {
    return NextResponse.json({ erro: "Só o Master troca a marca." }, { status: 403 });
  }

  const m = /^data:(image\/(jpeg|png|webp));base64,(.+)$/i.exec(dataUrl);
  if (!m) {
    return NextResponse.json(
      { erro: "Esperado data URL de imagem (jpeg/png/webp)" },
      { status: 400 },
    );
  }
  const contentType = m[1].toLowerCase();
  const ext = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
  const bytes = Buffer.from(m[3], "base64");
  if (bytes.byteLength > 5 * 1024 * 1024) {
    return NextResponse.json({ erro: "Imagem acima de 5 MB" }, { status: 413 });
  }

  const nome = `${pasta}/${crypto.randomUUID()}.${ext}`;
  const supabase = criarSupabaseAdmin();
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(nome, bytes, { contentType, upsert: false });
  if (error) {
    console.error("[api/imagens] upload falhou:", error.message);
    return NextResponse.json({ erro: "Não foi possível salvar a imagem." }, { status: 500 });
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(nome);
  return NextResponse.json({ url: data.publicUrl });
}
