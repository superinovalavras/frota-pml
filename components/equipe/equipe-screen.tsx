"use client";

import { useEffect, useMemo, useState } from "react";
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
import { PageHeader } from "@/components/page-header";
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
import { PedidosAcesso } from "@/components/equipe/pedidos-acesso";
import {
  definirAtivoUsuario,
  resetarSenhaUsuario,
} from "@/app/(dashboard)/admin/actions";
import { usePerfil } from "@/lib/perfil-context";
import {
  permissoesDe,
  usePodeConceder,
} from "@/components/equipe/permissoes-pessoa";
import type { Permissao } from "@/lib/permissoes";
import { AbaPermissoes } from "@/components/equipe/aba-permissoes";
import {
  FichaPessoa,
  iniciaisDe,
  type NivelDados,
} from "@/components/equipe/ficha-pessoa";
import { listarPessoasFrotaGeral } from "@/lib/data/frota";
import { ArvoreEquipe } from "@/components/equipe/arvore-equipe";
import { USUARIO_MASTER_ID } from "@/lib/mock/usuarios";
import { chaveUnidade, opcoesDeUnidade } from "@/lib/unidades";
import type { Usuario } from "@/lib/mock/types";

const TODAS = "_todas";

type FiltroRapido =
  "responsaveis" | "permissoes" | "motoristas" | "desativados";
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
  "nucleo.pessoas_cadastrar",
  "nucleo.pessoas_editar",
  "nucleo.pessoas_desativar",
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
  const [mudandoAtivo, setMudandoAtivo] = useState<string | null>(null);
  const [editando, setEditando] = useState<Usuario | null>(null);
  const [criando, setCriando] = useState(false);
  const [busca, setBusca] = useState("");
  const [unidade, setUnidade] = useState(TODAS);
  const [resetandoId, setResetandoId] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<FiltroRapido | null>(null);
  const [fichaId, setFichaId] = useState<string | null>(null);

  // Transporte (frota geral): as pessoas das outras secretarias vêm de uma
  // função à parte (migration 0024), só com dados de consulta.
  const veTodas = acesso.ehMaster || acesso.frotaGeral;
  const [deFora, setDeFora] = useState<Usuario[]>([]);
  const buscarDeFora = acesso.frotaGeral && !acesso.ehMaster;
  useEffect(() => {
    if (!buscarDeFora) return;
    let vivo = true;
    listarPessoasFrotaGeral()
      .then((l) => {
        if (vivo) setDeFora(l);
      })
      .catch((e) => console.warn("Falha ao carregar pessoas", e));
    return () => {
      vivo = false;
    };
  }, [buscarDeFora]);

  const todos = useMemo(() => {
    if (!buscarDeFora) return usuarios;
    const ids = new Set(usuarios.map((u) => u.id));
    return [...usuarios, ...deFora.filter((u) => !ids.has(u.id))];
  }, [usuarios, deFora, buscarDeFora]);

  /**
   * Quem aparece: Master e Transporte veem todas as secretarias; os demais,
   * só a própria (inteira, mesmo quem gere só um galho dela).
   */
  const doGalho = useMemo(
    () =>
      veTodas ? todos : todos.filter((u) => u.secretariaId === eu.secretariaId),
    [todos, veTodas, eu.secretariaId],
  );

  /**
   * Vê os dados completos (e-mail, MASP, CPF): Master, a própria pessoa e
   * quem gere a unidade dela ou tem permissão de pessoas nela. Os demais só
   * consultam nome, função, unidade e telefone (o Transporte, também a CNH).
   */
  function gerencia(u: Usuario): boolean {
    return (
      acesso.ehMaster ||
      u.id === eu.id ||
      PERMS_PESSOAS.some((p) =>
        acesso.pode(p, u.secretariaId, u.superintendenciaId),
      )
    );
  }
  const nivelDados = (u: Usuario): NivelDados =>
    gerencia(u) ? "completo" : acesso.frotaGeral ? "frota" : "basico";

  const secretariasVisiveis = useMemo(
    () => new Set(doGalho.map((u) => u.secretariaId)),
    [doGalho],
  );
  const opcoesUnidade = useMemo(
    () =>
      opcoesDeUnidade(orgaos, superintendencias, (sec) =>
        secretariasVisiveis.has(sec),
      ),
    [orgaos, superintendencias, secretariasVisiveis],
  );

  /** Aba Permissões: quem eu posso dar permissão (responsável pela unidade). */
  const concediveis = useMemo(
    () =>
      doGalho
        .filter((u) => podeConceder(u))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [doGalho, podeConceder],
  );
  const mostraAbaPermissoes =
    acesso.ehMaster ||
    acesso.ehResponsavel ||
    acesso.temAvulsa("nucleo.permissoes_conceder");
  const podeCadastrar =
    acesso.ehMaster || acesso.temAlguma("nucleo.pessoas_cadastrar");

  // A ficha segue a pessoa na lista atual (recarregar atualiza os dados).
  const ficha = fichaId ? (todos.find((u) => u.id === fichaId) ?? null) : null;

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

  const termo = busca.trim().toLowerCase();
  const naUnidadeEBusca = doGalho
    .filter(
      (u) =>
        unidade === TODAS ||
        chaveUnidade(u.secretariaId, u.superintendenciaId) === unidade,
    )
    .filter(
      (u) =>
        !termo ||
        (gerencia(u)
          ? [u.nome, u.cpf, u.masp, u.email, u.cargo]
          : [u.nome, u.cargo]
        ).some((v) => (v ?? "").toLowerCase().includes(termo)),
    );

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
    const verCnh = nivelDados(u) !== "basico";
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
        {verCnh && u.cnhCategoria && (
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
    if (acesso.dados.responsaveis.some((x) => x.profileId === u.id))
      return false;
    return u.hierarquia >= eu.hierarquia;
  }

  /**
   * Resetar senha (0045): Master, ou permissão "Resetar senha" valendo para
   * a unidade da pessoa. Nunca a si mesmo, a Master, a frota geral, a
   * responsável nem a função mais alta. Espelho de podeResetarSenha.
   */
  function podeResetar(u: Usuario): boolean {
    if (acesso.ehMaster) return true;
    if (protegido(u) || u.id === eu.id) return false;
    if (acesso.dados.responsaveis.some((x) => x.profileId === u.id)) return false;
    if (!acesso.avulsaNaUnidade("nucleo.senha_resetar", u.secretariaId, u.superintendenciaId)) {
      return false;
    }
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
        mensagem: `Entregue esta senha a ${u.nome.split(" ")[0]}:\n\n${r.senhaTemporaria}\n\nAnote agora, ela não aparece de novo. Ela vale só para o primeiro acesso: ao entrar, a pessoa cria a própria senha.`,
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
    <div className="min-h-full bg-muted/50 p-4 md:p-6 space-y-6">
      <PageHeader
        titulo="Equipe"
        descricao={
          <>
            {acesso.ehMaster
              ? "Todas as secretarias, por unidade."
              : acesso.frotaGeral
                ? "Todas as secretarias, por unidade. Fora da sua, só consulta."
                : "As pessoas da sua secretaria, por unidade."}{" "}
            {doGalho.length} pessoa{doGalho.length === 1 ? "" : "s"}.
          </>
        }
        acao={
          podeCadastrar && (
            <Button onClick={() => setCriando(true)}>
              <Plus className="size-4" />
              Nova pessoa
            </Button>
          )
        }
      />

      <Tabs value={aba} onValueChange={setAba} className="space-y-4">
        {mostraAbaPermissoes && (
          <TabsList className="h-auto border bg-card p-1 shadow-xs">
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
          {podeCadastrar && <PedidosAcesso />}
          <div className="space-y-3 rounded-xl border bg-card p-3 shadow-xs">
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
                        value={chaveUnidade(
                          o.secretariaId,
                          o.superintendenciaId,
                        )}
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
              className="flex flex-wrap items-center gap-1.5 border-t pt-3"
              role="group"
              aria-label="Filtros rápidos"
            >
              <span className="mr-1 text-sm font-semibold text-muted-foreground">
                Mostrar só
              </span>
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

          <ArvoreEquipe
            key={termo || filtro || unidade !== TODAS ? "aberta" : "normal"}
            pessoas={filtrados}
            orgaos={orgaos}
            superintendencias={superintendencias}
            responsaveis={acesso.dados.responsaveis}
            minhaSecretaria={eu.secretariaId}
            abrirTudo={!!termo || !!filtro || unidade !== TODAS}
            linha={(u) => {
              const funcao = buscarFuncao(u.funcaoId);
              return (
                <button
                  type="button"
                  onClick={() => setFichaId(u.id)}
                  className={`flex w-full items-center gap-3 p-3 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none ${
                    u.ativo === false ? "opacity-60" : ""
                  }`}
                  aria-label={`Abrir ficha de ${u.nome}`}
                >
                  <Avatar className="size-9">
                    {u.fotoUrl && <AvatarImage src={u.fotoUrl} alt="" />}
                    <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                      {iniciaisDe(u.nome)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="flex-1 min-w-0">
                    <span className="block font-semibold text-foreground truncate">
                      {u.nome}
                    </span>
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      {funcao?.ehMotorista && (
                        <Car className="size-3 shrink-0" />
                      )}
                      <span className="truncate">
                        {funcao?.nome ?? "—"}
                        {u.cargo ? ` · ${u.cargo}` : ""}
                      </span>
                    </span>
                    <span className="mt-1 flex flex-wrap gap-1 empty:hidden">
                      {selosDe(u)}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </button>
              );
            }}
          />
        </TabsContent>

        {mostraAbaPermissoes && (
          <TabsContent value="permissoes" className="mt-0">
            <AbaPermissoes
              pessoas={doGalho}
              concediveis={concediveis}
              caminho={(sec, sup) => caminho(sec, sup)}
            />
          </TabsContent>
        )}
      </Tabs>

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
        nivel={ficha ? nivelDados(ficha) : "basico"}
        acoes={
          ficha
            ? {
                podeEditar: podeNaPessoa(ficha, "nucleo.pessoas_editar"),
                podeResetar: podeResetar(ficha),
                podeAtivar:
                  podeNaPessoa(ficha, "nucleo.pessoas_desativar") &&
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
