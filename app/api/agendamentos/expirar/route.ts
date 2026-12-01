/**
 * /api/agendamentos/expirar  (GET)
 *
 * Arruma as reservas cujo horário JÁ CHEGOU (decisão de 01/12/2026):
 *   - pendente cujo horário de saída chegou → "confirmado". A reserva que
 *     não foi excluída antes do horário fica no nome de quem reservou e vai
 *     para o histórico (aparece como "corrida não aberta");
 *   - confirmada que nunca saiu → continua "confirmado" (não vira mais
 *     "concluído": a viagem não foi registrada);
 *   - em andamento cujo horário de volta passou → "concluido" (o carro saiu
 *     e ninguém registrou a devolução).
 * E faz a faxina das fotos que nenhum registro usa mais.
 *
 * Disparado pelo Vercel Cron (ver vercel.json). É idempotente: rodar de novo
 * não muda nada além das que venceram desde a última passada.
 *
 * Autorização: igual ao /api/email/dispatch — exige `CRON_SECRET` se definido;
 * em dev (NODE_ENV !== "production") libera para teste local.
 */
import { NextResponse } from "next/server";
import { criarSupabaseAdmin } from "@/lib/supabase/server";
import { apagarFotosOrfasDoStorage } from "@/lib/storage/faxina-fotos";

export const dynamic = "force-dynamic";

function autorizado(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    return req.headers.get("authorization") === `Bearer ${secret}`;
  }
  return process.env.NODE_ENV !== "production";
}

export async function GET(req: Request) {
  if (!autorizado(req)) {
    return NextResponse.json({ erro: "Não autorizado." }, { status: 401 });
  }

  const agora = new Date().toISOString();
  const admin = criarSupabaseAdmin();
  try {
    // Em andamento cujo horário de volta passou → concluídas.
    // (O service_role passa direto pelas travas do banco.)
    const { data: concluidas, error: errConcl } = await admin
      .from("agendamentos")
      .update({ status: "concluido" })
      .eq("status", "em_andamento")
      .lt("fim", agora)
      .select("id");
    if (errConcl) throw errConcl;

    // Pendentes cujo horário de saída chegou → confirmadas (histórico de
    // quem reservou).
    const { data: confirmadas, error: errConf } = await admin
      .from("agendamentos")
      .update({ status: "confirmado" })
      .eq("status", "pendente")
      .lte("inicio", agora)
      .select("id");
    if (errConf) throw errConf;

    // Faxina das fotos: apaga as que nenhum registro usa mais (foto antiga
    // de carro, perfil ou logo, trocada há mais de 24 h). Falha aqui não
    // derruba o resto do robô.
    let fotos: { apagadas: number; bytes: number } | { erro: string };
    try {
      fotos = await apagarFotosOrfasDoStorage(admin);
    } catch (e) {
      fotos = { erro: e instanceof Error ? e.message : "erro" };
    }

    return NextResponse.json({
      ok: true,
      concluidas: concluidas?.length ?? 0,
      confirmadas: confirmadas?.length ?? 0,
      fotos,
      em: agora,
    });
  } catch (e) {
    return NextResponse.json(
      { ok: false, erro: e instanceof Error ? e.message : "erro" },
      { status: 500 },
    );
  }
}
