"use client";

import { useCallback, useEffect, useState } from "react";
import { History, Loader2, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useConfirmacao } from "@/components/confirmacao-provider";
import { useAcesso } from "@/lib/store/acesso-context";
import { useUsuarios } from "@/lib/store/usuarios-context";
import { usePerfil } from "@/lib/perfil-context";
import { definirPermissao, listarHistoricoPermissoes } from "@/lib/data/frota";
import {
  GRUPOS_PERMISSAO,
  MOTIVO_HISTORICO,
  PACOTE_GESTOR_FROTA,
  ROTULO_PERMISSAO,
  type Permissao,
  type PermissaoHistorico,
} from "@/lib/permissoes";
import type { Usuario } from "@/lib/mock/types";

/**
 * Quem está logado pode conceder/revogar permissões avulsas a esta pessoa?
 * Espelho de pode_conceder (migration 0023): responsável pela unidade dela
 * (ou Master); nunca a si mesmo, ao Master, a desativados nem a outro
 * responsável. Comunicados: só quem gere a secretaria inteira.
 */
export function usePodeConceder() {
  const acesso = useAcesso();
  const { usuario: eu } = usePerfil();
  return useCallback(
    (alvo: Usuario, perm?: Permissao): boolean => {
      if (alvo.id === eu.id || alvo.perfil === "master" || alvo.ativo === false) {
        return false;
      }
      if (acesso.dados.responsaveis.some((r) => r.profileId === alvo.id)) {
        return false;
      }
      if (!acesso.gereUnidade(alvo.secretariaId, alvo.superintendenciaId)) {
        return false;
      }
      if (perm === "comunicados") {
        return acesso.gereUnidade(alvo.secretariaId, null);
      }
      return true;
    },
    [acesso, eu.id],
  );
}

/** Permissões avulsas (sem frota_geral) que a pessoa tem hoje. */
export function permissoesDe(
  pessoaId: string,
  linhas: { profileId: string; permissao: string }[],
): Set<string> {
  return new Set(
    linhas
      .filter((p) => p.profileId === pessoaId && p.permissao !== "frota_geral")
      .map((p) => p.permissao),
  );
}

function fmtData(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

export function PermissoesDialog({
  pessoa,
  onClose,
}: {
  pessoa: Usuario | null;
  onClose: () => void;
}) {
  const acesso = useAcesso();
  const { buscarPorId: buscarUsuario } = useUsuarios();
  const { avisar } = useConfirmacao();
  const podeConceder = usePodeConceder();
  const [salvando, setSalvando] = useState<string | null>(null);
  const [historico, setHistorico] = useState<PermissaoHistorico[] | null>(null);

  const ativas = pessoa
    ? permissoesDe(pessoa.id, acesso.dados.permissoes)
    : new Set<string>();

  const carregarHistorico = useCallback(async () => {
    if (!pessoa) return;
    try {
      setHistorico(await listarHistoricoPermissoes(pessoa.id));
    } catch (e) {
      console.error(e);
      setHistorico([]);
    }
  }, [pessoa]);

  // O pai remonta o painel por pessoa (key), então o histórico começa vazio.
  useEffect(() => {
    if (!pessoa) return;
    let vivo = true;
    listarHistoricoPermissoes(pessoa.id)
      .then((h) => {
        if (vivo) setHistorico(h);
      })
      .catch((e) => {
        console.error(e);
        if (vivo) setHistorico([]);
      });
    return () => {
      vivo = false;
    };
  }, [pessoa]);

  async function alternar(perms: Permissao[], ligar: boolean) {
    if (!pessoa) return;
    setSalvando(perms.length > 1 ? "pacote" : perms[0]);
    try {
      for (const p of perms) {
        if (ativas.has(p) === ligar) continue;
        await definirPermissao(pessoa.id, p, ligar);
      }
    } catch (e) {
      await avisar({
        titulo: "Não foi possível alterar",
        mensagem: e instanceof Error ? e.message : String(e),
      });
    } finally {
      acesso.recarregar();
      await carregarHistorico();
      setSalvando(null);
    }
  }

  const pacoteLigado = PACOTE_GESTOR_FROTA.every((p) => ativas.has(p));
  const nomeDe = (id: string | null) =>
    id ? (buscarUsuario(id)?.nome ?? "alguém de fora da sua equipe") : "o sistema";

  return (
    <Dialog open={pessoa !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Permissões de {pessoa?.nome.split(" ")[0]}</DialogTitle>
          <DialogDescription>
            Valem para a unidade da pessoa e as de baixo. Se você deixar de ser
            responsável pela unidade, as permissões que você deu caem junto.
          </DialogDescription>
        </DialogHeader>

        {pessoa && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 p-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Truck className="size-4 mt-0.5 text-primary shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium">Gestor da frota</p>
                  <p className="text-xs text-muted-foreground">
                    Liga de uma vez tudo de veículos e de reservas.
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant={pacoteLigado ? "outline" : "default"}
                disabled={salvando !== null || !podeConceder(pessoa)}
                onClick={() => alternar(PACOTE_GESTOR_FROTA, !pacoteLigado)}
              >
                {salvando === "pacote" && <Loader2 className="size-4 animate-spin" />}
                {pacoteLigado ? "Desligar tudo" : "Ligar tudo"}
              </Button>
            </div>

            {GRUPOS_PERMISSAO.map((g) => (
              <section key={g.id} className="space-y-1">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {g.rotulo}
                </h3>
                <ul className="divide-y rounded-lg border">
                  {g.itens.map((i) => {
                    const ligada = ativas.has(i.id);
                    const pode = podeConceder(pessoa, i.id);
                    return (
                      <li key={i.id} className="flex items-center gap-3 px-3 py-2.5">
                        <div className="flex-1 min-w-0">
                          <label
                            htmlFor={`perm-${i.id}`}
                            className="text-sm font-medium cursor-pointer"
                          >
                            {i.rotulo}
                          </label>
                          <p className="text-xs text-muted-foreground">
                            {pode || ligada
                              ? i.descricao
                              : "Só quem é responsável pela secretaria inteira concede."}
                          </p>
                        </div>
                        {salvando === i.id && (
                          <Loader2 className="size-4 animate-spin text-muted-foreground" />
                        )}
                        <Switch
                          id={`perm-${i.id}`}
                          checked={ligada}
                          disabled={salvando !== null || !pode}
                          onCheckedChange={(v) => alternar([i.id], v)}
                          aria-label={`${g.rotulo}: ${i.rotulo}`}
                        />
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}

            <section className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <History className="size-3.5" /> Histórico
              </h3>
              {historico === null ? (
                <p className="text-sm text-muted-foreground">Carregando…</p>
              ) : historico.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhuma alteração registrada.
                </p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {historico.map((h) => {
                    const motivo = MOTIVO_HISTORICO[h.motivo] ?? h.motivo;
                    return (
                      <li key={h.id} className="rounded-md bg-muted/40 px-3 py-2">
                        <span
                          className={
                            h.acao === "concedida"
                              ? "font-medium text-emerald-700 dark:text-emerald-400"
                              : "font-medium text-destructive"
                          }
                        >
                          {h.acao === "concedida" ? "Concedida" : "Retirada"}
                        </span>{" "}
                        {ROTULO_PERMISSAO[h.permissao] ?? h.permissao}
                        <p className="text-xs text-muted-foreground">
                          {fmtData(h.em)} · por {nomeDe(h.feitoPor)}
                          {motivo ? ` · ${motivo}` : ""}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
