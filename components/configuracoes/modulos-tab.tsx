"use client";

import { Fragment, useState } from "react";
import { ChevronRight, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useConfirmacao } from "@/components/confirmacao-provider";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { useSuperintendencias } from "@/lib/store/superintendencias-context";
import { recarregarNucleo, useNucleo } from "@/lib/store/nucleo";
import { definirModulo, definirModuloUnidade, type Nucleo } from "@/lib/data/nucleo";
import { cn } from "@/lib/utils";
import type { Superintendencia } from "@/lib/mock/types";

/**
 * Módulos ligados por secretaria ou por unidade (Administração geral). O
 * núcleo (pessoas, unidades, permissões, avisos) vale sempre e não aparece.
 * - Frota: fica ligada em todas as secretarias (não liga por unidade).
 * - Os demais só podem ser ligados quando ficarem prontos.
 * - Ligado numa unidade, vale para ela e para as de baixo (migration 0035).
 */
export function ModulosTab() {
  const nucleo = useNucleo();
  const { orgaos } = useOrgaos();
  const { superintendencias } = useSuperintendencias();
  const { avisar } = useConfirmacao();
  const [salvando, setSalvando] = useState<string | null>(null);
  const [abertas, setAbertas] = useState<Set<string>>(new Set());

  if (!nucleo) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Carregando módulos…
      </p>
    );
  }

  const modulos = nucleo.modulos.filter((m) => m.id !== "nucleo");
  const secretarias = [...orgaos].sort((a, b) =>
    a.nome.localeCompare(b.nome, "pt-BR"),
  );

  async function alternar(id: string, salvar: () => Promise<void>) {
    setSalvando(id);
    try {
      await salvar();
      recarregarNucleo();
    } catch (e) {
      await avisar({
        titulo: "Não foi possível alterar",
        mensagem: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setSalvando(null);
    }
  }

  function abrirFechar(sec: string) {
    setAbertas((a) => {
      const n = new Set(a);
      if (n.has(sec)) n.delete(sec);
      else n.add(sec);
      return n;
    });
  }

  return (
    <div className="space-y-4">
      <p className="max-w-2xl text-sm text-muted-foreground">
        Cada secretaria usa só as ferramentas ligadas para ela: o menu de
        ferramentas e o quadro de permissões mostram apenas essas. Para ligar
        só numa parte da secretaria, abra as unidades dela: ligado numa
        unidade, vale para ela e para as de baixo. Pessoas, unidades,
        permissões e avisos valem para todas.
      </p>
      {/* Rola dentro do cartão para o cabeçalho (nomes dos módulos) ficar sempre à vista. */}
      <Card className="max-h-[calc(100dvh-14rem)] min-h-80 gap-0 overflow-auto p-0">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-muted text-left shadow-[0_1px_0_var(--border)]">
            <tr>
              <th className="px-4 py-2.5 font-semibold">Secretaria</th>
              {modulos.map((m) => (
                <th key={m.id} className="px-4 py-2.5 text-center font-semibold">
                  {m.nome}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {m.id === "frota"
                      ? "ligada em todas"
                      : m.disponivel
                        ? "disponível"
                        : "em breve"}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {secretarias.map((s) => {
              const unidades = arvore(superintendencias.filter((u) => u.secretariaId === s.id));
              const aberta = abertas.has(s.id);
              return (
                <Fragment key={s.id}>
                  <tr>
                    <td className="px-4 py-2.5">
                      <span className="font-medium">{s.nome}</span>
                      {s.sigla && (
                        <span className="ml-1.5 text-xs text-muted-foreground">{s.sigla}</span>
                      )}
                      {unidades.length > 0 && (
                        <button
                          type="button"
                          aria-expanded={aberta}
                          onClick={() => abrirFechar(s.id)}
                          className="mt-0.5 flex items-center gap-1 rounded text-xs font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                        >
                          <ChevronRight
                            aria-hidden
                            className={cn("size-3.5 transition-transform", aberta && "rotate-90")}
                          />
                          {aberta ? "Fechar as unidades" : `Ligar só em unidades (${unidades.length})`}
                        </button>
                      )}
                    </td>
                    {modulos.map((m) => {
                      const ligado = !!nucleo.ligados.get(s.id)?.has(m.id);
                      const id = `${s.id}:${m.id}`;
                      const travado = m.id === "frota" || !m.disponivel;
                      const emUnidades = ligado ? 0 : contarUnidades(nucleo, s.id, m.id);
                      return (
                        <td key={m.id} className="px-4 py-2.5 text-center">
                          <span className="inline-flex items-center gap-2">
                            {salvando === id && (
                              <Loader2 className="size-4 animate-spin text-muted-foreground" />
                            )}
                            <Switch
                              checked={ligado}
                              disabled={travado || salvando !== null}
                              onCheckedChange={(v) => alternar(id, () => definirModulo(s.id, m.id, v))}
                              aria-label={`${m.nome} em ${s.nome} inteira`}
                            />
                          </span>
                          {emUnidades > 0 && (
                            <span className="block text-xs text-muted-foreground">
                              {emUnidades === 1 ? "em 1 unidade" : `em ${emUnidades} unidades`}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  {aberta &&
                    unidades.map(({ u, nivel }) => (
                      <tr key={u.id} className="bg-muted/20">
                        <td className="py-2 pr-4" style={{ paddingLeft: `${1.75 + nivel * 1.25}rem` }}>
                          {u.nome}
                          {u.sigla && <span className="ml-1.5 text-xs text-muted-foreground">{u.sigla}</span>}
                        </td>
                        {modulos.map((m) => {
                          if (m.id === "frota") {
                            return (
                              <td key={m.id} className="px-4 py-2 text-center text-xs text-muted-foreground">
                                pela secretaria
                              </td>
                            );
                          }
                          const daSecretaria = !!nucleo.ligados.get(s.id)?.has(m.id);
                          const daDeCima = !daSecretaria && herdaDeCima(nucleo, u.id, m.id);
                          const proprio = !!nucleo.ligadosUnidade.get(u.id)?.has(m.id);
                          const herdado = daSecretaria || daDeCima;
                          const id = `${u.id}:${m.id}`;
                          return (
                            <td key={m.id} className="px-4 py-2 text-center">
                              <span className="inline-flex items-center gap-2">
                                {salvando === id && (
                                  <Loader2 className="size-4 animate-spin text-muted-foreground" />
                                )}
                                <Switch
                                  checked={proprio || herdado}
                                  disabled={!m.disponivel || herdado || salvando !== null}
                                  onCheckedChange={(v) =>
                                    alternar(id, () => definirModuloUnidade(u.id, m.id, v))
                                  }
                                  aria-label={`${m.nome} em ${u.nome}`}
                                />
                              </span>
                              {herdado && (
                                <span className="block text-xs text-muted-foreground">
                                  {daSecretaria ? "pela secretaria" : "pela unidade de cima"}
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

/** Unidades em ordem de árvore, com o nível de cada uma. */
function arvore(lista: Superintendencia[]): { u: Superintendencia; nivel: number }[] {
  const filhos = new Map<string | null, Superintendencia[]>();
  const ids = new Set(lista.map((u) => u.id));
  for (const u of lista) {
    const pai = u.parentId && ids.has(u.parentId) ? u.parentId : null;
    filhos.set(pai, [...(filhos.get(pai) ?? []), u]);
  }
  const saida: { u: Superintendencia; nivel: number }[] = [];
  const visitar = (pai: string | null, nivel: number) => {
    for (const u of (filhos.get(pai) ?? []).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))) {
      saida.push({ u, nivel });
      visitar(u.id, nivel + 1);
    }
  };
  visitar(null, 0);
  return saida;
}

/** Alguma unidade acima desta tem o módulo ligado? */
function herdaDeCima(n: Nucleo, unidade: string, modulo: string): boolean {
  const vistas = new Set<string>([unidade]);
  for (let u = n.paiDe.get(unidade) ?? null; u && !vistas.has(u); u = n.paiDe.get(u) ?? null) {
    vistas.add(u);
    if (n.ligadosUnidade.get(u)?.has(modulo)) return true;
  }
  return false;
}

/** Em quantas unidades desta secretaria o módulo está ligado. */
function contarUnidades(n: Nucleo, secretaria: string, modulo: string): number {
  let total = 0;
  for (const [u, mods] of n.ligadosUnidade) {
    if (mods.has(modulo) && n.secretariaDe.get(u) === secretaria) total++;
  }
  return total;
}
