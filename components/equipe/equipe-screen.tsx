"use client";

import { useMemo, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Car,
  Shield,
  IdCard,
  KeyRound,
  Truck,
  Network,
  ShieldCheck,
  UserX,
  UserCheck,
  Users,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { temCnhValida } from "@/lib/agendamento-utils";
import { useConfirmacao } from "@/components/confirmacao-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useUsuarios } from "@/lib/store/usuarios-context";
import { useFuncoes } from "@/lib/store/funcoes-context";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { useSuperintendencias } from "@/lib/store/superintendencias-context";
import { useAcesso } from "@/lib/store/acesso-context";
import { UsuarioForm } from "@/components/admin/usuario-form";
import {
  definirAtivoUsuario,
  resetarSenhaUsuario,
} from "@/app/(dashboard)/admin/actions";
import { usePerfil } from "@/lib/perfil-context";
import {
  PermissoesDialog,
  permissoesDe,
  usePodeConceder,
} from "@/components/equipe/permissoes-pessoa";
import { ROTULO_PERMISSAO, type Permissao } from "@/lib/permissoes";
import { USUARIO_MASTER_ID } from "@/lib/mock/usuarios";
import { chaveUnidade, opcoesDeUnidade } from "@/lib/unidades";
import type { Usuario } from "@/lib/mock/types";

const TODAS = "_todas";

/**
 * Equipe: as pessoas do galho de quem está logado (a unidade pela qual é
 * responsável e tudo abaixo). O Master vê todo mundo. Gestor não mexe em
 * Master nem em quem tem a frota geral — esses ficam só para consulta.
 *
 * Fase 3 (migration 0023): quem recebeu permissão avulsa de pessoas vê as
 * pessoas da própria unidade e abaixo, com limites (não mexe em
 * responsáveis, em si mesmo nem em função mais alta que a sua). A aba
 * Permissões é dos responsáveis: liga/desliga permissões e mostra histórico.
 */
const PERMS_PESSOAS: Permissao[] = [
  "pessoas_cadastrar",
  "pessoas_editar",
  "pessoas_desativar",
];

export function EquipeScreen() {
  const { usuarios, remover, recarregar: recarregarUsuarios } = useUsuarios();
  const { buscarPorId: buscarFuncao } = useFuncoes();
  const { orgaos, buscarPorId: buscarOrgao } = useOrgaos();
  const { superintendencias, buscarPorId: buscarSub } = useSuperintendencias();
  const { confirmar, avisar } = useConfirmacao();
  const acesso = useAcesso();
  const { usuario: eu } = usePerfil();
  const podeConceder = usePodeConceder();
  const [aba, setAba] = useState("pessoas");
  const [permissoesDeQuem, setPermissoesDeQuem] = useState<Usuario | null>(null);
  const [mudandoAtivo, setMudandoAtivo] = useState<string | null>(null);
  const [editando, setEditando] = useState<Usuario | null>(null);
  const [criando, setCriando] = useState(false);
  const [busca, setBusca] = useState("");
  const [unidade, setUnidade] = useState(TODAS);
  const [resetandoId, setResetandoId] = useState<string | null>(null);

  // Vê a pessoa: gere a unidade dela ou tem alguma permissão de pessoas.
  const doGalho = useMemo(
    () =>
      acesso.ehMaster
        ? usuarios
        : usuarios.filter((u) =>
            PERMS_PESSOAS.some((p) =>
              acesso.pode(p, u.secretariaId, u.superintendenciaId),
            ),
          ),
    [usuarios, acesso],
  );

  const opcoesUnidade = useMemo(
    () =>
      opcoesDeUnidade(orgaos, superintendencias, (sec, sup) =>
        PERMS_PESSOAS.some((p) => acesso.pode(p, sec, sup)),
      ),
    [orgaos, superintendencias, acesso],
  );

  /** Aba Permissões: quem eu posso dar permissão (responsável pela unidade). */
  const concediveis = useMemo(
    () =>
      doGalho
        .filter((u) => podeConceder(u))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [doGalho, podeConceder],
  );
  const mostraAbaPermissoes = acesso.ehMaster || acesso.ehResponsavel;
  const podeCadastrar = acesso.ehMaster || acesso.temAlguma("pessoas_cadastrar");

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return doGalho
      .filter(
        (u) =>
          unidade === TODAS ||
          chaveUnidade(u.secretariaId, u.superintendenciaId) === unidade,
      )
      .filter(
        (u) =>
          !termo ||
          [u.nome, u.cpf, u.masp, u.email, u.cargo].some((v) =>
            (v ?? "").toLowerCase().includes(termo),
          ),
      )
      .sort((a, b) => {
        if (a.hierarquia !== b.hierarquia) return a.hierarquia - b.hierarquia;
        return a.nome.localeCompare(b.nome, "pt-BR");
      });
  }, [doGalho, busca, unidade]);

  /** Gestor (não Master) só consulta Master e quem tem a frota geral. */
  function protegido(u: Usuario): boolean {
    if (acesso.ehMaster) return false;
    return u.perfil === "master" || acesso.dados.frotaGeral.has(u.id);
  }

  /**
   * Responsável só é alterado por quem gere uma unidade ESTRITAMENTE acima
   * de cada unidade dele (ou o Master) — espelho do servidor.
   */
  function gereAcimaDosCargos(u: Usuario): boolean {
    if (acesso.ehMaster) return true;
    return acesso.dados.responsaveis
      .filter((x) => x.profileId === u.id)
      .every((x) => {
        if (!x.superintendenciaId) return false;
        const pai =
          superintendencias.find((s) => s.id === x.superintendenciaId)
            ?.parentId ?? null;
        return acesso.gereUnidade(x.secretariaId, pai);
      });
  }

  /**
   * Pode `perm` nesta pessoa? Quem gere a unidade dela, sim. Só com a
   * permissão avulsa: não em si mesmo, em responsável nem em função mais
   * alta. O servidor confere de novo (admin/actions.ts).
   */
  function podeNaPessoa(u: Usuario, perm: Permissao): boolean {
    if (protegido(u)) return false;
    if (acesso.gereUnidade(u.secretariaId, u.superintendenciaId)) {
      return gereAcimaDosCargos(u);
    }
    if (!acesso.pode(perm, u.secretariaId, u.superintendenciaId)) return false;
    if (u.id === eu.id) return false;
    if (acesso.dados.responsaveis.some((x) => x.profileId === u.id)) return false;
    return u.hierarquia >= eu.hierarquia;
  }

  async function alternarAtivo(u: Usuario) {
    const desativar = u.ativo !== false;
    const ok = await confirmar({
      titulo: desativar ? `Desativar "${u.nome}"?` : `Reativar "${u.nome}"?`,
      mensagem: desativar
        ? "A pessoa não consegue mais entrar no sistema e as permissões avulsas dela caem. As reservas e o histórico ficam. Dá para reativar depois."
        : "A pessoa volta a entrar com a senha que já tinha.",
      destrutivo: desativar,
      rotuloOk: desativar ? "Desativar" : "Reativar",
    });
    if (!ok) return;
    setMudandoAtivo(u.id);
    try {
      const r = await definirAtivoUsuario(u.id, !desativar);
      if (!r.ok) {
        await avisar({ titulo: "Não foi possível", mensagem: r.erro });
        return;
      }
      await recarregarUsuarios();
      acesso.recarregar();
    } finally {
      setMudandoAtivo(null);
    }
  }

  async function tentarRemover(u: Usuario) {
    if (u.id === USUARIO_MASTER_ID) {
      await avisar({
        titulo: "Não é possível excluir",
        mensagem: "O usuário Master não pode ser removido.",
      });
      return;
    }
    const ok = await confirmar({
      titulo: `Excluir "${u.nome}"?`,
      mensagem:
        "O cadastro deste usuário será removido. Reservas em andamento que o referenciam ficarão sem solicitante/motorista.",
      destrutivo: true,
      rotuloOk: "Excluir",
    });
    if (ok) remover(u.id);
  }

  /** Plano B do "Esqueci minha senha", para quem não abre o próprio e-mail. */
  async function resetarSenha(u: Usuario) {
    const ok = await confirmar({
      titulo: `Resetar a senha de "${u.nome}"?`,
      mensagem:
        "A senha atual para de funcionar na hora. Vamos gerar uma senha temporária para você entregar à pessoa — ela troca por uma senha própria no Perfil depois de entrar.",
      rotuloOk: "Resetar senha",
    });
    if (!ok) return;

    setResetandoId(u.id);
    try {
      const r = await resetarSenhaUsuario(u.id);
      if (!r.ok) {
        await avisar({ titulo: "Não foi possível", mensagem: r.erro });
        return;
      }
      await avisar({
        titulo: "Senha temporária gerada",
        mensagem: `Entregue esta senha a ${u.nome.split(" ")[0]}:\n\n${r.senhaTemporaria}\n\nAnote agora — ela não será exibida de novo. Oriente a pessoa a trocá-la no Perfil.`,
      });
    } catch {
      await avisar({
        titulo: "Falha",
        mensagem: "Não foi possível resetar a senha. Tente novamente.",
      });
    } finally {
      setResetandoId(null);
    }
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold">Equipe</h1>
          <p className="text-sm text-muted-foreground">
            {acesso.ehMaster
              ? "Todas as pessoas cadastradas."
              : acesso.ehResponsavel
                ? "As pessoas das unidades pelas quais você é responsável."
                : "As pessoas da sua unidade e das de baixo."}{" "}
            {doGalho.length} pessoa{doGalho.length === 1 ? "" : "s"}.
          </p>
        </div>
        {podeCadastrar && (
          <Button onClick={() => setCriando(true)}>
            <Plus className="size-4" />
            Nova pessoa
          </Button>
        )}
      </div>

      <Tabs value={aba} onValueChange={setAba} className="space-y-4">
        {mostraAbaPermissoes && (
          <TabsList className="h-auto p-1">
            <TabsTrigger value="pessoas" className="gap-2 px-3 sm:px-4 py-2">
              <Users className="size-4" />
              Pessoas
            </TabsTrigger>
            <TabsTrigger value="permissoes" className="gap-2 px-3 sm:px-4 py-2">
              <ShieldCheck className="size-4" />
              Permissões
            </TabsTrigger>
          </TabsList>
        )}

        <TabsContent value="pessoas" className="space-y-6 mt-0">

      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="size-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome, CPF, MASP…"
            className="pl-8"
          />
        </div>
        {opcoesUnidade.length > 1 && (
          <Select value={unidade} onValueChange={setUnidade}>
            <SelectTrigger className="w-full sm:w-auto sm:min-w-[240px]">
              <Network className="size-4 mr-1" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODAS}>Todas as unidades</SelectItem>
              {opcoesUnidade.map((o) => (
                <SelectItem
                  key={chaveUnidade(o.secretariaId, o.superintendenciaId)}
                  value={chaveUnidade(o.secretariaId, o.superintendenciaId)}
                >
                  {"  ".repeat(o.nivel)}
                  {o.rotulo}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      <Card className="p-0 overflow-hidden">
        {filtrados.length === 0 ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            Ninguém encontrado.
          </div>
        ) : (
          <ul className="divide-y">
            {filtrados.map((u) => {
              const funcao = buscarFuncao(u.funcaoId);
              const orgao = buscarOrgao(u.secretariaId);
              const sub = u.superintendenciaId
                ? buscarSub(u.superintendenciaId)
                : undefined;
              const podeEditar = podeNaPessoa(u, "pessoas_editar");
              const podeAtivar =
                podeNaPessoa(u, "pessoas_desativar") && u.id !== eu.id;
              const iniciais = u.nome
                .split(" ")
                .filter(Boolean)
                .slice(0, 2)
                .map((n) => n[0])
                .join("")
                .toUpperCase();
              return (
                <li key={u.id} className="flex items-center gap-3 p-3">
                  <Avatar className="size-10">
                    {u.fotoUrl && <AvatarImage src={u.fotoUrl} alt={u.nome} />}
                    <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                      {iniciais || "?"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium truncate">{u.nome}</span>
                      {u.ativo === false && (
                        <Badge
                          variant="outline"
                          className="gap-1 border-destructive/40 text-destructive"
                        >
                          <UserX className="size-3" /> Desativado
                        </Badge>
                      )}
                      {u.perfil === "master" && (
                        <Badge variant="secondary" className="gap-1">
                          <Shield className="size-3" /> Master
                        </Badge>
                      )}
                      {acesso.dados.frotaGeral.has(u.id) && (
                        <Badge variant="secondary" className="gap-1">
                          <Truck className="size-3" /> Frota geral
                        </Badge>
                      )}
                      {funcao?.ehMotorista && (
                        <Badge variant="secondary" className="gap-1">
                          <Car className="size-3" /> Motorista
                        </Badge>
                      )}
                      {u.cnhCategoria && (
                        <Badge
                          variant="outline"
                          className={
                            temCnhValida(u)
                              ? "gap-1 border-primary/40 bg-primary/5 text-primary"
                              : "gap-1 border-destructive/40 bg-destructive/5 text-destructive"
                          }
                          title={
                            temCnhValida(u)
                              ? "Habilitado a conduzir"
                              : "CNH vencida"
                          }
                        >
                          <IdCard className="size-3" />
                          Habilitado · {u.cnhCategoria}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground truncate">
                      {funcao?.nome ?? "—"}
                      {u.cargo ? ` · ${u.cargo}` : ""}
                      {orgao ? ` · ${orgao.sigla}` : ""}
                      {sub ? ` › ${sub.sigla}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => resetarSenha(u)}
                      disabled={!podeEditar || resetandoId === u.id || !u.email}
                      aria-label={`Resetar senha de ${u.nome}`}
                      title={
                        !podeEditar
                          ? "Você não pode alterar esta pessoa"
                          : u.email
                            ? "Resetar senha (gera uma temporária)"
                            : "Sem e-mail cadastrado — não tem login"
                      }
                    >
                      <KeyRound className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setEditando(u)}
                      disabled={!podeEditar}
                      aria-label="Editar"
                      title={!podeEditar ? "Você não pode alterar esta pessoa" : "Editar"}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    {podeAtivar && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => alternarAtivo(u)}
                        disabled={mudandoAtivo === u.id}
                        aria-label={
                          u.ativo === false
                            ? `Reativar ${u.nome}`
                            : `Desativar ${u.nome}`
                        }
                        title={
                          u.ativo === false
                            ? "Reativar"
                            : "Desativar (bloqueia o login)"
                        }
                      >
                        {u.ativo === false ? (
                          <UserCheck className="size-4" />
                        ) : (
                          <UserX className="size-4" />
                        )}
                      </Button>
                    )}
                    {podeConceder(u) && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setPermissoesDeQuem(u)}
                        aria-label={`Permissões de ${u.nome}`}
                        title="Permissões avulsas"
                      >
                        <ShieldCheck className="size-4" />
                      </Button>
                    )}
                    {acesso.ehMaster && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => tentarRemover(u)}
                        disabled={u.id === USUARIO_MASTER_ID}
                        aria-label="Excluir"
                        className="text-destructive hover:text-destructive disabled:text-muted-foreground"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
        </TabsContent>

        {mostraAbaPermissoes && (
          <TabsContent value="permissoes" className="space-y-4 mt-0">
            <p className="text-sm text-muted-foreground max-w-2xl">
              Repasse parte do que você faz a quem está abaixo de você. A
              permissão vale para a unidade da pessoa e as de baixo, e cai se
              você deixar de ser responsável, se a pessoa mudar de unidade ou
              for desativada. Tudo fica no histórico.
            </p>
            <Card className="p-0 overflow-hidden">
              {concediveis.length === 0 ? (
                <div className="py-16 text-center text-sm text-muted-foreground">
                  Ninguém abaixo de você para receber permissões.
                </div>
              ) : (
                <ul className="divide-y">
                  {concediveis.map((u) => {
                    const perms = [...permissoesDe(u.id, acesso.dados.permissoes)];
                    const orgao = buscarOrgao(u.secretariaId);
                    const sub = u.superintendenciaId
                      ? buscarSub(u.superintendenciaId)
                      : undefined;
                    return (
                      <li key={u.id} className="flex items-center gap-3 p-3">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{u.nome}</p>
                          <p className="text-xs text-muted-foreground truncate">
                            {buscarFuncao(u.funcaoId)?.nome ?? "—"}
                            {orgao ? ` · ${orgao.sigla}` : ""}
                            {sub ? ` › ${sub.sigla}` : ""}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {perms.length === 0 ? (
                              <span className="text-xs text-muted-foreground">
                                Sem permissões avulsas
                              </span>
                            ) : (
                              perms.map((p) => (
                                <Badge key={p} variant="secondary" className="text-[11px]">
                                  {ROTULO_PERMISSAO[p] ?? p}
                                </Badge>
                              ))
                            )}
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setPermissoesDeQuem(u)}
                        >
                          <ShieldCheck className="size-4" />
                          Gerenciar
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </TabsContent>
        )}
      </Tabs>

      <PermissoesDialog
        key={permissoesDeQuem?.id ?? "nenhum"}
        pessoa={permissoesDeQuem}
        onClose={() => setPermissoesDeQuem(null)}
      />

      <UsuarioForm
        aberto={criando || editando !== null}
        usuario={editando}
        onClose={() => {
          setCriando(false);
          setEditando(null);
        }}
      />
    </div>
  );
}
