"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronDown, History, Loader2, Package, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useConfirmacao } from "@/components/confirmacao-provider";
import { useAcesso } from "@/lib/store/acesso-context";
import { useUsuarios } from "@/lib/store/usuarios-context";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { useSuperintendencias } from "@/lib/store/superintendencias-context";
import { usePerfil } from "@/lib/perfil-context";
import { definirPermissao, listarHistoricoPermissoes } from "@/lib/data/frota";
import { aplicarPacote, retirarPacote } from "@/lib/data/nucleo";
import {
  gruposPorArea,
  itensVisiveis,
  moduloLigado,
  pacotesVisiveis,
  useNucleo,
} from "@/lib/store/nucleo";
import {
  MOTIVO_HISTORICO,
  FROTA_GERAL,
  chavePermissao,
  rotuloPermissao,
  type Permissao,
  type PermissaoHistorico,
} from "@/lib/permissoes";
import type { Usuario } from "@/lib/mock/types";

const CONCEDER: Permissao = "nucleo.permissoes_conceder";
const COMUNICADOS: Permissao = "nucleo.comunicados";

/**
 * Quem está logado pode conceder/revogar permissões a esta pessoa?
 * Espelho de pode_conceder (migration 0031):
 * - nunca a si mesmo, ao Master, a desativados nem a outro responsável;
 * - o módulo da permissão precisa estar ligado na secretaria da pessoa;
 * - responsável pela unidade dela (ou Master): tudo (Comunicados: só quem
 *   gere a secretaria inteira);
 * - quem recebeu "Distribuir permissões" na unidade dela: só o que ele mesmo
 *   pode ali, e nunca a própria "Distribuir".
 * Sem `perm`: pode mexer em alguma permissão desta pessoa?
 */
export function usePodeConceder() {
  const acesso = useAcesso();
  const nucleo = useNucleo();
  const { usuario: eu } = usePerfil();
  return useCallback(
    (alvo: Usuario, perm?: Permissao): boolean => {
      if (
        alvo.id === eu.id ||
        alvo.perfil === "master" ||
        alvo.ativo === false
      ) {
        return false;
      }
      if (acesso.dados.responsaveis.some((r) => r.profileId === alvo.id)) {
        return false;
      }
      const item = perm && nucleo?.catalogo.find((i) => i.chave === perm);
      if (item) {
        if (item.soMaster) return acesso.ehMaster;
        if (!moduloLigado(nucleo!, alvo.secretariaId, item.moduloId, alvo.superintendenciaId)) {
          return false;
        }
      }
      const sec = alvo.secretariaId;
      const sup = perm === COMUNICADOS ? null : alvo.superintendenciaId;
      if (acesso.gereUnidade(sec, sup)) return true;
      if (perm === CONCEDER) return false;
      if (!acesso.pode(CONCEDER, sec, sup)) return false;
      if (!perm) return true;
      return perm === COMUNICADOS
        ? acesso.comunicados
        : acesso.pode(perm, sec, alvo.superintendenciaId);
    },
    [acesso, nucleo, eu.id],
  );
}

