"use client";

import { useAcesso } from "@/lib/store/acesso-context";
import { useEffect, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Building2,
  Network,
  CornerDownRight,
  UserCog,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { useUsuarios } from "@/lib/store/usuarios-context";
import { useVeiculos } from "@/lib/store/veiculos-context";
import { useConfirmacao } from "@/components/confirmacao-provider";
import { useSuperintendencias } from "@/lib/store/superintendencias-context";
import { OrgaoForm } from "@/components/admin/orgao-form";
import { SuperintendenciaForm } from "@/components/admin/superintendencia-form";
import {
  ResponsaveisDialog,
  type AlvoResponsaveis,
} from "@/components/admin/responsaveis-dialog";
import type {
  Secretaria,
  Superintendencia,
  UnidadeResponsavel,
} from "@/lib/mock/types";
import {
  adicionarResponsavel,
  listarResponsaveis,
  removerResponsavel,
} from "@/lib/data/frota";
import { notificarFalha } from "@/lib/notificacoes";
import { ROTULO_TIPO_SUBDIVISAO, filhas } from "@/lib/unidades";

/**
 * Unidades: a árvore de cada secretaria e os responsáveis de cada unidade.
 * O Master vê e edita tudo (inclusive criar secretarias). O gestor vê só o
 * próprio galho: cria subdivisões abaixo das unidades que gere e edita,
 * exclui ou nomeia responsáveis das que estão ABAIXO da sua (a regra do
 * banco, gere_acima_de, da migration 0019).
 */
export function UnidadesScreen() {
  const { orgaos, remover } = useOrgaos();
  const { usuarios, buscarPorId: buscarUsuario } = useUsuarios();
  const { veiculos } = useVeiculos();
  const {
    superintendencias,
    porSecretaria: superintendenciasPorSecretaria,
    remover: removerSuper,
  } = useSuperintendencias();
  const { confirmar, avisar } = useConfirmacao();

  const [editandoOrgao, setEditandoOrgao] = useState<Secretaria | null>(null);
  const [criandoOrgao, setCriandoOrgao] = useState(false);

  const [editandoSuper, setEditandoSuper] = useState<Superintendencia | null>(
    null,
  );
  const [criandoSuperNoOrgao, setCriandoSuperNoOrgao] = useState<string | null>(
    null,
  );
  /** Ao criar: subdivisão de cima (null = direto abaixo do secretário). */
  const [criandoSuperAbaixo, setCriandoSuperAbaixo] = useState<string | null>(
    null,
  );

  const [responsaveis, setResponsaveis] = useState<UnidadeResponsavel[]>([]);
  const acesso = useAcesso();
  const master = acesso.ehMaster;
  /**
   * Unidades: responsável ou permissão avulsa "editar unidades" (0023).
   * Nomear responsáveis continua só com quem GERE a unidade de cima.
   */
  const pu = (sec: string, sup: string | null) =>
    acesso.pode("nucleo.unidades_editar", sec, sup);
  /** Pode editar/excluir a subdivisão (pode na de cima). */
  const podeMexer = (s: Superintendencia) =>
    pu(s.secretariaId, s.parentId ?? null);
  const podeNomear = (s: Superintendencia) =>
    acesso.gereUnidade(s.secretariaId, s.parentId ?? null);
  const podeCriarAbaixo = (s: Superintendencia) => pu(s.secretariaId, s.id);
  const orgaosVisiveis = master
    ? orgaos
    : orgaos.filter(
        (o) =>
          pu(o.id, null) ||
          superintendenciasPorSecretaria(o.id).some((x) => pu(o.id, x.id)),
      );
  /** Topo do galho do gestor na secretaria: as que ele gere e cuja de cima não. */
  const topoDoGalho = (secretariaId: string): Superintendencia[] =>
    superintendenciasPorSecretaria(secretariaId)
      .filter(
        (s) =>
          pu(secretariaId, s.id) &&
          !(s.parentId && pu(secretariaId, s.parentId)),
      )
      .sort((a, b) => a.nome.localeCompare(b.nome));
  const [alvoResp, setAlvoResp] = useState<AlvoResponsaveis | null>(null);

  useEffect(() => {
    let vivo = true;
    listarResponsaveis()
      .then((lista) => {
        if (vivo) setResponsaveis(lista);
      })
      .catch((e) => notificarFalha("Falha ao carregar responsáveis", e));
    return () => {
      vivo = false;
    };
  }, []);

  async function nomear(alvo: AlvoResponsaveis, profileId: string) {
    try {
      const novo = await adicionarResponsavel(
        alvo.secretariaId,
        alvo.superintendenciaId,
        profileId,
      );
      setResponsaveis((atual) => [...atual, novo]);
      acesso.recarregar();
    } catch (e) {
      notificarFalha("Falha ao nomear responsável", e);
    }
  }

  async function tirarResponsavel(r: UnidadeResponsavel) {
    try {
      await removerResponsavel(r.id);
      setResponsaveis((atual) => atual.filter((x) => x.id !== r.id));
      acesso.recarregar();
    } catch (e) {
      notificarFalha("Falha ao tirar responsável", e);
    }
  }

  function nomesResponsaveis(
    secretariaId: string,
    superintendenciaId: string | null,
  ): string[] {
    return responsaveis
      .filter(
        (r) =>
          r.secretariaId === secretariaId &&
          r.superintendenciaId === superintendenciaId,
      )
      .map((r) => buscarUsuario(r.profileId)?.nome ?? "Usuário removido")
      .sort((a, b) => a.localeCompare(b));
  }

  function abrirNovaSubdivisao(secretariaId: string, parentId: string | null) {
    setCriandoSuperAbaixo(parentId);
    setCriandoSuperNoOrgao(secretariaId);
  }

  async function tentarRemoverOrgao(o: Secretaria) {
    const qtdUsuarios = usuarios.filter((u) => u.secretariaId === o.id).length;
    const qtdVeiculos = veiculos.filter((v) => v.secretariaId === o.id).length;
    const qtdSupers = superintendenciasPorSecretaria(o.id).length;
    const total = qtdUsuarios + qtdVeiculos + qtdSupers;
    if (total > 0) {
      await avisar({
        titulo: "Não é possível excluir",
        mensagem: `"${o.nome}" está em uso:\n• ${qtdUsuarios} usuário(s)\n• ${qtdVeiculos} veículo(s)\n• ${qtdSupers} subdivisão(ões)\n\nReatribua ou remova esses vínculos antes.`,
      });
      return;
    }
    const ok = await confirmar({
      titulo: `Excluir "${o.nome}"?`,
      destrutivo: true,
      rotuloOk: "Excluir",
    });
    if (ok) remover(o.id);
  }

  async function tentarRemoverSuper(s: Superintendencia) {
    const qtdUsuarios = usuarios.filter(
      (u) => u.superintendenciaId === s.id,
    ).length;
    const qtdVeiculos = veiculos.filter(
      (v) => v.superintendenciaId === s.id,
    ).length;
    const emUso = qtdUsuarios + qtdVeiculos;
    const qtdAbaixo = superintendencias.filter(
      (x) => x.parentId === s.id,
    ).length;
    const avisos = [
      emUso > 0
        ? `Está vinculada a ${qtdUsuarios} usuário(s) e ${qtdVeiculos} veículo(s). Ao excluir, esses vínculos ficam "sem subdivisão" (não são apagados).`
        : "Esta ação não pode ser desfeita.",
      qtdAbaixo > 0
        ? `As ${qtdAbaixo} subdivisão(ões) abaixo dela sobem um nível.`
        : "",
    ].filter(Boolean);
    const ok = await confirmar({
      titulo: `Excluir "${s.nome}"?`,
      mensagem: avisos.join("\n\n"),
      destrutivo: true,
      rotuloOk: "Excluir",
    });
    if (ok) removerSuper(s.id);
  }

  return (
    <div className="min-h-full bg-muted/50 p-4 md:p-6 space-y-6">
      <PageHeader
        titulo="Unidades"
        descricao={
          master
            ? "Secretarias, suas subdivisões e os responsáveis de cada uma."
            : "As unidades pelas quais você é responsável, com as subdivisões e os responsáveis."
        }
        acao={
          master && (
            <Button onClick={() => setCriandoOrgao(true)}>
              <Plus className="size-4" />
              Novo órgão
            </Button>
          )
        }
      />

      <div className="space-y-4">
        {orgaosVisiveis.length === 0 && (
          <Card className="p-8 text-center text-sm text-muted-foreground">
            Você ainda não é responsável por nenhuma unidade.
          </Card>
        )}
        {orgaosVisiveis.map((o) => {
          const gereSecretaria = pu(o.id, null);
          const topo = gereSecretaria ? null : topoDoGalho(o.id);
          const qtdUsuarios = usuarios.filter(
            (u) => u.secretariaId === o.id,
          ).length;
          const qtdVeiculos = veiculos.filter(
            (v) => v.secretariaId === o.id,
          ).length;
          const supers = superintendenciasPorSecretaria(o.id)
            .slice()
            .sort((a, b) => a.nome.localeCompare(b.nome));
          return (
            <Card key={o.id} className="gap-0 overflow-hidden p-0">
              {/* Cabeçalho do órgão: o azul cheio fica só para a ação
                  principal ("Novo órgão"). */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-3">
                <div className="hidden size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary sm:flex">
                  <Building2 className="size-5" />
                </div>
                <div className="min-w-0 flex-1 basis-60">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h2 className="text-lg font-bold leading-tight text-balance">
                      {o.nome}
                    </h2>
                    <Badge variant="outline" className="font-mono">
                      {o.sigla}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-sm text-foreground/80">
                    {qtdUsuarios} usuário{qtdUsuarios === 1 ? "" : "s"} ·{" "}
                    {qtdVeiculos} veículo{qtdVeiculos === 1 ? "" : "s"} ·{" "}
                    {supers.length}{" "}
                    {supers.length === 1 ? "subdivisão" : "subdivisões"}
                  </p>
                  <LinhaResponsaveis nomes={nomesResponsaveis(o.id, null)} />
                </div>
                {master && (
                  <div className="ml-auto flex shrink-0 items-center gap-1 text-muted-foreground">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        setAlvoResp({
                          secretariaId: o.id,
                          superintendenciaId: null,
                          nome: o.nome,
                        })
                      }
                      aria-label="Responsáveis pelo órgão"
                      title="Responsáveis"
                    >
                      <UserCog className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setEditandoOrgao(o)}
                      aria-label="Editar órgão"
                      title="Editar órgão"
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:text-destructive"
                      onClick={() => tentarRemoverOrgao(o)}
                      aria-label="Excluir órgão"
                      title="Excluir órgão"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                )}
              </div>

              {/* Subdivisões do órgão */}
              <div className="bg-muted/40 p-2 sm:p-3 space-y-2">
                {(topo ?? supers).length === 0 ? (
                  <p className="rounded-lg border bg-card px-3 py-2.5 text-sm text-muted-foreground">
                    Nenhuma subdivisão neste órgão.
                  </p>
                ) : (
                  <RamoSubdivisoes
                    todas={superintendencias}
                    secretariaId={o.id}
                    parentId={null}
                    itens={topo ?? undefined}
                    nivel={0}
                    nomesResponsaveis={nomesResponsaveis}
                    podeMexer={podeMexer}
                    podeNomear={podeNomear}
                    podeCriarAbaixo={podeCriarAbaixo}
                    onEditar={setEditandoSuper}
                    onExcluir={tentarRemoverSuper}
                    onAdicionarAbaixo={(s) => abrirNovaSubdivisao(o.id, s.id)}
                    onResponsaveis={(s) =>
                      setAlvoResp({
                        secretariaId: o.id,
                        superintendenciaId: s.id,
                        nome: s.nome,
                      })
                    }
                  />
                )}
                {gereSecretaria && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="bg-card text-primary hover:text-primary"
                    onClick={() => abrirNovaSubdivisao(o.id, null)}
                  >
                    <Plus className="size-4" />
                    Adicionar subdivisão
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <OrgaoForm
        aberto={criandoOrgao || editandoOrgao !== null}
        orgao={editandoOrgao}
        onClose={() => {
          setCriandoOrgao(false);
          setEditandoOrgao(null);
        }}
      />

      <SuperintendenciaForm
        aberto={criandoSuperNoOrgao !== null || editandoSuper !== null}
        superintendencia={editandoSuper}
        secretariaInicialId={criandoSuperNoOrgao ?? undefined}
        parentInicialId={criandoSuperAbaixo}
        onClose={() => {
          setCriandoSuperNoOrgao(null);
          setCriandoSuperAbaixo(null);
          setEditandoSuper(null);
        }}
      />

      <ResponsaveisDialog
        alvo={alvoResp}
        responsaveis={responsaveis}
        onAdicionar={nomear}
        onRemover={tirarResponsavel}
        onClose={() => setAlvoResp(null)}
      />
    </div>
  );
}

function LinhaResponsaveis({ nomes }: { nomes: string[] }) {
  if (nomes.length === 0) return null;
  return (
    <p className="mt-0.5 flex min-w-0 items-start gap-1 text-sm text-foreground/80">
      <UserCog className="mt-0.5 size-3.5 shrink-0 text-primary" />
      <span>Responsável: {nomes.join(", ")}</span>
    </p>
  );
}

/** Um nível da árvore de subdivisões; chama a si mesmo para os de baixo. */
function RamoSubdivisoes({
  todas,
  secretariaId,
  parentId,
  itens,
  nivel,
  nomesResponsaveis,
  podeMexer,
  podeNomear,
  podeCriarAbaixo,
  onEditar,
  onExcluir,
  onAdicionarAbaixo,
  onResponsaveis,
}: {
  todas: Superintendencia[];
  secretariaId: string;
  parentId: string | null;
  /** Topo a mostrar no lugar das filhas de `parentId` (galho do gestor). */
  itens?: Superintendencia[];
  nivel: number;
  nomesResponsaveis: (secretariaId: string, supId: string | null) => string[];
  podeMexer: (s: Superintendencia) => boolean;
  podeNomear: (s: Superintendencia) => boolean;
  podeCriarAbaixo: (s: Superintendencia) => boolean;
  onEditar: (s: Superintendencia) => void;
  onExcluir: (s: Superintendencia) => void;
  onAdicionarAbaixo: (s: Superintendencia) => void;
  onResponsaveis: (s: Superintendencia) => void;
}) {
  return (
    <>
      {(itens ?? filhas(todas, secretariaId, parentId)).map((s) => (
        <div key={s.id} className="space-y-2">
          <div
            className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-l-4 bg-card px-3 py-2 ${
              nivel === 0 ? "border-l-primary" : "border-l-primary/50"
            }`}
            style={{ marginLeft: `${nivel * 20}px` }}
          >
            {nivel > 0 && (
              <CornerDownRight className="size-3.5 text-muted-foreground shrink-0" />
            )}
            <Network className="size-4 text-primary shrink-0" />
            <div className="min-w-0 flex-1 basis-40">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-[0.9375rem] font-semibold">
                  {s.nome}
                </span>
                <Badge variant="outline" className="font-mono">
                  {s.sigla}
                </Badge>
                <span className="hidden text-xs text-muted-foreground sm:inline">
                  {ROTULO_TIPO_SUBDIVISAO[s.tipo]}
                </span>
              </div>
              <LinhaResponsaveis
                nomes={nomesResponsaveis(secretariaId, s.id)}
              />
            </div>
            <div className="ml-auto flex shrink-0 items-center text-muted-foreground">
              {podeNomear(s) && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onResponsaveis(s)}
                  aria-label="Responsáveis pela subdivisão"
                  title="Responsáveis"
                >
                  <UserCog className="size-4" />
                </Button>
              )}
              {podeCriarAbaixo(s) && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onAdicionarAbaixo(s)}
                  aria-label="Adicionar subdivisão abaixo desta"
                  title="Adicionar abaixo"
                >
                  <Plus className="size-4" />
                </Button>
              )}
              {podeMexer(s) && (
                <>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onEditar(s)}
                    aria-label="Editar subdivisão"
                    title="Editar subdivisão"
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive hover:text-destructive"
                    onClick={() => onExcluir(s)}
                    aria-label="Excluir subdivisão"
                    title="Excluir subdivisão"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </>
              )}
            </div>
          </div>
          <RamoSubdivisoes
            todas={todas}
            secretariaId={secretariaId}
            parentId={s.id}
            nivel={nivel + 1}
            nomesResponsaveis={nomesResponsaveis}
            podeMexer={podeMexer}
            podeNomear={podeNomear}
            podeCriarAbaixo={podeCriarAbaixo}
            onEditar={onEditar}
            onExcluir={onExcluir}
            onAdicionarAbaixo={onAdicionarAbaixo}
            onResponsaveis={onResponsaveis}
          />
        </div>
      ))}
    </>
  );
}
