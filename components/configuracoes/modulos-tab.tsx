"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useConfirmacao } from "@/components/confirmacao-provider";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { recarregarNucleo, useNucleo } from "@/lib/store/nucleo";
import { definirModulo } from "@/lib/data/nucleo";

/**
 * Módulos ligados por secretaria (Administração geral). O núcleo (pessoas,
 * unidades, permissões, avisos) vale sempre e não aparece aqui.
 * - Frota: fica ligada em todas enquanto é o único módulo em uso (desligar
 *   ainda não esconde as telas dela).
 * - Os demais só podem ser ligados quando ficarem prontos.
 */
export function ModulosTab() {
  const nucleo = useNucleo();
  const { orgaos } = useOrgaos();
  const { avisar } = useConfirmacao();
  const [salvando, setSalvando] = useState<string | null>(null);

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

  async function alternar(sec: string, mod: string, ligar: boolean) {
    const id = `${sec}:${mod}`;
    setSalvando(id);
    try {
      await definirModulo(sec, mod, ligar);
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

  return (
    <div className="space-y-4">
      <p className="max-w-2xl text-sm text-muted-foreground">
        Cada secretaria usa só as ferramentas ligadas para ela: o menu de
        ferramentas e o quadro de permissões mostram apenas essas. Pessoas,
        unidades, permissões e avisos valem para todas.
      </p>
      <Card className="gap-0 overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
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
            {secretarias.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-2.5">
                  <span className="font-medium">{s.nome}</span>
                  {s.sigla && (
                    <span className="ml-1.5 text-xs text-muted-foreground">{s.sigla}</span>
                  )}
                </td>
                {modulos.map((m) => {
                  const ligado = !!nucleo.ligados.get(s.id)?.has(m.id);
                  const id = `${s.id}:${m.id}`;
                  const travado = m.id === "frota" || !m.disponivel;
                  return (
                    <td key={m.id} className="px-4 py-2.5 text-center">
                      <span className="inline-flex items-center gap-2">
                        {salvando === id && (
                          <Loader2 className="size-4 animate-spin text-muted-foreground" />
                        )}
                        <Switch
                          checked={ligado}
                          disabled={travado || salvando !== null}
                          onCheckedChange={(v) => alternar(s.id, m.id, v)}
                          aria-label={`${m.nome} em ${s.nome}`}
                        />
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
