"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  BarChart3,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Plus,
  Search,
  Shield,
  SlidersHorizontal,
  Truck,
  X,
} from "lucide-react";
import { useConfirmacao } from "@/components/confirmacao-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useUsuarios } from "@/lib/store/usuarios-context";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { useSuperintendencias } from "@/lib/store/superintendencias-context";
import { usePerfil } from "@/lib/perfil-context";
import { useAcesso } from "@/lib/store/acesso-context";
import { definirFrotaGeral, definirPermissao } from "@/lib/data/frota";
import {
  adicionarRelatorioSetor,
  removerRelatorioSetor,
} from "@/lib/data/relatorios";
import { definirMaster } from "@/app/(dashboard)/admin/actions";
import { chaveUnidade, lerChaveUnidade, opcoesDeUnidade } from "@/lib/unidades";
import type { Usuario } from "@/lib/mock/types";

/** Permissões avulsas que só o Master dá (so_master na 0045). */
const AVULSAS = [
  {
    chave: "nucleo.senha_resetar",
    rotulo: "Resetar senha",
    curto: "Resetar senha",
    icone: KeyRound,
    explica:
      "Gera senha provisória para colegas da unidade dela e das de baixo. Não vale para Master, responsáveis nem para quem tem a frota geral.",
  },
  {
    chave: "consultas.atualizar",
    rotulo: "Atualizar as tabelas das consultas",
    curto: "Consultas",
    icone: FileSpreadsheet,
    explica:
      "Troca as planilhas de zoneamento e de cadastro imobiliário. Vale para a cidade inteira.",
  },
] as const;

type ChaveAvulsa = (typeof AVULSAS)[number]["chave"];

function iniciais(nome: string) {
  return (
    nome
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0])
      .join("")
      .toUpperCase() || "?"
  );
}

/**
 * Acessos que só o Master concede, todos num lugar (lote 3 da revisão,
 * 12/12/2026): Master, Gestão da frota geral, Relatórios por setores,
 * Resetar senha e Atualizar consultas. O resto vem da árvore de unidades
 * (responsáveis) e do quadro de permissões da Equipe.
 */