/** Permissões avulsas (sem frota_geral) que a pessoa tem hoje. */
export function permissoesDe(
  pessoaId: string,
  linhas: { profileId: string; permissao: string }[],
): Set<string> {
  return new Set(
    linhas
      .filter((p) => p.profileId === pessoaId && p.permissao !== FROTA_GERAL)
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

/** "a, b e c" */
function juntar(lista: string[]): string {
  if (lista.length <= 1) return lista.join("");
  return `${lista.slice(0, -1).join(", ")} e ${lista[lista.length - 1]}`;
}

const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/**
 * Quadro de permissões de uma pessoa (CGA, parte 1c): pacotes no topo,
 * resumo em português, áreas do sistema que abrem e fecham e o histórico.
 * Só aparecem as áreas dos módulos ligados para a secretaria da pessoa.
 * Usado no diálogo da aba Permissões e na ficha da pessoa. Quem usa deve
 * remontar por pessoa (key), para o histórico recomeçar.
 */
export function PermissoesPainel({ pessoa }: { pessoa: Usuario }) {
  const acesso = useAcesso();
  const nucleo = useNucleo();
  const { buscarPorId: buscarUsuario } = useUsuarios();
  const { buscarPorId: buscarOrgao } = useOrgaos();
  const { buscarPorId: buscarSub } = useSuperintendencias();
  const { avisar } = useConfirmacao();
  const podeConceder = usePodeConceder();
  const [salvando, setSalvando] = useState<string | null>(null);
  const [historico, setHistorico] = useState<PermissaoHistorico[] | null>(null);

  const linhas = acesso.dados.permissoes.filter(
    (p) => p.profileId === pessoa.id && p.permissao !== FROTA_GERAL,
  );
  const ativas = new Set(linhas.map((p) => p.permissao));
  const pacoteDe = new Map(linhas.map((p) => [p.permissao, p.pacoteId]));

  const carregarHistorico = useCallback(async () => {
    try {
      setHistorico(await listarHistoricoPermissoes(pessoa.id));
    } catch (e) {
      console.error(e);
      setHistorico([]);
    }
  }, [pessoa]);

  // O pai remonta o painel por pessoa (key), então o histórico começa vazio.
  useEffect(() => {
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

  async function executar(id: string, acao: () => Promise<unknown>) {
    setSalvando(id);
    try {
      await acao();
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

  if (!nucleo) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Carregando permissões…
      </p>
    );
  }

  const itens = itensVisiveis(nucleo, pessoa.secretariaId, pessoa.superintendenciaId);
  const grupos = gruposPorArea(itens);
  const pacotes = pacotesVisiveis(nucleo, itens);
  const nomePacote = new Map(nucleo.pacotes.map((p) => [p.id, p.nome]));
  const primeiroNome = pessoa.nome.split(" ")[0];
  const unidade =
    (pessoa.superintendenciaId && buscarSub(pessoa.superintendenciaId)?.nome) ||
    buscarOrgao(pessoa.secretariaId)?.nome ||
    "a unidade dela";
  const ligadas = itens.filter((i) => ativas.has(i.chave));
  const rotuloDe = (chave: string) =>
    nucleo.catalogo.find((i) => i.chave === chavePermissao(chave))?.rotulo ??
    rotuloPermissao(chave);
  const nomeDe = (id: string | null) =>
    id
      ? (buscarUsuario(id)?.nome ?? "alguém de fora da sua equipe")
      : "o sistema";

  return (
    <div className="space-y-5">
      {/* Pacotes */}
      <section className="space-y-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <Package className="size-4 text-primary" /> Pacotes
        </h3>
        <p className="text-xs text-muted-foreground">
          Um clique liga um conjunto pronto. Tirar o pacote tira só o que veio
          dele.
        </p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {pacotes.map((p) => {
            const aplicado = linhas.some((l) => l.pacoteId === p.id);
            const completo = p.chaves.every((c) => ativas.has(c));
            const algumConcedivel = p.chaves.some((c) =>
              podeConceder(pessoa, c as Permissao),
            );
            const pode = aplicado ? podeConceder(pessoa) : algumConcedivel && !completo;
            return (
              <li
                key={p.id}
                className={`flex flex-col gap-2 rounded-lg border p-3 ${
                  aplicado ? "border-primary/40 bg-accent" : "bg-card"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {p.nome}
                    {aplicado && (
                      <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                        {completo ? "aplicado" : "em parte"}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">{p.descricao}</p>
                </div>
                <Button
                  size="sm"
                  variant={aplicado ? "outline" : "default"}
                  className="self-start"
                  disabled={salvando !== null || !pode}
                  onClick={() =>
                    executar(`pacote-${p.id}`, () =>
                      aplicado
                        ? retirarPacote(pessoa.id, p.id)
                        : aplicarPacote(pessoa.id, p.id),
                    )
                  }
                >
                  {salvando === `pacote-${p.id}` && (
                    <Loader2 className="size-4 animate-spin" />
                  )}
                  {aplicado ? `Tirar ${p.nome}` : `Tornar ${p.nome}`}
                </Button>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Resumo */}
      <section
        aria-live="polite"
        className="flex gap-2.5 rounded-lg border border-primary/30 bg-accent p-3 text-sm"
      >
        <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
        {ligadas.length === 0 ? (
          <p>
            {primeiroNome} usa o sistema como servidor, sem permissões extras.
          </p>
        ) : (
          <div className="space-y-1">
            <p>
              <span className="font-semibold">{primeiroNome} pode:</span>{" "}
              {juntar(ligadas.map((i) => minuscula(i.rotulo)))}.
            </p>
            <p className="text-xs text-muted-foreground">
              Vale para {unidade} e tudo o que está abaixo
              {ativas.has(COMUNICADOS) ? " (comunicados: a secretaria inteira)" : ""}.
            </p>
          </div>
        )}
      </section>

      {/* Áreas */}
      {grupos.map((g) => {
        const n = g.itens.filter((i) => ativas.has(i.chave)).length;
        return (
          <details
            key={g.id}
            open={n > 0 || g.id === grupos[0].id}
            className="group rounded-lg border bg-card"
          >
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-2.5 hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
              <span className="flex-1 text-sm font-semibold">{g.rotulo}</span>
              <span className="text-xs tabular-nums text-muted-foreground">
                {n} de {g.itens.length}
              </span>
              <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <ul className="divide-y border-t">
              {g.itens.map((i) => {
                const chave = i.chave as Permissao;
                const ligada = ativas.has(chave);
                const pode = podeConceder(pessoa, chave);
                const origem = pacoteDe.get(chave);
                return (
                  <li key={i.chave} className="flex items-center gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor={`perm-${i.chave}`}
                        className="cursor-pointer text-sm font-medium"
                      >
                        {i.rotulo}
                      </label>
                      <p className="text-xs text-muted-foreground">
                        {pode || ligada
                          ? i.descricao
                          : chave === CONCEDER
                            ? "Só o responsável pela unidade dá esta permissão."
                            : chave === COMUNICADOS
                              ? "Só quem cuida da secretaria inteira concede."
                              : "Você não tem esta permissão para repassar."}
                        {origem && ligada && (
                          <span className="text-primary">
                            {" "}
                            · pelo pacote {nomePacote.get(origem) ?? origem}
                          </span>
                        )}
                      </p>
                    </div>
                    {salvando === i.chave && (
                      <Loader2 className="size-4 animate-spin text-muted-foreground" />
                    )}
                    <Switch
                      id={`perm-${i.chave}`}
                      checked={ligada}
                      disabled={salvando !== null || !pode}
                      onCheckedChange={(v) =>
                        executar(i.chave, () => definirPermissao(pessoa.id, chave, v))
                      }
                      aria-label={`${g.rotulo}: ${i.rotulo}`}
                    />
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}

      <section className="space-y-2">
        <h3 className="flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1.5 text-xs font-bold uppercase tracking-wide text-foreground">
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
                        ? "font-medium text-st-livre"
                        : "font-medium text-destructive"
                    }
                  >
                    {h.acao === "concedida" ? "Concedida" : "Retirada"}
                  </span>{" "}
                  {rotuloDe(h.permissao)}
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
  );
}
