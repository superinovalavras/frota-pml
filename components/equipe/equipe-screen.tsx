"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  Plus,
  Search,
  Car,
  Shield,
  IdCard,
  Truck,
  Network,
  ShieldCheck,
  UserX,
  Users,
  Crown,
  ChevronRight,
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
import { FichaPessoa, iniciaisDe } from "@/components/equipe/ficha-pessoa";
import { USUARIO_MASTER_ID } from "@/lib/mock/usuarios";
import { chaveUnidade, opcoesDeUnidade } from "@/lib/unidades";
import type { Usuario } from "@/lib/mock/types";

const TODAS = "_todas";

type FiltroRapido = "responsaveis" | "permissoes" | "motoristas" | "desativados";
const FILTROS: { id: FiltroRapido; rotulo: string }[] = [
  { id: "responsaveis", rotulo: "Responsáveis" },
  { id: "permissoes", rotulo: "Com permissões" },
  { id: "motoristas", rotulo: "Motoristas" },
  { id: "desativados", rotulo: "Desativados" },
];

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
  const [filtro, setFiltro] = useState<FiltroRapido | null>(null);
  const [fichaId, setFichaId] = useState<string | null>(null);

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

  // A ficha segue a pessoa na lista atual (recarregar atualiza os dados).
  const ficha = fichaId
    ? (usuarios.find((u) => u.id === fichaId) ?? null)
    : null;

  /** Unidades (secretaria, sub) pelas quais cada pessoa é responsável. */
  const cargosPorPessoa = useMemo(() => {
    const m = new Map<string, { sec: string; sup: string | null }[]>();
    for (const r of acesso.dados.responsaveis) {
      const l = m.get(r.profileId) ?? [];
      l.push({ sec: r.secretariaId, sup: r.superintendenciaId });
      m.set(r.profileId, l);
    }
    return m;
  }, [acesso.dados.responsaveis]);

  const nPermissoes = (id: string) =>
    permissoesDe(id, acesso.dados.permissoes).size;

  function passaFiltro(u: Usuario, f: FiltroRapido): boolean {
    switch (f) {
      case "responsaveis":
        return cargosPorPessoa.has(u.id);
      case "permissoes":
        return nPermissoes(u.id) > 0;
      case "motoristas":
        return !!buscarFuncao(u.funcaoId)?.ehMotorista;
      case "desativados":
        return u.ativo === false;
    }
  }

  const naUnidadeEBusca = useMemo(() => {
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
      );
  }, [doGalho, busca, unidade]);

  // Ordem alfabética; desativados no fim.
  const filtrados = naUnidadeEBusca
    .filter((u) => !filtro || passaFiltro(u, filtro))
    .sort((a, b) => {
      const da = a.ativo === false ? 1 : 0;
      const db = b.ativo === false ? 1 : 0;
      if (da !== db) return da - db;
      return a.nome.localeCompare(b.nome, "pt-BR");
    });

  /** "SEC › SUB › SUB" (siglas) ou com os nomes completos. */
  function caminho(sec: string, sup: string | null, completo = false): string {
    const partes: string[] = [];
    let atual = sup ? buscarSub(sup) : undefined;
    let guarda = 0;
    while (atual && guarda++ < 20) {
      partes.unshift(completo ? atual.nome : atual.sigla);
      atual = atual.parentId ? buscarSub(atual.parentId) : undefined;
    }
    const orgao = buscarOrgao(sec);
    if (orgao) partes.unshift(completo ? orgao.nome : orgao.sigla);
    return partes.join(" › ") || "—";
  }

  function selosDe(u: Usuario): ReactNode {
    const cargos = cargosPorPessoa.get(u.id)?.length ?? 0;
    const n = nPermissoes(u.id);
    const cnhOk = temCnhValida(u);
    return (
      <>
        {u.ativo === false && (
          <Badge
            variant="outline"
            className="gap-1 border-destructive/40 text-destructive"
          >
            <UserX className="size-3" /> Desativado
          </Badge>
        )}
        {cargos > 0 && (
          <Badge
            variant="outline"
            className="gap-1 border-primary/40 bg-primary/5 text-primary"
          >
            <Crown className="size-3" /> Responsável
            {cargos > 1 ? ` · ${cargos}` : ""}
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
        {n > 0 && (
          <Badge variant="secondary" className="gap-1">
            <ShieldCheck className="size-3" /> {n}{" "}
            {n === 1 ? "permissão" : "permissões"}
          </Badge>
        )}
        {u.cnhCategoria && (
          <Badge
            variant="outline"
            className={
              cnhOk
                ? "gap-1 text-muted-foreground"
                : "gap-1 border-destructive/40 bg-destructive/5 text-destructive"
            }
            title={cnhOk ? "Habilitado a conduzir" : "CNH vencida"}
          >
            <IdCard className="size-3" />
            {cnhOk ? "Habilitado" : "CNH vencida"} · {u.cnhCategoria}
          </Badge>
        )}
      </>
    );
  }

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
    if (ok) {
      setFichaId(null);
      remover(u.id);
    }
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

          <div className="space-y-3">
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
                        {"  ".repeat(o.nivel)}
                        {o.rotulo}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label="Filtros rápidos"
            >
              {FILTROS.map((f) => {
                const ativo = filtro === f.id;
                const qtd = naUnidadeEBusca.filter((u) =>
                  passaFiltro(u, f.id),
                ).length;
                return (
                  <Button
                    key={f.id}
                    size="sm"
                    variant={ativo ? "default" : "outline"}
                    aria-pressed={ativo}
                    onClick={() => setFiltro(ativo ? null : f.id)}
                    className="rounded-full"
                  >
                    {f.rotulo}
                    <span
                      className={
                        ativo
                          ? "tabular-nums text-primary-foreground/80"
                          : "tabular-nums text-muted-foreground"
                      }
                    >
                      {qtd}
                    </span>
                  </Button>
                );
              })}
            </div>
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
                  return (
                    <li key={u.id}>
                      <button
                        type="button"
                        onClick={() => setFichaId(u.id)}
                        className={`flex w-full items-center gap-3 p-3 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none ${
                          u.ativo === false ? "opacity-60" : ""
                        }`}
                        aria-label={`Abrir ficha de ${u.nome}`}
                      >
                        <Avatar className="size-10">
                          {u.fotoUrl && <AvatarImage src={u.fotoUrl} alt="" />}
                          <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                            {iniciaisDe(u.nome)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="flex-1 min-w-0">
                          <span className="block font-medium truncate">
                            {u.nome}
                          </span>
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            {funcao?.ehMotorista && (
                              <Car className="size-3 shrink-0" />
                            )}
                            <span className="truncate">
                              {funcao?.nome ?? "—"} ·{" "}
                              {caminho(u.secretariaId, u.superintendenciaId)}
                            </span>
                          </span>
                          <span className="mt-1 flex flex-wrap gap-1 empty:hidden">
                            {selosDe(u)}
                          </span>
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                      </button>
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

      <FichaPessoa
        pessoa={ficha}
        onClose={() => setFichaId(null)}
        funcao={ficha ? (buscarFuncao(ficha.funcaoId)?.nome ?? "—") : ""}
        unidade={
          ficha
            ? caminho(ficha.secretariaId, ficha.superintendenciaId, true)
            : ""
        }
        responsavelPor={
          ficha
            ? (cargosPorPessoa.get(ficha.id) ?? []).map((c) =>
                caminho(c.sec, c.sup, true),
              )
            : []
        }
        selos={ficha ? selosDe(ficha) : null}
        acoes={
          ficha
            ? {
                podeEditar: podeNaPessoa(ficha, "pessoas_editar"),
                podeAtivar:
                  podeNaPessoa(ficha, "pessoas_desativar") &&
                  ficha.id !== eu.id,
                podeConceder: podeConceder(ficha),
                podeExcluir: acesso.ehMaster,
                exclusaoBloqueada: ficha.id === USUARIO_MASTER_ID,
                resetando: resetandoId === ficha.id,
                mudandoAtivo: mudandoAtivo === ficha.id,
                onEditar: () => setEditando(ficha),
                onResetarSenha: () => resetarSenha(ficha),
                onAlternarAtivo: () => alternarAtivo(ficha),
                onExcluir: () => tentarRemover(ficha),
              }
            : null
        }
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
