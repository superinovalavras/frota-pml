"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { criarSupabaseAdmin, criarSupabaseServer } from "@/lib/supabase/server";
import { usuarioToRow } from "@/lib/data/mappers";
import type { Database } from "@/lib/supabase/types";
import type { Usuario } from "@/lib/mock/types";
import { FROTA_GERAL, formasDaChave } from "@/lib/permissoes";
import {
  gerarSenhaProvisoria,
  MARCA_TROCAR_SENHA,
} from "@/lib/auth/senha-provisoria";

/**
 * Contas novas e senhas resetadas recebem uma senha provisória sorteada
 * (lib/auth/senha-provisoria.ts), entregue por quem cadastrou/resetou. A
 * conta fica marcada e a pessoa cria a própria senha no primeiro acesso.
 */

export type ResultadoUsuario =
  | { ok: true; senhaInicial?: string }
  | { ok: false; erro: string };

type Admin = SupabaseClient<Database>;

type Autorizado = {
  ok: true;
  admin: Admin;
  atorProfileId: string;
  master: boolean;
  /** Hierarquia da função do ator (menor = mais alta). */
  hierarquia: number;
};

async function obterAtor(): Promise<Autorizado | { ok: false; erro: string }> {
  const supa = await criarSupabaseServer();
  const { data: auth } = await supa.auth.getUser();
  if (!auth.user) return { ok: false, erro: "Não autenticado." };
  const admin = criarSupabaseAdmin();
  const { data: ator } = await admin
    .from("profiles")
    .select("id, perfil, master, hierarquia, ativo")
    .eq("auth_user_id", auth.user.id)
    .maybeSingle();
  if (!ator) return { ok: false, erro: "Perfil não encontrado." };
  if (ator.ativo === false) return { ok: false, erro: "Cadastro desativado." };
  return {
    ok: true,
    admin,
    atorProfileId: ator.id,
    master: ator.master === true || ator.perfil === "master",
    hierarquia: ator.hierarquia ?? 999,
  };
}

async function exigirMaster(): Promise<Autorizado | { ok: false; erro: string }> {
  const aut = await obterAtor();
  if (!aut.ok) return aut;
  if (!aut.master) {
    return { ok: false, erro: "Apenas o Master pode fazer isto." };
  }
  return aut;
}

/** O ator gere esta unidade? (regra do banco, migration 0020). Erro = não. */
async function gereUnidade(
  aut: Autorizado,
  sec: string,
  sup: string | null,
): Promise<boolean> {
  if (aut.master) return true;
  const { data, error } = await aut.admin.rpc("gere_unidade_de", {
    pid: aut.atorProfileId,
    sec,
    sup,
  });
  if (error) {
    console.warn("gere_unidade_de falhou", error.message);
    return false;
  }
  return data === true;
}

const SEM_PERMISSAO_PESSOA =
  "Você só pode alterar pessoas das unidades pelas quais é responsável.";

type PermPessoa = "nucleo.pessoas_cadastrar" | "nucleo.pessoas_editar" | "nucleo.pessoas_desativar";

/** Permissão avulsa para a unidade (migration 0023). Erro = não. */
async function temPermissaoNaUnidade(
  aut: Autorizado,
  perm: PermPessoa,
  sec: string,
  sup: string | null,
): Promise<boolean> {
  const { data, error } = await aut.admin.rpc("pode_de", {
    pid: aut.atorProfileId,
    perm,
    sec,
    sup,
  });
  if (error) {
    console.warn("pode_de falhou", error.message);
    return false;
  }
  return data === true;
}

/**
 * Se a pessoa é responsável por alguma unidade, o ator gere uma unidade
 * ESTRITAMENTE acima de cada uma delas? (Mesma regra de quem nomeia
 * responsáveis, 0019.) Assim um corresponsável não edita o colega nem a si
 * mesmo, e o gestor de baixo não edita o de cima. Quem não é responsável
 * passa direto. Erro na consulta = não.
 */
async function gereAcimaDosCargos(
  aut: Autorizado,
  alvoId: string,
): Promise<boolean> {
  if (aut.master) return true;
  const { data: cargos, error } = await aut.admin
    .from("unidade_responsaveis")
    .select("secretaria_id, superintendencia_id")
    .eq("profile_id", alvoId);
  if (error) {
    console.warn("unidade_responsaveis falhou", error.message);
    return false;
  }
  for (const c of cargos ?? []) {
    // Responsável pela secretaria inteira: só o Master.
    if (!c.superintendencia_id) return false;
    const { data: sup } = await aut.admin
      .from("superintendencias")
      .select("parent_id")
      .eq("id", c.superintendencia_id)
      .maybeSingle();
    if (!(await gereUnidade(aut, c.secretaria_id, sup?.parent_id ?? null))) {
      return false;
    }
  }
  return true;
}

