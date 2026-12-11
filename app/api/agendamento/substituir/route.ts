/**
 * /api/agendamento/substituir  (POST)
 *
 * Substitui uma reserva existente por uma nova de hierarquia superior.
 * Operação atômica do ponto de vista do usuário:
 *   1) marca a reserva existente como `substituido` + appenda observação;
 *   2) cria a nova reserva (status "confirmado");
 *   3) enfileira `agendamento_cancelado` com origem="hierarquia" para
 *      solicitante/motorista/passageiros do existente (mensagem inclui
 *      quem substituiu);
 *   4) tenta enviar os emails inline; o cron faz retry se algo falhar.
 *
 * Body: {
 *   existenteId: string,
 *   novo: {
 *     veiculoId, solicitanteId, motoristaId|null,
 *     inicio, fim, diaTodo?, localPartida, localDevolucao,
 *     destino, finalidade, passageiros[], observacoes?
 *   }
 * }
 *
 * Autorização:
 *   - Master sempre pode.
 *   - Caso contrário, exige que a NOVA solicitante tenha hierarquia
 *     ESTRITAMENTE menor (= maior prioridade) que a do solicitante do
 *     existente. Além disso o ator precisa ser o próprio novo solicitante
 *     OU gestor da secretaria do veículo (quem cria em nome de outro).
 */
import { NextResponse } from "next/server";
import { criarSupabaseAdmin } from "@/lib/supabase/server";
import { obterAtor, podeNoVeiculo } from "@/lib/api/autenticar";
import { enfileirarEmailLote } from "@/lib/email/outbox";
import { processarFila } from "@/lib/email/dispatcher";
import { inserirNotificacoes, resumoReservaServer } from "@/lib/notificar-server";
import { isoLocalParaTimestamptz, timestamptzParaIsoLocal } from "@/lib/data/mappers";
import type { Passageiro } from "@/lib/mock/types";

interface NovoAgendamento {
  veiculoId: string;
  solicitanteId: string;
  motoristaId: string | null;
  inicio: string;
  fim: string;
  diaTodo?: boolean;
  localPartida: string;
  localDevolucao: string;
  destino: string;
  finalidade: string;
  passageiros: Passageiro[];
  observacoes?: string;
}

interface Corpo {
  existenteId?: unknown;
  novo?: unknown;
}

function validarNovo(x: unknown): NovoAgendamento | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (typeof o.veiculoId !== "string" || !o.veiculoId) return null;
  if (typeof o.solicitanteId !== "string" || !o.solicitanteId) return null;
  if (typeof o.inicio !== "string" || !o.inicio) return null;
  if (typeof o.fim !== "string" || !o.fim) return null;
  if (typeof o.localPartida !== "string") return null;
  if (typeof o.localDevolucao !== "string") return null;
  if (typeof o.destino !== "string") return null;
  if (typeof o.finalidade !== "string") return null;
  if (!Array.isArray(o.passageiros)) return null;
  return {
    veiculoId: o.veiculoId,
    solicitanteId: o.solicitanteId,
    motoristaId: typeof o.motoristaId === "string" ? o.motoristaId : null,
    inicio: o.inicio,
    fim: o.fim,
    diaTodo: !!o.diaTodo,
    localPartida: o.localPartida,
    localDevolucao: o.localDevolucao,
    destino: o.destino,
    finalidade: o.finalidade,
    passageiros: o.passageiros as Passageiro[],
    observacoes: typeof o.observacoes === "string" ? o.observacoes : undefined,
  };
}

const TEXTO_MAX = 500;

/**
 * Confere a lista de passageiros e devolve só os campos conhecidos
 * (usuário cadastrado ou convidado com nome). null = lista inválida.
 */
