"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { abrirSemana } from "@/lib/data/sprint";
import { difDias, hoje, intervaloTexto, nomeDia, papelDe, segundaDe, somaDias } from "@/lib/sprint/dominio";
import { EscolherDuracao } from "./comum";
import { useSprint } from "./casca";

/** Abrir a próxima semana; se houver entregues, pergunta se vão para o Histórico. */
export function AbrirSemanaDialog({ fechar }: { fechar: () => void }) {
  const { sprint, semana, tarefas, recarregar, avisar } = useSprint();
  const h = hoje();
  // Começa no dia seguinte ao fim do período atual (se ainda não passou);
  // senão nesta segunda. Repete a duração do período anterior.
  const padrao = semana && semana.fim >= segundaDe(h) ? somaDias(semana.fim, 1) : segundaDe(h);
  const duracao = semana ? Math.min(62, Math.max(0, difDias(semana.inicio, semana.fim))) : 6;
  const [inicio, setInicio] = useState(padrao);
  const [fim, setFim] = useState(somaDias(padrao, duracao));
  const entregues = tarefas.filter((t) => !t.no_historico && papelDe(sprint.colunas, t.coluna) === "entregue").length;
  const [arquivar, setArquivar] = useState(entregues > 0);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const dias = difDias(inicio, fim);
  const ok = !!inicio && !!fim && dias >= 0 && dias <= 62;

  async function abrir() {
    setSalvando(true);
    setErro("");
    try {
      await abrirSemana(sprint.id, inicio, fim, arquivar && entregues > 0);
      await recarregar();
      avisar("Período aberto");
      fechar();
    } catch (e) {
      setErro((e as Error).message);
      setSalvando(false);
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && fechar()}>
      <DialogContent className="gap-5 p-6 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">Abrir novo período</DialogTitle>
          <DialogDescription className="text-[0.9375rem]">
            O período de trabalho que começa agora. As tarefas continuam onde estão.
          </DialogDescription>
        </DialogHeader>
        <EscolherDuracao inicio={inicio} fim={fim} setInicio={setInicio} setFim={setFim} />
        {ok ? (
          <p className="rounded-xl bg-primary/5 p-3.5 text-[0.9375rem]">
            Período de <b>{intervaloTexto(inicio, fim)}</b> ({nomeDia(inicio)} a {nomeDia(fim)}, {dias + 1} dias).
          </p>
        ) : (
          <p className="text-[0.9375rem] text-destructive">
            {dias < 0 ? "O fim precisa ser depois do começo." : "O período pode ter no máximo 63 dias."}
          </p>
        )}
        {entregues > 0 && (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-[0.9375rem]">
            <input
              type="checkbox"
              checked={arquivar}
              onChange={(e) => setArquivar(e.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-primary"
            />
            <span>
              Mandar as <b>{entregues}</b> {entregues === 1 ? "tarefa entregue" : "tarefas entregues"} para o Histórico
              <span className="block text-sm text-muted-foreground">Elas saem do quadro e continuam na Lista e no relatório.</span>
            </span>
          </label>
        )}
        {erro && <p className="text-[0.9375rem] text-destructive">Não deu para abrir: {erro}</p>}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={fechar} disabled={salvando}>
            Cancelar
          </Button>
          <Button onClick={abrir} disabled={!ok || salvando}>
            {salvando && <Loader2 aria-hidden className="animate-spin" />}
            Abrir período
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