type AlvoPessoa = {
  id: string;
  secretaria_id: string;
  superintendencia_id: string | null;
  master: boolean | null;
  perfil: string;
  hierarquia?: number | null;
};

/**
 * Como o ator chega a esta pessoa? "gestor" = gere a unidade dela;
 * "permissao" = só pela permissão avulsa (com os limites da fase 3);
 * string = motivo da recusa.
 */
async function acessoAPessoa(
  aut: Autorizado,
  alvo: AlvoPessoa,
  perm: PermPessoa,
): Promise<"gestor" | "permissao" | string> {
  if (aut.master) return "gestor";
  if (alvo.master || alvo.perfil === "master") {
    return "Só o Master altera o cadastro de um Master.";
  }
  const { data: frota } = await aut.admin
    .from("permissoes_usuario")
    .select("profile_id")
    .eq("profile_id", alvo.id)
    .in("permissao", formasDaChave(FROTA_GERAL))
    .limit(1);
  if (frota && frota.length > 0) {
    return "Só o Master altera quem tem a gestão da frota geral.";
  }
  if (await gereUnidade(aut, alvo.secretaria_id, alvo.superintendencia_id)) {
    if (!(await gereAcimaDosCargos(aut, alvo.id))) {
      return "Só quem gere a unidade de cima altera um responsável (ou o Master).";
    }
    return "gestor";
  }
  if (
    !(await temPermissaoNaUnidade(
      aut,
      perm,
      alvo.secretaria_id,
      alvo.superintendencia_id,
    ))
  ) {
    return SEM_PERMISSAO_PESSOA;
  }
  // Limites de quem só tem a permissão avulsa (decisão do Ramon, fase 3).
  if (alvo.id === aut.atorProfileId) {
    return "Você não pode alterar o seu próprio cadastro por aqui. Use o Perfil.";
  }
  const { data: resp } = await aut.admin.rpc("eh_responsavel_de", {
    pid: alvo.id,
  });
  if (resp === true) {
    return "Só quem gere a unidade altera um responsável.";
  }
  if ((alvo.hierarquia ?? 999) < aut.hierarquia) {
    return "Você não pode alterar alguém de função mais alta que a sua.";
  }
  return "permissao";
}

/**
 * Resetar senha (decisão P12 de 12/12/2026, migration 0046): só o Master ou
 * quem recebeu dele a permissão "Resetar senha", na unidade da pessoa e
 * abaixo. Nunca a si mesmo, a um Master, a um responsável, a quem tem a
 * frota geral nem a alguém de função mais alta. Ser responsável ou ter
 * "Editar pessoas" não basta mais.
 */
async function podeResetarSenha(
  aut: Autorizado,
  alvo: AlvoPessoa,
): Promise<string | null> {
  if (aut.master) return null;
  if (alvo.id === aut.atorProfileId) {
    return "Para trocar a sua senha, use o Perfil.";
  }
  const { data, error } = await aut.admin.rpc("pode_resetar_senha_de", {
    pid: aut.atorProfileId,
    alvo: alvo.id,
  });
  if (error) {
    console.warn("pode_resetar_senha_de falhou", error.message);
    return "Não foi possível conferir a permissão. Tente novamente.";
  }
  if (data !== true) {
    return "Só o Master, ou quem recebeu dele a permissão \"Resetar senha\", reseta a senha de colegas da unidade. Responsáveis e quem tem a frota geral: só o Master.";
  }
  if ((alvo.hierarquia ?? 999) < aut.hierarquia) {
    return "Você não pode resetar a senha de alguém de função mais alta que a sua.";
  }
  return null;
}

async function acharAuthPorEmail(
  admin: Admin,
  email: string,
): Promise<string | null> {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error || !data) return null;
    const u = data.users.find((x) => x.email?.toLowerCase() === email);
    if (u) return u.id;
    if (data.users.length < 200) return null;
  }
}

/**
 * Cria/edita um usuário (perfil) pelo Master, gerenciando a CONTA DE LOGIN:
 *   - usuário novo com e-mail → cria conta no Supabase Auth (senha padrão) e
 *     grava auth_user_id (sem isso a pessoa não consegue logar);
 *   - e-mail alterado → sincroniza no Auth (senão o login continua pedindo o
 *     e-mail antigo).
 */
