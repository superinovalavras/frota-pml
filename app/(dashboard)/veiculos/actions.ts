"use server";

import { criarSupabaseAdmin } from "@/lib/supabase/server";
import { obterAtor, podeNoVeiculo } from "@/lib/api/autenticar";
import { inserirNotificacoes } from "@/lib/notificar-server";
import { FROTA_GERAL, formasDaChave } from "@/lib/permissoes";

/**
 * Avisa no sino que um defeito foi relatado: notifica quem gere o veículo (Master,
 * frota geral e responsáveis da unidade dele) (menos quem relatou). Falha silenciosa — o aviso
 * nunca quebra o relato em si (que já foi salvo pelo cliente).
 */
export async function avisarDefeito(
  veiculoId: string,
  descricao: string,
): Promise<void> {
  const aut = await obterAtor();
  if (!aut.ok) return;
  const ator = aut.ator;
  const admin = criarSupabaseAdmin();

  const { data: veic } = await admin
    .from("veiculos")
    .select("secretaria_id, modelo, placa")
    .eq("id", veiculoId)
    .maybeSingle();
  if (!veic) return;

  // Candidatos: Masters, "frota geral", responsáveis desta secretaria e quem
  // tem a permissão de manutenção;
  // fica quem de fato gere o veículo (regra da árvore, no banco).
  const [{ data: masters }, { data: geral }, { data: resps }, { data: manut }] = await Promise.all([
    admin.from("profiles").select("id").eq("master", true),
    admin.from("permissoes_usuario").select("profile_id").in("permissao", formasDaChave(FROTA_GERAL)),
    admin
      .from("unidade_responsaveis")
      .select("profile_id")
      .eq("secretaria_id", veic.secretaria_id),
    // Permissão avulsa de manutenção nesta secretaria (migration 0023).
    admin
      .from("permissoes_usuario")
      .select("profile_id")
      .in("permissao", formasDaChave("frota.veiculos_manutencao"))
      .eq("secretaria_id", veic.secretaria_id),
  ]);
  const candidatos = new Set<string>([
    ...(masters ?? []).map((p) => p.id),
    ...(geral ?? []).map((p) => p.profile_id),
    ...(resps ?? []).map((p) => p.profile_id),
    ...(manut ?? []).map((p) => p.profile_id),
  ]);
  const destinatarios: string[] = [];
  for (const id of candidatos) {
    if (await podeNoVeiculo(id, "frota.veiculos_manutencao", veiculoId)) {
      destinatarios.push(id);
    }
  }

  const nomeVeic =
    `${veic.modelo ?? ""}${veic.placa ? ` · ${veic.placa}` : ""}`.trim() ||
    "veículo";

  await inserirNotificacoes(
    admin,
    destinatarios.map((id) => ({
      destinatarioId: id,
      tipo: "veiculo_manutencao" as const,
      titulo: `Defeito relatado — ${nomeVeic}`,
      mensagem: `${ator.nome}: ${descricao.slice(0, 140)}`,
      veiculoId,
    })),
    ator.profileId,
  );
}
