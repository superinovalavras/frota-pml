"use client";

import { useState, type ReactNode } from "react";
import { Building2, ChevronRight, Crown } from "lucide-react";
import { Card } from "@/components/ui/card";
import { filhas } from "@/lib/unidades";
import type {
  Secretaria,
  Superintendencia,
  UnidadeResponsavel,
  Usuario,
} from "@/lib/mock/types";

interface No {
  chave: string;
  nome: string;
  sigla: string;
  /** Pessoas lotadas direto nesta unidade, já na ordem de exibição. */
  pessoas: Usuario[];
  filhos: No[];
  total: number;
  responsaveis: string[];
}

/**
 * Lista da Equipe em árvore: um bloco por secretaria e, dentro dele, as
 * subunidades (Subsecretaria › … › Setor) que abrem e fecham. Em cada
 * unidade, os responsáveis por ela vêm primeiro. Só aparecem unidades com
 * alguém (depois da busca e dos filtros).
 */
export function ArvoreEquipe({
  pessoas,
  orgaos,
  superintendencias,
  responsaveis,
  minhaSecretaria,
  abrirTudo,
  linha,
}: {
  pessoas: Usuario[];
  orgaos: Secretaria[];
  superintendencias: Superintendencia[];
  responsaveis: UnidadeResponsavel[];
  minhaSecretaria: string;
  /** Com busca ou filtro ativo: tudo aberto. */
  abrirTudo: boolean;
  linha: (u: Usuario) => ReactNode;
}) {
  const [trocados, setTrocados] = useState<Set<string>>(new Set());
  const alternar = (chave: string) =>
    setTrocados((s) => {
      const n = new Set(s);
      if (n.has(chave)) n.delete(chave);
      else n.add(chave);
      return n;
    });

  const nomePorId = new Map(pessoas.map((u) => [u.id, u.nome]));
  const subIds = new Set(superintendencias.map((s) => s.id));

  function ordenar(lista: Usuario[], sec: string, sup: string | null) {
    const resp = new Set(
      responsaveis
        .filter(
          (r) =>
            r.secretariaId === sec && (r.superintendenciaId ?? null) === sup,
        )
        .map((r) => r.profileId),
    );
    return [...lista].sort((a, b) => {
      const ra = resp.has(a.id) ? 0 : 1;
      const rb = resp.has(b.id) ? 0 : 1;
      if (ra !== rb) return ra - rb;
      const da = a.ativo === false ? 1 : 0;
      const db = b.ativo === false ? 1 : 0;
      if (da !== db) return da - db;
      return a.nome.localeCompare(b.nome, "pt-BR");
    });
  }

  function nomesResponsaveis(sec: string, sup: string | null): string[] {
    return responsaveis
      .filter(
        (r) => r.secretariaId === sec && (r.superintendenciaId ?? null) === sup,
      )
      .map((r) => nomePorId.get(r.profileId))
      .filter((n): n is string => !!n);
  }

  function montarSub(sec: string, s: Superintendencia): No {
    const filhos = filhas(superintendencias, sec, s.id)
      .map((f) => montarSub(sec, f))
      .filter((n) => n.total > 0);
    const diretas = ordenar(
      pessoas.filter((u) => u.superintendenciaId === s.id),
      sec,
      s.id,
    );
    return {
      chave: s.id,
      nome: s.nome,
      sigla: s.sigla,
      pessoas: diretas,
      filhos,
      total: diretas.length + filhos.reduce((t, f) => t + f.total, 0),
      responsaveis: nomesResponsaveis(sec, s.id),
    };
  }

  const secretarias = [...new Set(pessoas.map((u) => u.secretariaId))]
    .map((sec): No => {
      const orgao = orgaos.find((o) => o.id === sec);
      const filhos = filhas(superintendencias, sec, null)
        .map((s) => montarSub(sec, s))
        .filter((n) => n.total > 0);
      // Sem subunidade, ou com uma que não existe mais: direto na secretaria.
      const diretas = ordenar(
        pessoas.filter(
          (u) =>
            u.secretariaId === sec &&
            (!u.superintendenciaId || !subIds.has(u.superintendenciaId)),
        ),
        sec,
        null,
      );
      return {
        chave: `sec:${sec}`,
        nome: orgao?.nome ?? "Secretaria",
        sigla: orgao?.sigla ?? "",
        pessoas: diretas,
        filhos,
        total: diretas.length + filhos.reduce((t, f) => t + f.total, 0),
        responsaveis: nomesResponsaveis(sec, null),
      };
    })
    .sort((a, b) => {
      const ma = a.chave === `sec:${minhaSecretaria}` ? 0 : 1;
      const mb = b.chave === `sec:${minhaSecretaria}` ? 0 : 1;
      if (ma !== mb) return ma - mb;
      return a.nome.localeCompare(b.nome, "pt-BR");
    });

  const umaSo = secretarias.length === 1;
  const aberto = (no: No, nivel: number) => {
    const padrao =
      abrirTudo || nivel > 0 || umaSo || no.chave === `sec:${minhaSecretaria}`;
    return trocados.has(no.chave) ? !padrao : padrao;
  };

  function cabecalho(no: No, nivel: number) {
    const ab = aberto(no, nivel);
    const raiz = nivel === 0;
    return (
      <button
        type="button"
        onClick={() => alternar(no.chave)}
        aria-expanded={ab}
        className={`flex w-full items-center gap-2.5 text-left transition-colors ${
          raiz
            ? "bg-primary px-4 py-3 text-primary-foreground hover:bg-primary/90"
            : "bg-accent px-3 py-2.5 text-foreground hover:bg-accent/70"
        }`}
      >
        <ChevronRight
          className={`size-4 shrink-0 transition-transform ${
            ab ? "rotate-90" : ""
          } ${raiz ? "text-primary-foreground/80" : "text-primary"}`}
        />
        {raiz && <Building2 className="size-5 shrink-0" />}
        <span className="min-w-0 flex-1">
          <span
            className={`block truncate ${
              raiz ? "text-base font-semibold" : "text-sm font-semibold"
            }`}
          >
            {no.nome}
            {no.sigla && (
              <span
                className={`ml-2 text-xs font-medium ${
                  raiz ? "text-primary-foreground/75" : "text-muted-foreground"
                }`}
              >
                {no.sigla}
              </span>
            )}
          </span>
          {no.responsaveis.length > 0 && (
            <span
              className={`mt-0.5 flex items-center gap-1 truncate text-xs ${
                raiz ? "text-primary-foreground/85" : "text-muted-foreground"
              }`}
            >
              <Crown
                className={`size-3 shrink-0 ${
                  raiz ? "text-pml-yellow" : "text-primary"
                }`}
              />
              Responsável: {no.responsaveis.join(", ")}
            </span>
          )}
        </span>
        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
            raiz
              ? "bg-primary-foreground/20 text-primary-foreground"
              : "bg-card text-foreground ring-1 ring-border"
          }`}
          aria-label={`${no.total} pessoa${no.total === 1 ? "" : "s"}`}
        >
          {no.total}
        </span>
      </button>
    );
  }

  function corpo(no: No, nivel: number): ReactNode {
    return (
      <div className="space-y-2 p-2 sm:p-3">
        {no.pessoas.length > 0 && (
          <ul className="divide-y overflow-hidden rounded-lg border bg-card shadow-xs">
            {no.pessoas.map((u) => (
              <li key={u.id}>{linha(u)}</li>
            ))}
          </ul>
        )}
        {no.filhos.map((f) => (
          <div
            key={f.chave}
            className={`overflow-hidden rounded-lg border border-l-4 bg-muted/60 ${
              nivel === 0 ? "border-l-primary" : "border-l-primary/50"
            }`}
          >
            {cabecalho(f, nivel + 1)}
            {aberto(f, nivel + 1) && corpo(f, nivel + 1)}
          </div>
        ))}
      </div>
    );
  }

  if (secretarias.length === 0) {
    return (
      <Card className="py-16 text-center text-sm text-muted-foreground">
        Ninguém encontrado.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {secretarias.map((s) => (
        <Card
          key={s.chave}
          className="gap-0 overflow-hidden border-primary/30 bg-muted/40 p-0 shadow-sm"
        >
          {cabecalho(s, 0)}
          {aberto(s, 0) && corpo(s, 0)}
        </Card>
      ))}
    </div>
  );
}