export async function salvarUsuarioAdmin(
  usuario: Usuario,
): Promise<ResultadoUsuario> {
  const aut = await obterAtor();
  if (!aut.ok) return aut;
  const admin = aut.admin;

  const { data: existente } = await admin
    .from("profiles")
    .select(
      "id, auth_user_id, email, secretaria_id, superintendencia_id, master, perfil, funcao_id, hierarquia",
    )
    .eq("id", usuario.id)
    .maybeSingle();

  // Gestor: a pessoa (antes) e a unidade nova têm de estar no galho dele, e
  // ele não dá funções de Master nem de Portaria. Quem só tem a permissão
  // avulsa (cadastrar/editar pessoas) tem ainda os limites da fase 3.
  if (!aut.master) {
    const perm: PermPessoa = existente ? "nucleo.pessoas_editar" : "nucleo.pessoas_cadastrar";
    let soPermissao = !existente;
    if (existente) {
      const r = await acessoAPessoa(aut, existente, perm);
      if (r !== "gestor" && r !== "permissao") return { ok: false, erro: r };
      soPermissao = r === "permissao";
    }
    const destinoSup = usuario.superintendenciaId ?? null;
    if (await gereUnidade(aut, usuario.secretariaId, destinoSup)) {
      if (!existente) soPermissao = false;
    } else if (
      !(await temPermissaoNaUnidade(aut, perm, usuario.secretariaId, destinoSup))
    ) {
      return { ok: false, erro: SEM_PERMISSAO_PESSOA };
    } else {
      soPermissao = true;
    }
    if (usuario.funcaoId !== existente?.funcao_id) {
      const { data: funcao } = await admin
        .from("funcoes")
        .select("nivel_acesso, eh_master, hierarquia")
        .eq("id", usuario.funcaoId)
        .maybeSingle();
      if (
        !funcao ||
        funcao.eh_master ||
        funcao.nivel_acesso === "master" ||
        funcao.nivel_acesso === "portaria"
      ) {
        return {
          ok: false,
          erro: "Só o Master atribui as funções de Master e de Portaria.",
        };
      }
      // Vale para quem gere a unidade e para quem tem a permissão avulsa;
      // só o Master fica de fora.
      if (!aut.master && funcao.hierarquia < aut.hierarquia) {
        return {
          ok: false,
          erro: "Você não pode dar uma função mais alta que a sua.",
        };
      }
    }
  }

  let authUserId: string | null = existente?.auth_user_id ?? null;
  let senhaInicial: string | undefined;
  const email = (usuario.email ?? "").trim().toLowerCase();

  if (email) {
    if (!authUserId) {
      const achado = await acharAuthPorEmail(admin, email);
      if (achado) {
        authUserId = achado;
      } else {
        const provisoria = gerarSenhaProvisoria();
        const { data, error } = await admin.auth.admin.createUser({
          email,
          password: provisoria,
          email_confirm: true,
          user_metadata: { nome: usuario.nome },
          app_metadata: { [MARCA_TROCAR_SENHA]: true },
        });
        if (error) {
          return { ok: false, erro: `Falha ao criar o login: ${error.message}` };
        }
        authUserId = data.user.id;
        senhaInicial = provisoria;
      }
    } else if ((existente?.email ?? "").toLowerCase() !== email) {
      const { error } = await admin.auth.admin.updateUserById(authUserId, {
        email,
        email_confirm: true,
      });
      if (error) {
        return {
          ok: false,
          erro: `Falha ao atualizar o e-mail de login: ${error.message}`,
        };
      }
    }
  }

  const row = { ...usuarioToRow(usuario), auth_user_id: authUserId };
  const { error: errUp } = await admin.from("profiles").upsert(row);
  if (errUp) {
    return { ok: false, erro: `Falha ao salvar usuário: ${errUp.message}` };
  }

  // Conta criada pela própria pessoa (0047): com o perfil salvo, a conta é
  // desbloqueada e o pedido sai da fila. As permissões já foram conferidas
  // acima para a unidade de destino.
  if (authUserId) {
    const { data: pedido } = await admin
      .from("pedidos_acesso")
      .select("id")
      .eq("auth_user_id", authUserId)
      .maybeSingle();
    if (pedido) {
      const { error: errLib } = await admin.auth.admin.updateUserById(authUserId, {
        ban_duration: "none",
      });
      if (errLib) {
        return {
          ok: false,
          erro: `Cadastro salvo, mas o login não foi liberado: ${errLib.message}. Tente salvar de novo.`,
        };
      }
      await admin.from("pedidos_acesso").delete().eq("id", pedido.id);
    }
  }

  return { ok: true, senhaInicial };
}