function limparPassageiros(lista: unknown[]): Passageiro[] | null {
  const saida: Passageiro[] = [];
  for (const item of lista) {
    if (!item || typeof item !== "object") return null;
    const p = item as Record<string, unknown>;
    if (p.tipo === "usuario" && typeof p.usuarioId === "string" && p.usuarioId) {
      saida.push({ tipo: "usuario", usuarioId: p.usuarioId });
    } else if (
      p.tipo === "convidado" &&
      typeof p.nome === "string" &&
      p.nome.trim() &&
      p.nome.length <= 120
    ) {
      const motivo =
        typeof p.motivo === "string" && p.motivo.trim()
          ? p.motivo.slice(0, 300)
          : undefined;
      saida.push({ tipo: "convidado", nome: p.nome.trim(), ...(motivo ? { motivo } : {}) });
    } else {
      return null;
    }
  }
  return saida;
}

/** Categorias de CNH que conduzem um veículo da exigência informada. */
const CNH_COMPATIVEL: Record<string, string[]> = {
  A: ["A", "AB", "AC", "AD", "AE"],
  B: ["B", "AB", "C", "D", "E", "AC", "AD", "AE"],
  C: ["C", "AC", "D", "E", "AD", "AE"],
  D: ["D", "AD", "E", "AE"],
  E: ["E", "AE"],
  AB: ["AB", "AC", "AD", "AE"],
  AC: ["AC", "AD", "AE"],
  AD: ["AD", "AE"],
  AE: ["AE"],
};

