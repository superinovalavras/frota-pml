"use client";

import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/page-header";
import { cn } from "@/lib/utils";
import { useUsuarios } from "@/lib/store/usuarios-context";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { useSuperintendencias } from "@/lib/store/superintendencias-context";
import { useAcesso } from "@/lib/store/acesso-context";
import { notificarFalha, notificarOk } from "@/lib/notificacoes";
import {
  definirJornada,
  formatarDuracao,
  JORNADA_PADRAO_MIN,
  listarJornadas,
} from "@/lib/data/ponto";

/** 4h a 10h, de meia em meia hora. */
const OPCOES = Array.from({ length: 13 }, (_, i) => 240 + i * 30);

function rotulo(min: number) {
  return formatarDuracao(min).replace("h00", "h");
}

/**
 * Jornadas (Ponto): carga diária de cada pessoa das unidades que a pessoa
 * logada cuida. Sem ajuste, vale a jornada padrão de 8h.
 */
export function JornadasScreen() {
  const { usuarios } = useUsuarios();
  const orgaos = useOrgaos();
  const sups = useSuperintendencias();
  const acesso = useAcesso();
  const [jornadas, setJornadas] = useState<Map<string, number> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState<string | null>(null);
  const [busca, setBusca] = useState("");

  useEffect(() => {
    let vivo = true;
    listarJornadas()
      .then((m) => vivo && setJornadas(m))
      .catch((e) => vivo && setErro(e instanceof Error ? e.message : String(e)));
    return () => {
      vivo = false;
    };
  }, []);

  const pessoas = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    return usuarios
      .filter((u) => u.ativo !== false && u.perfil !== "portaria")
      .filter(
        (u) =>
          acesso.pode("ponto.aprovar", u.secretariaId, u.superintendenciaId) ||
          acesso.pode("ponto.configurar", u.secretariaId, u.superintendenciaId),
      )
      .filter((u) => !termo || u.nome.toLocaleLowerCase("pt-BR").includes(termo))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [usuarios, acesso, busca]);

  function unidade(secretariaId: string, sup: string | null) {
    const s = sup ? sups.buscarPorId(sup) : undefined;
    return s?.sigla || s?.nome || orgaos.buscarPorId(secretariaId)?.sigla || "";
  }

  async function mudar(id: string, nome: string, min: number) {
    setSalvando(id);
    try {
      await definirJornada(id, min === JORNADA_PADRAO_MIN ? null : min);
      setJornadas((m) => {
        const nova = new Map(m ?? []);
        if (min === JORNADA_PADRAO_MIN) nova.delete(id);
        else nova.set(id, min);
        return nova;
      });
      notificarOk(`Jornada de ${nome.split(" ")[0]}: ${rotulo(min)} por dia`);
    } catch (e) {
      notificarFalha("Não deu para mudar a jornada", e);
    } finally {
      setSalvando(null);
    }
  }

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-3xl">
      <PageHeader
        titulo="Jornadas"
        descricao="Quantas horas por dia cada pessoa deve cumprir. Sem ajuste, vale a jornada padrão de 8h."
      />

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar pelo nome"
          className="pl-9"
          aria-label="Buscar pelo nome"
        />
      </div>

      {erro ? (
        <Card className="p-4 text-sm text-destructive">Não deu para ler as jornadas: {erro}</Card>
      ) : !jornadas ? (
        <p className="text-sm text-muted-foreground">Lendo as jornadas…</p>
      ) : pessoas.length === 0 ? (
        <Card className="p-4 text-sm text-muted-foreground">
          {busca ? "Ninguém com esse nome." : "Nenhuma pessoa nas unidades que você cuida."}
        </Card>
      ) : (
        <Card className="divide-y p-0">
          {pessoas.map((u) => {
            const carga = jornadas.get(u.id) ?? JORNADA_PADRAO_MIN;
            const padrao = !jornadas.has(u.id);
            return (
              <div key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{u.nome}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[u.cargo, unidade(u.secretariaId, u.superintendenciaId)]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <span className={cn("text-xs", padrao ? "text-muted-foreground" : "sr-only")}>
                    padrão
                  </span>
                  <select
                    aria-label={`Jornada de ${u.nome}`}
                    value={carga}
                    disabled={salvando === u.id}
                    onChange={(e) => void mudar(u.id, u.nome, Number(e.target.value))}
                    className="h-10 rounded-lg border border-input bg-background px-3 text-sm tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                  >
                    {OPCOES.map((m) => (
                      <option key={m} value={m}>
                        {rotulo(m)} por dia
                      </option>
                    ))}
                    {!OPCOES.includes(carga) && (
                      <option value={carga}>{rotulo(carga)} por dia</option>
                    )}
                  </select>
                </label>
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