/* ------------------------------------------------------------------ */
/* Pedidos de acesso (0047): contas criadas pela própria pessoa        */
/* ------------------------------------------------------------------ */

export type PedidoAcesso = {
  id: string;
  nome: string;
  email: string;
  cpf: string;
  masp: string;
  cargo: string;
  telefone: string | null;
  secretariaId: string | null;
  mensagem: string | null;
  criadoEm: string;
};

/**
 * O ator recebe pedidos desta secretaria? Master sempre; os demais se gerem
 * ou podem cadastrar pessoas na secretaria ou em alguma subdivisão dela.
 * Pedido sem secretaria (apagada depois): só o Master.
 */
async function recebePedidosDe(aut: Autorizado, sec: string | null): Promise<boolean> {
  if (aut.master) return true;
  if (!sec) return false;
  if (await gereUnidade(aut, sec, null)) return true;
  if (await temPermissaoNaUnidade(aut, "nucleo.pessoas_cadastrar", sec, null)) return true;
  const { data: subs } = await aut.admin
    .from("superintendencias")
    .select("id")
    .eq("secretaria_id", sec);
  for (const s of subs ?? []) {
    if (await gereUnidade(aut, sec, s.id)) return true;
    if (await temPermissaoNaUnidade(aut, "nucleo.pessoas_cadastrar", sec, s.id)) return true;
  }
  return false;
}

/** Pedidos de acesso que o ator pode liberar ou recusar. */
export async function listarPedidosAcesso(): Promise<PedidoAcesso[]> {
  const aut = await obterAtor();
  if (!aut.ok) return [];
  const { data } = await aut.admin
    .from("pedidos_acesso")
    .select("id, nome, email, cpf, masp, cargo, telefone, secretaria_id, mensagem, criado_em")
    .order("criado_em");
  const cache = new Map<string | null, boolean>();
  const visiveis: PedidoAcesso[] = [];
  for (const p of data ?? []) {
    if (!cache.has(p.secretaria_id)) {
      cache.set(p.secretaria_id, await recebePedidosDe(aut, p.secretaria_id));
    }
    if (!cache.get(p.secretaria_id)) continue;
    visiveis.push({
      id: p.id,
      nome: p.nome,
      email: p.email,
      cpf: p.cpf,
      masp: p.masp,
      cargo: p.cargo,
      telefone: p.telefone,
      secretariaId: p.secretaria_id,
      mensagem: p.mensagem,
      criadoEm: p.criado_em,
    });
  }
  return visiveis;
}

/** Recusa o pedido: apaga a conta de login (o pedido vai junto). */
export async function recusarPedidoAcesso(
  pedidoId: string,
): Promise<{ ok: true } | { ok: false; erro: string }> {
  const aut = await obterAtor();
  if (!aut.ok) return aut;
  const { data: pedido } = await aut.admin
    .from("pedidos_acesso")
    .select("id, auth_user_id, secretaria_id")
    .eq("id", pedidoId)
    .maybeSingle();
  if (!pedido) return { ok: false, erro: "Esse pedido não existe mais." };
  if (!(await recebePedidosDe(aut, pedido.secretaria_id))) {
    return { ok: false, erro: "Você não cuida dos acessos dessa secretaria." };
  }
  // Por garantia: nunca apaga uma conta que já tem perfil.
  const { data: perfil } = await aut.admin
    .from("profiles")
    .select("id")
    .eq("auth_user_id", pedido.auth_user_id)
    .maybeSingle();
  if (perfil) {
    await aut.admin.from("pedidos_acesso").delete().eq("id", pedido.id);
    return { ok: true };
  }
  const { error } = await aut.admin.auth.admin.deleteUser(pedido.auth_user_id);
  if (error) return { ok: false, erro: `Não foi possível recusar: ${error.message}` };
  await aut.admin.from("pedidos_acesso").delete().eq("id", pedido.id);
  return { ok: true };
}

export type ResultadoReset =
  | { ok: true; senhaTemporaria: string }
  | { ok: false; erro: string };

/**
 * Reseta a senha de alguém: sorteia uma senha provisória, que a pessoa troca
 * no primeiro acesso.
 *
 * É o plano B do "Esqueci minha senha": atende quem não consegue abrir a
 * própria caixa de e-mail. Quem resetou dita a senha à pessoa.
 */
