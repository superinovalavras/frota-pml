"use client";

import { useMemo, useState } from "react";
import {
  ChevronRight,
  Crown,
  KeySquare,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useConfirmacao } from "@/components/confirmacao-provider";
import { useAcesso } from "@/lib/store/acesso-context";
import { useUsuarios } from "@/lib/store/usuarios-context";
import { definirPermissao } from "@/lib/data/frota";
import { FROTA_GERAL, GRUPOS_PERMISSAO, type Permissao } from "@/lib/permissoes";
import { gruposPorArea, itensVisiveis, useNucleo } from "@/lib/store/nucleo";
import {
  PermissoesPainel,
  permissoesDe,
  usePodeConceder,
} from "@/components/equipe/permissoes-pessoa";
import { iniciaisDe } from "@/components/equipe/ficha-pessoa";
import type { Usuario } from "@/lib/mock/types";

type Visao = "pessoa" | "permissao";

function fmtDia(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

function busca(lista: Usuario[], termo: string): Usuario[] {
  const t = termo.trim().toLowerCase();
  if (!t) return lista;
  return lista.filter((u) =>
    [u.nome, u.masp, u.email, u.cargo].some((v) =>
      (v ?? "").toLowerCase().includes(t),
    ),
  );
}

function Pessoa({
  u,
  detalhe,
  className = "",
}: {
  u: Usuario;
  detalhe: string;
  className?: string;
}) {
  return (
    <span className={`flex min-w-0 flex-1 items-center gap-3 ${className}`}>
      <Avatar className="size-8">
        {u.fotoUrl && <AvatarImage src={u.fotoUrl} alt="" />}
        <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
          {iniciaisDe(u.nome)}
        </AvatarFallback>
      </Avatar>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{u.nome}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {detalhe}
        </span>
      </span>
    </span>
  );
}

/**
 * Aba Permissões da Equipe, com dois caminhos:
 * - Por pessoa: escolhe alguém e liga/desliga as permissões dele.
 * - Por permissão: escolhe uma permissão e vê quem a tem; retira ou concede.
 * Só lista quem `usePodeConceder` permite mexer (espelho de pode_conceder).
 */
export function AbaPermissoes({
  pessoas,
  concediveis,
  caminho,
}: {
  /** Todas as pessoas que quem está logado enxerga na Equipe. */
  pessoas: Usuario[];
  /** As que ele pode dar permissão. */
  concediveis: Usuario[];
  caminho: (sec: string, sup: string | null) => string;
}) {
  const [visao, setVisao] = useState<Visao>("pessoa");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-muted-foreground max-w-2xl">
          Repasse parte do que você faz a quem está abaixo de você. A permissão
          vale para a unidade da pessoa e as de baixo, e cai se você deixar de
          ser responsável, se a pessoa mudar de unidade ou for desativada. Tudo
          fica no histórico.
        </p>
        <div
          role="radiogroup"
          aria-label="Ver permissões"
          className="inline-flex rounded-lg border bg-card p-1 shadow-xs"
        >
          {(
            [
              { id: "pessoa", rotulo: "Por pessoa", icone: UserRound },
              { id: "permissao", rotulo: "Por permissão", icone: KeySquare },
            ] as const
          ).map((o) => {
            const ativo = visao === o.id;
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={ativo}
                onClick={() => setVisao(o.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  ativo
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <o.icone className="size-4" />
                {o.rotulo}
              </button>
            );
          })}
        </div>
      </div>

      {concediveis.length === 0 ? (
        <Card className="py-16 text-center text-sm text-muted-foreground">
          Ninguém abaixo de você para receber permissões.
        </Card>
      ) : visao === "pessoa" ? (
        <PorPessoa concediveis={concediveis} caminho={caminho} />
      ) : (
        <PorPermissao
          pessoas={pessoas}
          concediveis={concediveis}
          caminho={caminho}
        />
      )}
    </div>
  );
}

function PorPessoa({
  concediveis,
  caminho,
}: {
  concediveis: Usuario[];
  caminho: (sec: string, sup: string | null) => string;
}) {
  const acesso = useAcesso();
  const [termo, setTermo] = useState("");
  const [escolhidaId, setEscolhidaId] = useState<string | null>(null);
  const escolhida = concediveis.find((u) => u.id === escolhidaId) ?? null;
  const lista = busca(concediveis, termo);

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(240px,320px)_1fr] md:items-start">
      <Card className="gap-0 p-0 overflow-hidden">
        <div className="relative border-b p-2">
          <Search className="pointer-events-none absolute left-[18px] top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            placeholder="Buscar pessoa…"
            className="pl-8"
            aria-label="Buscar pessoa"
          />
        </div>
        {lista.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            Ninguém encontrado.
          </p>
        ) : (
          <ul className="max-h-[60vh] divide-y overflow-y-auto">
            {lista.map((u) => {
              const n = permissoesDe(u.id, acesso.dados.permissoes).size;
              const ativa = u.id === escolhidaId;
              return (
                <li key={u.id}>
                  <button
                    type="button"
                    onClick={() => setEscolhidaId(u.id)}
                    aria-current={ativa}
                    className={`flex w-full items-center gap-2 px-3 py-2.5 text-left transition-colors ${
                      ativa
                        ? "bg-accent shadow-[inset_4px_0_0_var(--primary)]"
                        : "hover:bg-muted/60"
                    }`}
                  >
                    <Pessoa
                      u={u}
                      detalhe={caminho(u.secretariaId, u.superintendenciaId)}
                    />
                    {n > 0 && (
                      <Badge variant="secondary" className="gap-1 tabular-nums">
                        <ShieldCheck className="size-3" /> {n}
                      </Badge>
                    )}
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card className="p-4">
        {escolhida ? (
          <div className="space-y-4">
            <div className="border-b pb-3">
              <Pessoa
                u={escolhida}
                detalhe={caminho(
                  escolhida.secretariaId,
                  escolhida.superintendenciaId,
                )}
              />
            </div>
            <PermissoesPainel key={escolhida.id} pessoa={escolhida} />
          </div>
        ) : (
          <p className="py-12 text-center text-sm text-muted-foreground">
            Escolha uma pessoa na lista para ver e mudar as permissões dela.
          </p>
        )}
      </Card>
    </div>
  );
}

function PorPermissao({
  pessoas,
  concediveis,
  caminho,
}: {
  pessoas: Usuario[];
  concediveis: Usuario[];
  caminho: (sec: string, sup: string | null) => string;
}) {
  const acesso = useAcesso();
  const { buscarPorId: buscarUsuario } = useUsuarios();
  const { avisar } = useConfirmacao();
  const podeConceder = usePodeConceder();
  const nucleo = useNucleo();
  // Catálogo do banco por área (só módulos disponíveis); enquanto carrega,
  // o catálogo fixo do código.
  const grupos = useMemo(
    () =>
      nucleo
        ? gruposPorArea(itensVisiveis(nucleo, null)).map((g) => ({
            id: g.id as string,
            rotulo: g.rotulo,
            itens: g.itens.map((i) => ({
              id: i.chave as Permissao,
              rotulo: i.rotulo,
              descricao: i.descricao,
            })),
          }))
        : GRUPOS_PERMISSAO,
    [nucleo],
  );
  const todas = grupos.flatMap((g) => g.itens);
  const [permId, setPermId] = useState<Permissao>(todas[0].id);
  const [termo, setTermo] = useState("");
  const [salvando, setSalvando] = useState<string | null>(null);

  const visiveis = useMemo(
    () => new Map(pessoas.map((u) => [u.id, u])),
    [pessoas],
  );

  /** Linhas de permissão avulsa por permissão, só de quem eu enxergo. */
  const porPermissao = useMemo(() => {
    const m = new Map<
      string,
      { u: Usuario; por: string | null; em: string }[]
    >();
    for (const p of acesso.dados.permissoes) {
      const u = visiveis.get(p.profileId);
      if (!u || p.permissao === FROTA_GERAL) continue;
      const l = m.get(p.permissao) ?? [];
      l.push({ u, por: p.concedidaPor, em: p.criadoEm });
      m.set(p.permissao, l);
    }
    for (const l of m.values())
      l.sort((a, b) => a.u.nome.localeCompare(b.u.nome, "pt-BR"));
    return m;
  }, [acesso.dados.permissoes, visiveis]);

  const item = todas.find((i) => i.id === permId) ?? todas[0];
  const grupo = grupos.find((g) =>
    g.itens.some((i) => i.id === item.id),
  );
  const donos = porPermissao.get(item.id) ?? [];
  const idsDonos = new Set(donos.map((d) => d.u.id));
  const candidatos = busca(
    concediveis.filter((u) => !idsDonos.has(u.id) && podeConceder(u, item.id)),
    termo,
  );

  async function mudar(u: Usuario, ligar: boolean) {
    setSalvando(u.id);
    try {
      await definirPermissao(u.id, item.id, ligar);
    } catch (e) {
      await avisar({
        titulo: ligar
          ? "Não foi possível conceder"
          : "Não foi possível retirar",
        mensagem: e instanceof Error ? e.message : String(e),
      });
    } finally {
      acesso.recarregar();
      setSalvando(null);
    }
  }

  const nomeDe = (id: string | null) =>
    id
      ? (buscarUsuario(id)?.nome ?? "alguém de fora da sua equipe")
      : "o sistema";

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(240px,320px)_1fr] md:items-start">
      <Card className="gap-0 p-2">
        <nav aria-label="Permissões" className="space-y-3">
          {grupos.map((g) => (
            <section key={g.id}>
              <h3 className="mb-1 rounded-md bg-muted px-2.5 py-1.5 text-xs font-bold uppercase tracking-wide text-foreground">
                {g.rotulo}
              </h3>
              <ul>
                {g.itens.map((i) => {
                  const n = porPermissao.get(i.id)?.length ?? 0;
                  const ativa = i.id === item.id;
                  return (
                    <li key={i.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setPermId(i.id);
                          setTermo("");
                        }}
                        aria-current={ativa}
                        className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors ${
                          ativa
                            ? "bg-primary font-semibold text-primary-foreground [&_*]:text-primary-foreground"
                            : "hover:bg-muted/60"
                        }`}
                      >
                        {i.rotulo}
                        <span
                          className={`tabular-nums text-xs ${
                            n > 0 ? "text-foreground" : "text-muted-foreground"
                          }`}
                          aria-label={`${n} pessoa${n === 1 ? "" : "s"}`}
                        >
                          {n}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>
      </Card>

      <Card className="gap-0 p-0 overflow-hidden">
        <div className="space-y-1 border-b bg-accent p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {grupo?.rotulo}
          </p>
          <h3 className="text-base font-semibold">{item.rotulo}</h3>
          <p className="text-sm text-muted-foreground">{item.descricao}</p>
          <p className="flex items-start gap-1.5 pt-1 text-xs text-muted-foreground">
            <Crown className="mt-0.5 size-3.5 shrink-0 text-primary" />
            Responsáveis da unidade já têm todas as permissões nela; aqui
            aparecem só as concedidas avulsas.
          </p>
        </div>

        <section className="p-4 space-y-2">
          <h4 className="text-sm font-semibold">
            Quem tem{" "}
            <span className="text-muted-foreground tabular-nums">
              ({donos.length})
            </span>
          </h4>
          {donos.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Ninguém tem esta permissão avulsa.
            </p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {donos.map(({ u, por, em }) => {
                const pode = podeConceder(u, item.id);
                return (
                  <li key={u.id} className="flex items-center gap-2 px-3 py-2">
                    <Pessoa
                      u={u}
                      detalhe={`${caminho(u.secretariaId, u.superintendenciaId)} · por ${nomeDe(por)}${em ? ` em ${fmtDia(em)}` : ""}`}
                    />
                    {pode && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => mudar(u, false)}
                        disabled={salvando !== null}
                        aria-label={`Retirar de ${u.nome}`}
                      >
                        {salvando === u.id ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <X className="size-4" />
                        )}
                        Retirar
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="space-y-2 border-t p-4">
          <h4 className="text-sm font-semibold">Conceder a mais alguém</h4>
          {concediveis.every(
            (u) => idsDonos.has(u.id) || !podeConceder(u, item.id),
          ) ? (
            <p className="text-sm text-muted-foreground">
              {concediveis.some((u) => !idsDonos.has(u.id))
                ? "Só quem é responsável pela secretaria inteira concede esta."
                : "Todos que você pode escolher já têm esta permissão."}
            </p>
          ) : (
            <>
              <div className="relative max-w-sm">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={termo}
                  onChange={(e) => setTermo(e.target.value)}
                  placeholder="Buscar pessoa…"
                  className="pl-8"
                  aria-label="Buscar pessoa para conceder"
                />
              </div>
              {candidatos.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Ninguém encontrado.
                </p>
              ) : (
                <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border">
                  {candidatos.map((u) => (
                    <li
                      key={u.id}
                      className="flex items-center gap-2 px-3 py-2"
                    >
                      <Pessoa
                        u={u}
                        detalhe={caminho(u.secretariaId, u.superintendenciaId)}
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => mudar(u, true)}
                        disabled={salvando !== null}
                        aria-label={`Conceder a ${u.nome}`}
                      >
                        {salvando === u.id ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Plus className="size-4" />
                        )}
                        Conceder
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      </Card>
    </div>
  );
}