export function AcessosTab() {
  const { usuarios, recarregar } = useUsuarios();
  const { buscarPorId: buscarOrgao } = useOrgaos();
  const acesso = useAcesso();
  const [busca, setBusca] = useState("");
  const [abertoId, setAbertoId] = useState<string | null>(null);

  const setoresPorPessoa = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of acesso.relatoriosSetores) {
      m.set(r.profileId, (m.get(r.profileId) ?? 0) + 1);
    }
    return m;
  }, [acesso.relatoriosSetores]);

  const avulsasDe = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const p of acesso.dados.permissoes) {
      if (!AVULSAS.some((a) => a.chave === p.permissao)) continue;
      if (!m.has(p.profileId)) m.set(p.profileId, new Set());
      m.get(p.profileId)!.add(p.permissao);
    }
    return m;
  }, [acesso.dados.permissoes]);

  /** Selos curtos do que a pessoa tem, na ordem da gaveta. */
  const selosDe = (u: Usuario): string[] => {
    const s: string[] = [];
    if (u.perfil === "master") s.push("Master");
    if (acesso.dados.frotaGeral.has(u.id)) s.push("Frota geral");
    const n = setoresPorPessoa.get(u.id) ?? 0;
    if (n > 0) s.push(n === 1 ? "Relatórios: 1 setor" : `Relatórios: ${n} setores`);
    for (const a of AVULSAS) if (avulsasDe.get(u.id)?.has(a.chave)) s.push(a.curto);
    return s;
  };

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const tem = (u: Usuario) =>
      u.perfil === "master" ||
      acesso.dados.frotaGeral.has(u.id) ||
      setoresPorPessoa.has(u.id) ||
      avulsasDe.has(u.id);
    return usuarios
      .filter(
        (u) =>
          !termo ||
          [u.nome, u.email, u.cargo].some((v) =>
            (v ?? "").toLowerCase().includes(termo),
          ),
      )
      .sort((a, b) => {
        // Quem já tem acesso especial aparece primeiro.
        if (tem(a) !== tem(b)) return tem(a) ? -1 : 1;
        return a.nome.localeCompare(b.nome, "pt-BR");
      });
  }, [usuarios, busca, acesso.dados.frotaGeral, setoresPorPessoa, avulsasDe]);

  const aberto = abertoId ? (usuarios.find((u) => u.id === abertoId) ?? null) : null;

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-lg font-semibold">Acessos especiais</h2>
          <p className="text-sm text-muted-foreground max-w-2xl">
            O que só você, como Master, pode dar: <strong>Master</strong>,{" "}
            <strong>Frota geral</strong>, <strong>Relatórios</strong> por
            setores, <strong>Resetar senha</strong> e{" "}
            <strong>Atualizar consultas</strong>. As demais permissões ficam na
            Equipe, e o acesso de gestor vem dos responsáveis de cada unidade.
          </p>
        </div>
        <div className="relative">
          <Search className="size-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar pessoa…"
            aria-label="Buscar pessoa"
            className="pl-8 w-[240px]"
          />
        </div>
      </div>

      <Card className="p-0 overflow-hidden">
        {lista.length === 0 ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            Ninguém encontrado.
          </div>
        ) : (
          <ul className="divide-y">
            {lista.map((u) => {
              const orgao = buscarOrgao(u.secretariaId);
              const selos = selosDe(u);
              return (
                <li key={u.id} className="flex items-center gap-3 p-3 flex-wrap sm:flex-nowrap">
                  <Avatar className="size-9">
                    {u.fotoUrl && <AvatarImage src={u.fotoUrl} alt="" />}
                    <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                      {iniciais(u.nome)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{u.nome}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {u.cargo || "—"}
                      {orgao ? ` · ${orgao.sigla}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    {selos.map((s) => (
                      <Badge key={s} variant="secondary">
                        {s}
                      </Badge>
                    ))}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setAbertoId(u.id)}
                    aria-label={`Alterar acessos de ${u.nome}`}
                  >
                    <SlidersHorizontal className="size-4" /> Alterar
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <GavetaAcessos
        pessoa={aberto}
        onClose={() => setAbertoId(null)}
        onMasterMudou={recarregar}
      />
    </div>
  );
}

/** Uma linha da gaveta: ícone, nome, explicação e o controle. */
function Linha({
  icone,
  titulo,
  explica,
  children,
}: {
  icone: ReactNode;
  titulo: string;
  explica: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 py-3">
      <span className="mt-0.5 text-primary">{icone}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{titulo}</p>
        <p className="text-xs text-muted-foreground">{explica}</p>
      </div>
      {children}
    </div>
  );
}

function GavetaAcessos({
  pessoa: u,
  onClose,
  onMasterMudou,
}: {
  pessoa: Usuario | null;
  onClose: () => void;
  onMasterMudou: () => Promise<void> | void;
}) {
  const { usuario: eu } = usePerfil();
  const { orgaos, buscarPorId: buscarOrgao } = useOrgaos();
  const { superintendencias, buscarPorId: buscarSub } = useSuperintendencias();
  const acesso = useAcesso();
  const { confirmar, avisar } = useConfirmacao();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [novoSetor, setNovoSetor] = useState("");

  const todasUnidades = useMemo(
    () => opcoesDeUnidade(orgaos, superintendencias, () => true),
    [orgaos, superintendencias],
  );
  const rotuloSetor = (sec: string, sup: string | null) => {
    const o = buscarOrgao(sec);
    const s = sup ? buscarSub(sup) : null;
    if (!s) return `${o?.sigla ?? "?"} — secretaria inteira`;
    return `${o?.sigla ?? "?"} › ${s.nome}`;
  };

  async function fazer(id: string, acao: () => Promise<unknown>, falha: string) {
    setOcupado(id);
    try {
      await acao();
    } catch {
      await avisar({ titulo: "Não foi possível", mensagem: falha });
    } finally {
      setOcupado(null);
    }
  }

  if (!u) return null;

  const master = u.perfil === "master";
  const frota = acesso.dados.frotaGeral.has(u.id);
  const setores = acesso.relatoriosSetores.filter((r) => r.profileId === u.id);
  const jaTem = new Set(setores.map((r) => chaveUnidade(r.secretariaId, r.superintendenciaId)));
  const temAvulsa = (chave: ChaveAvulsa) =>
    acesso.dados.permissoes.some((p) => p.profileId === u.id && p.permissao === chave);
  const unidadeDela = rotuloSetor(u.secretariaId, u.superintendenciaId);

  async function alternarMaster(valor: boolean) {
    if (!u) return;
    const ok = await confirmar({
      titulo: valor ? `Tornar "${u.nome}" Master?` : `Remover acesso Master de "${u.nome}"?`,
      mensagem: valor
        ? "A pessoa passa a ter acesso total ao sistema (todos os órgãos, pessoas, veículos e configurações). A função/cargo atual é mantida."
        : "A pessoa perde o acesso de Master e fica só com o que a árvore de unidades lhe dá.",
      destrutivo: !valor,
      rotuloOk: valor ? "Tornar Master" : "Remover acesso",
    });
    if (!ok) return;
    await fazer("master", async () => {
      const r = await definirMaster(u.id, valor);
      if (!r.ok) throw new Error(r.erro);
      await onMasterMudou();
    }, "Não foi possível alterar o acesso Master. Tente novamente.");
  }

  async function alternarFrota(valor: boolean) {
    if (!u) return;
    const ok = await confirmar({
      titulo: valor
        ? `Dar "Gestão da frota geral" a "${u.nome}"?`
        : `Remover "Gestão da frota geral" de "${u.nome}"?`,
      mensagem: valor
        ? "A pessoa passa a ver e gerir os veículos de todas as secretarias: cadastro, compartilhamento, manutenção, reservas, relatórios e o painel da portaria. Não ganha acesso a pessoas nem às configurações."
        : "A pessoa volta a gerir só os veículos das unidades pelas quais é responsável.",
      destrutivo: !valor,
      rotuloOk: valor ? "Dar permissão" : "Remover permissão",
    });
    if (!ok) return;
    await fazer("frota", async () => {
      await definirFrotaGeral(u.id, valor);
      acesso.recarregar();
    }, "Não foi possível alterar a frota geral. Tente novamente.");
  }

  async function alternarAvulsa(chave: ChaveAvulsa, valor: boolean) {
    if (!u) return;
    await fazer(chave, async () => {
      await definirPermissao(u.id, chave, valor);
      acesso.recarregar();
    }, "Não foi possível alterar a permissão. Tente novamente.");
  }

  async function adicionarSetor() {
    if (!u || !novoSetor) return;
    const { secretariaId, superintendenciaId } = lerChaveUnidade(novoSetor);
    await fazer("setor", async () => {
      await adicionarRelatorioSetor(u.id, secretariaId, superintendenciaId);
      setNovoSetor("");
      acesso.recarregar();
    }, "Não foi possível liberar o setor. Tente novamente.");
  }

  async function tirarSetor(id: string) {
    await fazer(`setor-${id}`, async () => {
      await removerRelatorioSetor(id);
      acesso.recarregar();
    }, "Não foi possível tirar o setor. Tente novamente.");
  }

  const ehEu = u.id === eu.id;

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-lg overflow-y-auto"
      >
        <SheetHeader>
          <SheetTitle>Acessos de {u.nome}</SheetTitle>
          <SheetDescription>
            {u.cargo || "Sem cargo"} · {unidadeDela}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 px-4 pb-6">
          <section aria-labelledby="ac-geral">
            <h3 id="ac-geral" className="text-sm font-semibold">Acesso geral</h3>
            <div className="divide-y">
              <Linha
                icone={<Shield className="size-4" />}
                titulo="Master"
                explica={
                  ehEu && master
                    ? "Você não pode remover o próprio acesso Master."
                    : "Vê e edita tudo, em todas as secretarias."
                }
              >
                <Switch
                  checked={master}
                  disabled={ocupado !== null || (master && ehEu)}
                  onCheckedChange={alternarMaster}
                  aria-label={`Acesso Master de ${u.nome}`}
                />
              </Linha>
              <Linha
                icone={<Truck className="size-4" />}
                titulo="Gestão da frota geral"
                explica="Vê e gere os veículos de todas as secretarias (Transporte). Sem acesso a pessoas."
              >
                <Switch
                  checked={frota}
                  disabled={ocupado !== null}
                  onCheckedChange={alternarFrota}
                  aria-label={`Gestão da frota geral de ${u.nome}`}
                />
              </Linha>
            </div>
          </section>

          <section aria-labelledby="ac-rel" className="space-y-3">
            <div>
              <h3 id="ac-rel" className="flex items-center gap-2 text-sm font-semibold">
                <BarChart3 className="size-4 text-primary" /> Relatórios da frota
              </h3>
              <p className="text-xs text-muted-foreground">
                Abre a página Relatórios com os carros e as viagens da equipe
                dos setores escolhidos (e das unidades abaixo deles). Não libera
                os carros para reserva.
              </p>
            </div>
            {master || frota ? (
              <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
                {master ? "Como Master" : "Com a frota geral"}, a pessoa já vê
                os relatórios de todas as secretarias.
              </p>
            ) : (
              <>
                {setores.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum setor liberado.</p>
                ) : (
                  <ul className="flex flex-wrap gap-2">
                    {setores.map((r) => (
                      <li
                        key={r.id}
                        className="flex items-center gap-1 rounded-full border bg-card py-1 pl-3 pr-1 text-sm"
                      >
                        {rotuloSetor(r.secretariaId, r.superintendenciaId)}
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7 rounded-full"
                          disabled={ocupado !== null}
                          onClick={() => tirarSetor(r.id)}
                          aria-label={`Tirar ${rotuloSetor(r.secretariaId, r.superintendenciaId)}`}
                        >
                          {ocupado === `setor-${r.id}` ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <X className="size-3.5" />
                          )}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex gap-2">
                  <Select value={novoSetor} onValueChange={setNovoSetor}>
                    <SelectTrigger className="min-w-0 flex-1" aria-label="Setor para liberar">
                      <SelectValue placeholder="Escolha um setor…" />
                    </SelectTrigger>
                    <SelectContent>
                      {todasUnidades.map((o) => {
                        const k = chaveUnidade(o.secretariaId, o.superintendenciaId);
                        return (
                          <SelectItem key={k} value={k} disabled={jaTem.has(k)}>
                            <span style={{ paddingLeft: `${o.nivel * 12}px` }}>
                              {o.superintendenciaId
                                ? o.rotulo
                                : `${buscarOrgao(o.secretariaId)?.sigla ?? ""} — secretaria inteira`}
                            </span>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  <Button onClick={adicionarSetor} disabled={!novoSetor || ocupado !== null}>
                    {ocupado === "setor" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Plus className="size-4" />
                    )}
                    Liberar
                  </Button>
                </div>
              </>
            )}
          </section>

          <section aria-labelledby="ac-outros">
            <h3 id="ac-outros" className="text-sm font-semibold">Outras permissões</h3>
            <div className="divide-y">
              {AVULSAS.map((a) => {
                const Icone = a.icone;
                return (
                  <Linha
                    key={a.chave}
                    icone={<Icone className="size-4" />}
                    titulo={a.rotulo}
                    explica={
                      master
                        ? "Como Master, a pessoa já pode."
                        : a.chave === "nucleo.senha_resetar"
                          ? `${a.explica} Vale a partir de: ${unidadeDela}.`
                          : a.explica
                    }
                  >
                    <Switch
                      checked={master || temAvulsa(a.chave)}
                      disabled={master || ehEu || ocupado !== null}
                      onCheckedChange={(v) => alternarAvulsa(a.chave, v)}
                      aria-label={`${a.rotulo} para ${u.nome}`}
                    />
                  </Linha>
                );
              })}
            </div>
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}