export async function resetarSenhaUsuario(
  usuarioId: string,
): Promise<ResultadoReset> {
  const aut = await obterAtor();
  if (!aut.ok) return aut;
  const { admin } = aut;

  const { data: alvo } = await admin
    .from("profiles")
    .select(
      "id, auth_user_id, email, secretaria_id, superintendencia_id, master, perfil, hierarquia",
    )
    .eq("id", usuarioId)
    .maybeSingle();

  if (!alvo) return { ok: false, erro: "Pessoa não encontrada." };
  const motivo = await podeResetarSenha(aut, alvo);
  if (motivo) return { ok: false, erro: motivo };

  if (!alvo.auth_user_id) {
    return {
      ok: false,
      erro: alvo.email
        ? "Este usuário ainda não tem conta de login. Abra o cadastro e salve para criá-la."
        : "Este usuário não tem e-mail cadastrado, então não possui login.",
    };
  }

  const senhaTemporaria = gerarSenhaProvisoria();
  const { error } = await admin.auth.admin.updateUserById(alvo.auth_user_id, {
    password: senhaTemporaria,
    app_metadata: { [MARCA_TROCAR_SENHA]: true },
  });
  if (error) {
    return { ok: false, erro: `Falha ao redefinir a senha: ${error.message}` };
  }

  return { ok: true, senhaTemporaria };
}

/**
 * Desativa/reativa uma pessoa (migration 0023). Desativada não loga: o login
 * fica bloqueado no Auth (ban) e as permissões avulsas dela caem (trigger).
 * Pode: Master, quem gere a unidade dela ou quem tem "desativar pessoas"
 * (com os limites da fase 3). Ninguém desativa a si mesmo.
 */
export async function definirAtivoUsuario(
  usuarioId: string,
  ativo: boolean,
): Promise<{ ok: true } | { ok: false; erro: string }> {
  const aut = await obterAtor();
  if (!aut.ok) return aut;
  const { admin } = aut;
  if (usuarioId === aut.atorProfileId) {
    return { ok: false, erro: "Você não pode desativar a si mesmo." };
  }
  const { data: alvo } = await admin
    .from("profiles")
    .select(
      "id, auth_user_id, secretaria_id, superintendencia_id, master, perfil, hierarquia",
    )
    .eq("id", usuarioId)
    .maybeSingle();
  if (!alvo) return { ok: false, erro: "Usuário não encontrado." };
  const r = await acessoAPessoa(aut, alvo, "nucleo.pessoas_desativar");
  if (r !== "gestor" && r !== "permissao") return { ok: false, erro: r };

  if (alvo.auth_user_id) {
    const { error } = await admin.auth.admin.updateUserById(alvo.auth_user_id, {
      // ~100 anos = bloqueado até reativar; "none" desfaz.
      ban_duration: ativo ? "none" : "876000h",
    });
    if (error) {
      return { ok: false, erro: `Falha ao bloquear o login: ${error.message}` };
    }
  }
  const { error } = await admin
    .from("profiles")
    .update({ ativo })
    .eq("id", usuarioId);
  if (error) {
    return { ok: false, erro: `Falha ao salvar: ${error.message}` };
  }
  return { ok: true };
}

/**
 * Promove/rebaixa um usuário a Master. Grava a marca `profiles.master`
 * (migration 0020), separada da função: o banco recalcula `perfil` sozinho
 * (master → 'master'; senão, o nível da função). Trocar a função depois não
 * apaga mais o Master.
 *
 * Pode haver vários masters. Regra de segurança: o master logado NÃO pode
 * rebaixar a si mesmo (evita trancar-se fora do sistema).
 */
export async function definirMaster(
  usuarioId: string,
  ehMaster: boolean,
): Promise<{ ok: true } | { ok: false; erro: string }> {
  const aut = await exigirMaster();
  if (!aut.ok) return aut;
  const { admin, atorProfileId } = aut;

  if (!ehMaster && usuarioId === atorProfileId) {
    return {
      ok: false,
      erro: "Você não pode remover o seu próprio acesso Master.",
    };
  }

  const { data, error: errUp } = await admin
    .from("profiles")
    .update({ master: ehMaster })
    .eq("id", usuarioId)
    .select("id");
  if (errUp) {
    return { ok: false, erro: `Falha ao atualizar acesso: ${errUp.message}` };
  }
  if (!data || data.length === 0) {
    return { ok: false, erro: "Usuário não encontrado." };
  }

  return { ok: true };
}
