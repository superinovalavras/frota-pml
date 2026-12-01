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
    acesso.pode("unidades_editar", sec, sup);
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
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Unidades</h1>
          <p className="text-sm text-muted-foreground">
            {master
              ? "Secretarias, suas subdivisões e os responsáveis de cada uma."
              : "As unidades pelas quais você é responsável, com as subdivisões e os responsáveis."}
          </p>
        </div>
        {master && (
          <Button onClick={() => setCriandoOrgao(true)}>
            <Plus className="size-4" />
            Novo órgão
          </Button>
        )}
      </div>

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
            <Card
              key={o.id}
              className="gap-0 overflow-hidden border-primary/30 p-0 shadow-sm"
            >
              {/* Cabeçalho do órgão */}
              <div className="flex items-center gap-3 bg-primary px-4 py-3 text-primary-foreground">
                <div className="flex items-center justify-center size-10 rounded-md bg-primary-foreground/15 shrink-0">
                  <Building2 className="size-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-base font-semibold truncate">
                      {o.nome}
                    </span>
                    <Badge className="bg-primary-foreground/20 font-mono text-primary-foreground">
                      {o.sigla}
                    </Badge>
                  </div>
                  <p className="text-xs text-primary-foreground/80 mt-0.5">
                    {qtdUsuarios} usuário{qtdUsuarios === 1 ? "" : "s"} ·{" "}
                    {qtdVeiculos} veículo{qtdVeiculos === 1 ? "" : "s"} ·{" "}
                    {supers.length}{" "}
                    {supers.length === 1 ? "subdivisão" : "subdivisões"}
                  </p>
                  <LinhaResponsaveis
                    nomes={nomesResponsaveis(o.id, null)}
                    claro
                  />
                </div>
                {master && (
                  <div className="flex items-center gap-1 [&_button]:text-primary-foreground [&_button:hover]:bg-primary-foreground/15 [&_button:hover]:text-primary-foreground">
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
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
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
                    <Plus className="size-3.5" />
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

function LinhaResponsaveis({
  nomes,
  claro = false,
}: {
  nomes: string[];
  /** Sobre a faixa azul da secretaria. */
  claro?: boolean;
}) {
  if (nomes.length === 0) return null;
  return (
    <p
      className={`text-xs mt-0.5 flex items-center gap-1 min-w-0 ${
        claro ? "text-primary-foreground/90" : "text-muted-foreground"
      }`}
    >
      <UserCog
        className={`size-3 shrink-0 ${claro ? "text-pml-yellow" : "text-primary"}`}
      />
      <span className="truncate">Responsável: {nomes.join(", ")}</span>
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
            className={`flex items-center gap-2 rounded-lg border border-l-4 bg-card px-3 py-2 shadow-xs ${
              nivel === 0 ? "border-l-primary" : "border-l-primary/50"
            }`}
            style={{ marginLeft: `${nivel * 20}px` }}
          >
            {nivel > 0 && (
              <CornerDownRight className="size-3.5 text-muted-foreground shrink-0" />
            )}
            <Network className="size-4 text-primary shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-sm font-semibold truncate">{s.nome}</span>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {s.sigla}
                </Badge>
                <span className="hidden sm:inline text-[10px] text-muted-foreground">
                  {ROTULO_TIPO_SUBDIVISAO[s.tipo]}
                </span>
              </div>
              <LinhaResponsaveis
                nomes={nomesResponsaveis(secretariaId, s.id)}
              />
            </div>
            {podeNomear(s) && (
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                onClick={() => onResponsaveis(s)}
                aria-label="Responsáveis pela subdivisão"
                title="Responsáveis"
              >
                <UserCog className="size-3.5" />
              </Button>
            )}
            {podeCriarAbaixo(s) && (
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                onClick={() => onAdicionarAbaixo(s)}
                aria-label="Adicionar subdivisão abaixo desta"
                title="Adicionar abaixo"
              >
                <Plus className="size-3.5" />
              </Button>
            )}
            {podeMexer(s) && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  onClick={() => onEditar(s)}
                  aria-label="Editar subdivisão"
                >
                  <Pencil className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 text-destructive hover:text-destructive"
                  onClick={() => onExcluir(s)}
                  aria-label="Excluir subdivisão"
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </>
            )}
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