/** Hoje em Lavras, "AAAA-MM-DD" (o servidor roda em UTC). */
function hojeLavras(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

/**
 * Veículos equivalentes (mesma secretaria + CNH exigida, status "disponivel")
 * que NÃO têm reserva ativa sobrepondo a janela informada. Reflete o "status
 * atual da frota" para quem perdeu a reserva.
 */
async function alternativasLivres(
  admin: ReturnType<typeof criarSupabaseAdmin>,
  secretariaId: string,
  cnhExigida: string,
  veiculoExcluidoId: string,
  janelaInicio: string,
  janelaFim: string,
): Promise<{ id: string; placa: string; nome: string }[]> {
  const { data: candidatos } = await admin
    .from("veiculos")
    .select("id, placa, modelo, marca")
    .eq("secretaria_id", secretariaId)
    .eq("cnh_exigida", cnhExigida)
    .eq("status", "disponivel")
    .neq("id", veiculoExcluidoId);
  if (!candidatos || candidatos.length === 0) return [];

  const ids = candidatos.map((v) => v.id);
  const { data: ocupados } = await admin
    .from("agendamentos")
    .select("veiculo_id")
    .in("veiculo_id", ids)
    .in("status", ["pendente", "confirmado", "em_andamento"])
    .lt("inicio", janelaFim)
    .gt("fim", janelaInicio);
  const ocupadosSet = new Set((ocupados ?? []).map((o) => o.veiculo_id));

  return candidatos
    .filter((v) => !ocupadosSet.has(v.id))
    .map((v) => ({
      id: v.id,
      placa: v.placa,
      nome: [v.marca, v.modelo].filter(Boolean).join(" ").trim() || v.modelo,
    }));
}

export async function POST(req: Request) {
  let corpo: Corpo;
  try {
    corpo = (await req.json()) as Corpo;
  } catch {
    return NextResponse.json({ erro: "JSON inválido" }, { status: 400 });
  }
  if (typeof corpo.existenteId !== "string" || !corpo.existenteId) {
    return NextResponse.json({ erro: "existenteId obrigatório." }, { status: 400 });
  }
  // Quem pede vem antes de qualquer leitura com o cliente admin.
  const aut = await obterAtor();
  if (!aut.ok) {
    return NextResponse.json({ erro: aut.mensagem }, { status: aut.status });
  }
  const ator = aut.ator;

  const novo = validarNovo(corpo.novo);
  if (!novo) {
    return NextResponse.json({ erro: "Parâmetros do novo agendamento inválidos." }, { status: 400 });
  }
  if (
    [novo.localPartida, novo.localDevolucao, novo.destino, novo.finalidade, novo.observacoes ?? ""].some(
      (t) => t.length > TEXTO_MAX,
    )
  ) {
    return NextResponse.json({ erro: "Algum campo de texto está grande demais." }, { status: 400 });
  }
  const passageirosLimpos = limparPassageiros(novo.passageiros);
  if (!passageirosLimpos) {
    return NextResponse.json({ erro: "Lista de passageiros inválida." }, { status: 400 });
  }
  novo.passageiros = passageirosLimpos;

  const admin = criarSupabaseAdmin();

  // Reserva existente. Se o carro dela não é visível para quem pede, a
  // resposta é a mesma de "não existe".
  const { data: existente, error: errExist } = await admin
    .from("agendamentos")
    .select("*")
    .eq("id", corpo.existenteId)
    .maybeSingle();
  const naoEncontrada = () =>
    NextResponse.json({ erro: "Reserva existente não encontrada." }, { status: 404 });
  if (errExist || !existente) return naoEncontrada();
  if (ator.perfil !== "master") {
    const { data: atorVe, error: errAtorVe } = await admin.rpc("veiculo_visivel_de", {
      pid: ator.profileId,
      vid: existente.veiculo_id,
    });
    if (errAtorVe || atorVe !== true) return naoEncontrada();
  }

  if (
    existente.status === "cancelado" ||
    existente.status === "concluido" ||
    existente.status === "substituido"
  ) {
    return NextResponse.json(
      { erro: `Reserva existente já está com status "${existente.status}".` },
      { status: 409 },
    );
  }

  // Veículo
  const { data: veiculo } = await admin
    .from("veiculos")
    .select("id, placa, modelo, marca, secretaria_id, cnh_exigida, status, lugares")
    .eq("id", novo.veiculoId)
    .maybeSingle();
  if (!veiculo) {
    return NextResponse.json({ erro: "Veículo não encontrado." }, { status: 404 });
  }
  if (veiculo.status !== "disponivel" && veiculo.status !== "em_uso") {
    return NextResponse.json(
      { erro: "Este veículo está em manutenção ou indisponível e não pode receber reserva." },
      { status: 409 },
    );
  }
  {
    const lugares = veiculo.lugares && veiculo.lugares > 0 ? veiculo.lugares : 5;
    if (novo.passageiros.length + 1 > lugares) {
      return NextResponse.json(
        { erro: `Este veículo tem ${lugares} lugares; há passageiros demais.` },
        { status: 400 },
      );
    }
  }
  if (veiculo.id !== existente.veiculo_id) {
    return NextResponse.json(
      { erro: "A substituição precisa ser do mesmo veículo do existente." },
      { status: 400 },
    );
  }

  // Solicitantes (novo e existente) — precisa hierarquia + contato
  const { data: pessoas } = await admin
    .from("profiles")
    .select("id, nome, cargo, email, telefone, hierarquia, secretaria_id")
    .in("id", [novo.solicitanteId, existente.solicitante_id]);
  const novoSolic = pessoas?.find((p) => p.id === novo.solicitanteId) ?? null;
  const existenteSolic = pessoas?.find((p) => p.id === existente.solicitante_id) ?? null;
  if (!novoSolic) {
    return NextResponse.json({ erro: "Novo solicitante não encontrado." }, { status: 404 });
  }
  if (!existenteSolic) {
    return NextResponse.json(
      { erro: "Solicitante da reserva existente não encontrado." },
      { status: 404 },
    );
  }

  // Passageiros cadastrados: precisam existir e estar ativos.
  {
    const idsPass = Array.from(
      new Set(
        novo.passageiros.flatMap((p) => (p.tipo === "usuario" ? [p.usuarioId] : [])),
      ),
    );
    if (idsPass.length > 0) {
      const { data: achados } = await admin
        .from("profiles")
        .select("id")
        .in("id", idsPass)
        .eq("ativo", true);
      if ((achados?.length ?? 0) !== idsPass.length) {
        return NextResponse.json(
          { erro: "Algum passageiro não foi encontrado ou está desativado." },
          { status: 400 },
        );
      }
    }
  }

  // Motorista: ativo, da secretaria do solicitante ou da dona do carro
  // (mesma regra do banco, 0026/0030), com CNH compatível e dentro da validade.
  if (novo.motoristaId) {
    const { data: mot } = await admin
      .from("profiles")
      .select("id, ativo, secretaria_id, cnh_categoria, cnh_validade")
      .eq("id", novo.motoristaId)
      .maybeSingle();
    if (!mot || mot.ativo === false) {
      return NextResponse.json(
        { erro: "Motorista não encontrado ou desativado." },
        { status: 400 },
      );
    }
    const mesmaSecretaria =
      mot.id === novoSolic.id ||
      (!!mot.secretaria_id &&
        (mot.secretaria_id === novoSolic.secretaria_id ||
          mot.secretaria_id === veiculo.secretaria_id));
    if (!mesmaSecretaria && ator.perfil !== "master") {
      return NextResponse.json(
        {
          erro: "O motorista tem de ser da secretaria do solicitante ou da secretaria dona do veículo.",
        },
        { status: 403 },
      );
    }
    const compativeis = CNH_COMPATIVEL[veiculo.cnh_exigida] ?? [];
    if (!mot.cnh_categoria || !compativeis.includes(mot.cnh_categoria)) {
      return NextResponse.json(
        { erro: `O motorista não tem CNH compatível com este veículo (exige ${veiculo.cnh_exigida}).` },
        { status: 400 },
      );
    }
    if (!mot.cnh_validade || mot.cnh_validade < hojeLavras()) {
      return NextResponse.json(
        { erro: "A CNH do motorista está vencida ou sem validade cadastrada." },
        { status: 400 },
      );
    }
  }

  // Viagem na rua não se substitui: o carro já saiu.
  if (existente.status === "em_andamento") {
    return NextResponse.json(
      { erro: "Esta viagem já está em andamento: o veículo já saiu e não pode ser substituído." },
      { status: 409 },
    );
  }

  // Só se toma a vaga de um carro que o novo solicitante enxerga (da
  // secretaria dele ou compartilhado com ela). Decisão de 01/12/2026.
  {
    const { data: visivel, error: errVis } = await admin.rpc(
      "veiculo_visivel_de",
      { pid: novo.solicitanteId, vid: veiculo.id },
    );
    if (errVis || visivel !== true) {
      return NextResponse.json(
        { erro: "Este veículo não é da secretaria do solicitante nem compartilhado com ela." },
        { status: 403 },
      );
    }
  }

  // Autorização por hierarquia: só master ignora; caso contrário a nova
  // hierarquia precisa ser estritamente menor (= maior prioridade).
  // Importante: null coage para 0 em comparações JS, o que dava `null >= 1` =
  // false e deixava passar. Tratamos null/undefined como "sem hierarquia
  // definida" → bloqueia explicitamente.
  const ehMaster = ator.perfil === "master";
  if (!ehMaster) {
    const hNovo = novoSolic.hierarquia;
    const hExist = existenteSolic.hierarquia;
    if (
      hNovo === null ||
      hNovo === undefined ||
      hExist === null ||
      hExist === undefined
    ) {
      return NextResponse.json(
        {
          erro: "Hierarquia indefinida em um dos perfis — não é possível avaliar a substituição.",
        },
        { status: 409 },
      );
    }
    if (hNovo >= hExist) {
      return NextResponse.json(
        {
          erro: "A substituição exige hierarquia superior à do solicitante atual.",
        },
        { status: 403 },
      );
    }
    // Ator precisa ser o próprio solicitante OU quem gere o veículo (árvore).
    const ehDono = ator.profileId === novo.solicitanteId;
    if (
      !ehDono &&
      !(await podeNoVeiculo(ator.profileId, "frota.reservas_editar", veiculo.id))
    ) {
      return NextResponse.json(
        { erro: "Sem permissão para criar essa reserva em nome de outro." },
        { status: 403 },
      );
    }
  }

  // Conflito real entre os intervalos (defensivo — UI já checa, mas o cliente
  // pode mandar valores diferentes).
  const inicioNovoTs = isoLocalParaTimestamptz(novo.inicio);
  const fimNovoTs = isoLocalParaTimestamptz(novo.fim);
  const aN = new Date(inicioNovoTs).getTime();
  const bN = new Date(fimNovoTs).getTime();
  const aE = new Date(existente.inicio).getTime();
  const bE = new Date(existente.fim).getTime();
  if (Number.isNaN(aN) || Number.isNaN(bN) || aN >= bN) {
    return NextResponse.json({ erro: "Janela do novo agendamento inválida." }, { status: 400 });
  }
  if (!(aN < bE && bN > aE)) {
    return NextResponse.json(
      { erro: "Os agendamentos não se sobrepõem — não há o que substituir." },
      { status: 400 },
    );
  }

  // Verifica conflito com OUTRAS reservas do mesmo veículo (não pode entrar
  // sobre uma terceira reserva sem substituí-la também).
  const { data: outrasConflito } = await admin
    .from("agendamentos")
    .select("id, solicitante_id, status, inicio, fim")
    .eq("veiculo_id", veiculo.id)
    .neq("id", existente.id)
    .in("status", ["pendente", "confirmado", "em_andamento"])
    .lt("inicio", fimNovoTs)
    .gt("fim", inicioNovoTs);
  if (outrasConflito && outrasConflito.length > 0) {
    return NextResponse.json(
      {
        erro:
          "Há outras reservas conflitantes neste período além da que está sendo substituída.",
      },
      { status: 409 },
    );
  }

  // 1) Marca o existente como substituído. O .eq("status", existente.status)
  // garante atomicidade: duas substituições paralelas não conseguem ambas
  // marcar a mesma reserva como substituida.
  const obsSubst = `[${new Date().toISOString()}] Substituído por ${novoSolic.nome} (hierarquia superior).`;
  const novaObsExist = existente.observacoes
    ? `${existente.observacoes}\n\n${obsSubst}`
    : obsSubst;
  const { data: linhasMarc, error: errMarc } = await admin
    .from("agendamentos")
    .update({ status: "substituido", observacoes: novaObsExist })
    .eq("id", existente.id)
    .eq("status", existente.status)
    .select("id");
  if (errMarc) {
    return NextResponse.json(
      { erro: `Falha ao marcar substituição: ${errMarc.message}` },
      { status: 500 },
    );
  }
  if (!linhasMarc || linhasMarc.length === 0) {
    return NextResponse.json(
      { erro: "Reserva existente mudou de estado — recarregue e tente de novo." },
      { status: 409 },
    );
  }

  // 2) Cria a nova reserva (status "confirmado" — já passou pela autorização)
  const novoId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const { error: errIns } = await admin.from("agendamentos").insert({
    id: novoId,
    veiculo_id: novo.veiculoId,
    solicitante_id: novo.solicitanteId,
    motorista_id: novo.motoristaId,
    inicio: inicioNovoTs,
    fim: fimNovoTs,
    dia_todo: !!novo.diaTodo,
    local_partida: novo.localPartida,
    local_devolucao: novo.localDevolucao,
    destino: novo.destino,
    finalidade: novo.finalidade,
    passageiros: novo.passageiros,
    status: "confirmado",
    observacoes: novo.observacoes ?? null,
    criado_em: new Date().toISOString(),
  });
  if (errIns) {
    // Tenta reverter a marcação. Se o próprio revert falhar, sinaliza
    // explicitamente no erro pro client mostrar pro usuário — caso contrário
    // a reserva original fica órfã em "substituido" sem ninguém saber.
    const { error: errRevert } = await admin
      .from("agendamentos")
      .update({ status: existente.status, observacoes: existente.observacoes })
      .eq("id", existente.id);
    if (errRevert) {
      console.error(
        `[substituir] Revert falhou — reserva ${existente.id} ficou órfã em "substituido". Erro original: ${errIns.message}. Erro revert: ${errRevert.message}`,
      );
      return NextResponse.json(
        {
          erro: `Falha ao criar nova reserva (${errIns.message}) e revert também falhou (${errRevert.message}). A reserva ${existente.id} ficou marcada como "substituido" — peça ao admin para restaurar manualmente.`,
          revertFalhou: true,
          existenteId: existente.id,
        },
        { status: 500 },
      );
    }
    return NextResponse.json(
      { erro: `Falha ao criar nova reserva: ${errIns.message}` },
      { status: 500 },
    );
  }

  // 3) Enfileira emails para os envolvidos no existente
  const veiculoEmail = {
    id: veiculo.id,
    placa: veiculo.placa,
    nome:
      [veiculo.marca, veiculo.modelo].filter(Boolean).join(" ").trim() ||
      veiculo.modelo,
  };
  const ids = new Set<string>();
  ids.add(existente.solicitante_id);
  if (existente.motorista_id) ids.add(existente.motorista_id);
  for (const p of (Array.isArray(existente.passageiros)
    ? existente.passageiros
    : []) as Passageiro[]) {
    if (p?.tipo === "usuario") ids.add(p.usuarioId);
  }

  // Notificação interna (sino) — quem perdeu a reserva fica sabendo na hora.
  await inserirNotificacoes(
    admin,
    Array.from(ids).map((destinatarioId) => ({
      destinatarioId,
      tipo: "reserva_substituida" as const,
      titulo: "Reserva substituída por prioridade",
      mensagem:
        resumoReservaServer({
          inicio: timestamptzParaIsoLocal(existente.inicio),
          fim: timestamptzParaIsoLocal(existente.fim),
          diaTodo: existente.dia_todo,
          destino: existente.destino,
          veiculoPlaca: veiculoEmail.placa,
          veiculoNome: veiculoEmail.nome,
        }) +
        `\nSubstituída por: ${novoSolic.nome}` +
        (novoSolic.telefone || novoSolic.email
          ? `\nContato: ${novoSolic.telefone || novoSolic.email}`
          : ""),
      agendamentoId: existente.id,
      veiculoId: veiculo.id,
    })),
    ator.profileId,
  );

  let emailsEnfileirados = 0;
  let emailsEnviados = 0;
  if (ids.size > 0) {
    const { data: destinatariosPerfil } = await admin
      .from("profiles")
      .select("id, nome, email")
      .in("id", Array.from(ids));
    const destinatarios = (destinatariosPerfil ?? [])
      .filter((p) => !!p.email)
      .map((p) => ({ email: p.email, nome: p.nome, profileId: p.id }));

    if (destinatarios.length > 0) {
      // Status atual da frota: veículos equivalentes (mesma secretaria + CNH,
      // disponíveis) que estão LIVRES na janela da reserva substituída — para
      // o destinatário saber o que pode reservar no lugar.
      const alternativas = await alternativasLivres(
        admin,
        veiculo.secretaria_id,
        veiculo.cnh_exigida,
        veiculo.id,
        existente.inicio,
        existente.fim,
      );

      await enfileirarEmailLote(destinatarios, {
        tipoEvento: "agendamento_cancelado",
        assunto: `Reserva substituída — veículo ${veiculoEmail.placa}`,
        payload: {
          reserva: {
            id: existente.id,
            inicio: timestamptzParaIsoLocal(existente.inicio),
            fim: timestamptzParaIsoLocal(existente.fim),
            diaTodo: existente.dia_todo,
            destino: existente.destino,
            finalidade: existente.finalidade,
          },
          veiculo: veiculoEmail,
          cancelamento: {
            origem: "hierarquia",
            porQuem: novoSolic.nome,
            cargoQuemCancelou: novoSolic.cargo || undefined,
            contatoQuemCancelou:
              novoSolic.telefone || novoSolic.email || undefined,
          },
          alternativas,
        },
        agendamentoId: existente.id,
        veiculoId: veiculo.id,
      });
      emailsEnfileirados = destinatarios.length;

      try {
        const resumo = await processarFila({ limite: emailsEnfileirados });
        emailsEnviados = resumo.enviados;
      } catch (e) {
        console.error("Dispatcher falhou (será reprocessado pelo cron):", e);
      }
    }
  }

  return NextResponse.json({
    ok: true,
    novoId,
    emailsEnfileirados,
    emailsEnviados,
  });
}
