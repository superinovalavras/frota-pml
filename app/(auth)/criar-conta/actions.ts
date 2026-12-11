"use server";

import { criarSupabaseAdmin } from "@/lib/supabase/server";

export type EstadoCriarConta =
  | { erro: string }
  | { ok: true }
  | null;

/** Contas esperando liberação ao mesmo tempo. Passou disso, a página para
 *  de aceitar pedidos: protege contra alguém criando contas em massa. */
const LIMITE_PENDENTES = 40;

/** Bloqueio "para sempre" do Supabase Auth (o mesmo da conta desativada). */
const BLOQUEADA = "876000h";

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Confere os dois dígitos verificadores do CPF. */
function cpfValido(d: string): boolean {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  for (const n of [9, 10]) {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const dv = ((soma * 10) % 11) % 10;
    if (dv !== Number(d[n])) return false;
  }
  return true;
}

/**
 * "Criar conta": a pessoa escolhe a própria senha, mas a conta nasce
 * BLOQUEADA e sem perfil. Vira um pedido (0047) que aparece na Equipe para
 * quem cadastra pessoas na secretaria escolhida. Só depois de liberada a
 * pessoa consegue entrar.
 */
export async function criarConta(
  _prev: EstadoCriarConta,
  formData: FormData,
): Promise<EstadoCriarConta> {
  // Campo escondido: gente não vê nem preenche; robô costuma preencher.
  if (String(formData.get("site") ?? "")) return { ok: true };

  const nome = String(formData.get("nome") ?? "").trim().replace(/\s+/g, " ");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const telefone = String(formData.get("telefone") ?? "").trim();
  const cpf = String(formData.get("cpf") ?? "").replace(/\D/g, "");
  const masp = String(formData.get("masp") ?? "").replace(/\D/g, "");
  const cargo = String(formData.get("cargo") ?? "").trim().replace(/\s+/g, " ");
  const secretariaId = String(formData.get("secretaria") ?? "").trim();
  const mensagem = String(formData.get("mensagem") ?? "").trim();
  const senha = String(formData.get("senha") ?? "");
  const confirmar = String(formData.get("confirmar") ?? "");

  if (nome.length < 3 || !nome.includes(" ")) {
    return { erro: "Informe seu nome completo." };
  }
  if (nome.length > 120) return { erro: "O nome está longo demais." };
  if (!EMAIL_VALIDO.test(email) || email.length > 160) {
    return { erro: "Informe um e-mail válido." };
  }
  if (!cpfValido(cpf)) return { erro: "Confira o CPF: ele não é válido." };
  if (masp.length < 3 || masp.length > 20) {
    return { erro: "Informe o seu MASP (só números)." };
  }
  if (cargo.length < 2 || cargo.length > 100) return { erro: "Informe o seu cargo." };
  if (!secretariaId) return { erro: "Escolha a secretaria onde você trabalha." };
  if (senha.length < 6) {
    return { erro: "A senha precisa ter pelo menos 6 caracteres." };
  }
  if (senha !== confirmar) return { erro: "As duas senhas não são iguais." };

  const admin = criarSupabaseAdmin();

  const { data: sec } = await admin
    .from("secretarias")
    .select("id")
    .eq("id", secretariaId)
    .maybeSingle();
  if (!sec) return { erro: "Escolha a secretaria onde você trabalha." };

  const { data: jaPediu } = await admin
    .from("pedidos_acesso")
    .select("id")
    .eq("email", email)
    .maybeSingle();
  if (jaPediu) {
    return {
      erro: "Já existe um pedido com esse e-mail. Ele aparece para quem libera os acessos da sua secretaria.",
    };
  }

  const { data: temPerfil } = await admin
    .from("profiles")
    .select("id")
    // Sem curingas: "_" e "%" valem como letra mesmo.
    .ilike("email", email.replace(/[\\%_]/g, (c) => `\\${c}`))
    .limit(1)
    .maybeSingle();
  if (temPerfil) {
    return {
      erro: "Esse e-mail já tem cadastro. Entre pela tela de login ou use \"Esqueci minha senha\".",
    };
  }

  // CPF ou MASP já cadastrados (o CPF pode estar gravado com ou sem pontos).
  const cpfFormatado = `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`;
  const { data: mesmoDoc } = await admin
    .from("profiles")
    .select("id")
    .or(`cpf.eq.${cpf},cpf.eq.${cpfFormatado},masp.eq.${masp}`)
    .limit(1)
    .maybeSingle();
  const { data: pedidoDoc } = await admin
    .from("pedidos_acesso")
    .select("id")
    .or(`cpf.eq.${cpf},masp.eq.${masp}`)
    .limit(1)
    .maybeSingle();
  if (mesmoDoc || pedidoDoc) {
    return {
      erro: "Esse CPF ou MASP já tem cadastro. Entre pela tela de login (dá para usar o CPF ou o MASP) ou fale com quem cuida da sua equipe.",
    };
  }

  const { count } = await admin
    .from("pedidos_acesso")
    .select("id", { count: "exact", head: true });
  if ((count ?? 0) >= LIMITE_PENDENTES) {
    return {
      erro: "Há muitos pedidos esperando liberação agora. Tente mais tarde ou peça seu cadastro a quem cuida da sua equipe.",
    };
  }

  const { data: criado, error } = await admin.auth.admin.createUser({
    email,
    password: senha,
    email_confirm: true,
    ban_duration: BLOQUEADA,
    user_metadata: { nome },
  });
  if (error || !criado.user) {
    const jaExiste = /already|registered|exists/i.test(error?.message ?? "");
    return {
      erro: jaExiste
        ? "Esse e-mail já tem uma conta. Entre pela tela de login ou use \"Esqueci minha senha\"."
        : "Não foi possível criar a conta agora. Tente de novo em instantes.",
    };
  }

  const { error: errPedido } = await admin.from("pedidos_acesso").insert({
    auth_user_id: criado.user.id,
    nome,
    email,
    cpf,
    masp,
    cargo,
    telefone: telefone.slice(0, 40) || null,
    secretaria_id: secretariaId,
    mensagem: mensagem.slice(0, 500) || null,
  });
  if (errPedido) {
    // Sem o pedido ninguém veria a conta: desfaz.
    await admin.auth.admin.deleteUser(criado.user.id);
    return { erro: "Não foi possível criar a conta agora. Tente de novo em instantes." };
  }

  return { ok: true };
}
