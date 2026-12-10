"use client";

import { useState } from "react";
import { AlertTriangle, ArrowRight, Check, Clock, Loader2, Pencil, Trash2 } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useConfirmacao } from "@/components/confirmacao-provider";
import { cn } from "@/lib/utils";
import { criarTarefa, excluirTarefa, salvarTarefa, type CamposTarefa } from "@/lib/data/sprint";
import {
  NOME_PRIORIDADE,
  PRIORIDADES,
  colunaInicial,
  dataBR,
  hoje,
  nomeCurto,
  proximaSegunda,
  situacaoPrazo,
  type Tarefa,
} from "@/lib/sprint/dominio";
import { textoEmHtml } from "@/lib/sprint/texto";
import { AvatarPessoa, Chip, PontoCor, Rotulo, classeCampoSprint, classeTextoSprint } from "./comum";
import { useSprint } from "./casca";

/** Tarefa aberta (id) ou nova (com algum campo já escolhido, ex.: a coluna). */
export type AlvoPainel = { id: string } | { nova: Partial<CamposTarefa> };

export function PainelTarefa({ alvo, fechar }: { alvo: AlvoPainel | null; fechar: () => void }) {
  const { tarefas } = useSprint();
  const tarefa = alvo && "id" in alvo ? tarefas.find((t) => t.id === alvo.id) : undefined;
  const aberto = !!alvo && (!("id" in alvo) || !!tarefa);
  return (
    <Sheet open={aberto} onOpenChange={(v) => !v && fechar()}>
      <SheetContent className="w-full gap-0 overflow-y-auto p-0 data-[side=right]:sm:max-w-xl">
        {aberto && (
          <Formulario
            // Recomeça o formulário ao trocar de tarefa.
            key={tarefa ? tarefa.id : "nova"}
            tarefa={tarefa}
            inicial={alvo && "nova" in alvo ? alvo.nova : undefined}
            fechar={fechar}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function camposDe(t: Tarefa): CamposTarefa {
  return {
    titulo: t.titulo,
    coluna: t.coluna,
    prioridade: t.prioridade,
    tipo: t.tipo,
    frente: t.frente,
    responsaveis: t.responsaveis,
    inicio: t.inicio,
    fim: t.fim,
    obs: t.obs,
    conteudo: t.conteudo,
  };
}

function Formulario({
  tarefa,
  inicial,
  fechar,
}: {
  tarefa?: Tarefa;
  inicial?: Partial<CamposTarefa>;
  fechar: () => void;
}) {
  const { sprint, eu, papel, participantes, pessoa, trocarTarefa, tirarTarefa, avisar } = useSprint();
  const { confirmar } = useConfirmacao();
  const nova = !tarefa;
  const somenteVer = papel.soLeitura || !!sprint.arquivada_em;
  const h = hoje();
  const [f, setF] = useState<CamposTarefa>(() =>
    tarefa
      ? camposDe(tarefa)
      : {
          titulo: "",
          coluna: colunaInicial(sprint.colunas),
          prioridade: "media",
          tipo: null,
          frente: sprint.frentes[0]?.id ?? null,
          responsaveis: participantes.some((p) => p.id === eu) ? [eu] : [],
          inicio: h,
          fim: proximaSegunda(h),
          obs: null,
          conteudo: null,
          ...inicial,
        },
  );
  const [editandoTexto, setEditandoTexto] = useState(nova || !tarefa?.conteudo);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  const original = tarefa ? camposDe(tarefa) : null;
  const mudou = !original || JSON.stringify(original) !== JSON.stringify(f);
  const tituloOk = f.titulo.trim().length > 0;
  const datasOk = !f.inicio || !f.fim || f.fim >= f.inicio;
  const set = <K extends keyof CamposTarefa>(k: K, v: CamposTarefa[K]) => setF((x) => ({ ...x, [k]: v }));
  const podeExcluir = !!tarefa && !somenteVer && (papel.gestor || tarefa.criada_por === eu);
  const situacao = tarefa ? situacaoPrazo(tarefa, sprint.colunas, h) : "";

  // Responsáveis: os participantes e quem já está na tarefa (mesmo que tenha saído).
  const opcoesPessoas = [
    ...participantes,
    ...f.responsaveis.filter((id) => !participantes.some((p) => p.id === id)).map((id) => pessoa(id) ?? { id, nome: "Pessoa que saiu", foto_url: null }),
  ];

  const limpo = (c: CamposTarefa): CamposTarefa => ({
    ...c,
    titulo: c.titulo.trim(),
    obs: c.obs?.trim() || null,
    conteudo: c.conteudo?.trim() || null,
    inicio: c.inicio || null,
    fim: c.fim || null,
  });

  async function salvar() {
    if (!tituloOk) return setErro("Escreva o título da tarefa.");
    if (!datasOk) return setErro("O término precisa ser depois do início.");
    setErro("");
    setSalvando(true);
    try {
      if (tarefa) {
        trocarTarefa(await salvarTarefa(tarefa.id, limpo(f)));
        avisar("Tarefa salva");
      } else {
        trocarTarefa(await criarTarefa(sprint.id, limpo(f)));
        avisar("Tarefa criada");
      }
      fechar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  async function mover(coluna: string) {
    if (!tarefa) return set("coluna", coluna);
    const antes = tarefa;
    set("coluna", coluna);
    trocarTarefa({ ...tarefa, coluna });
    try {
      trocarTarefa(await salvarTarefa(tarefa.id, { coluna }));
      avisar(`Movida para ${sprint.colunas.find((c) => c.id === coluna)?.nome}`);
    } catch (e) {
      trocarTarefa(antes);
      set("coluna", antes.coluna);
      avisar(`Não deu para mover: ${(e as Error).message}`, true);
    }
  }

  async function excluir() {
    if (!tarefa) return;
    const ok = await confirmar({
      titulo: "Excluir a tarefa?",
      mensagem: "Ela some do quadro e do relatório. Não dá para desfazer.",
      resumo: [{ rotulo: "Tarefa", valor: tarefa.titulo }],
      destrutivo: true,
      rotuloOk: "Excluir",
    });
    if (!ok) return;
    try {
      await excluirTarefa(tarefa.id);
      tirarTarefa(tarefa.id);
      avisar("Tarefa excluída");
      fechar();
    } catch (e) {
      avisar((e as Error).message, true);
    }
  }

  const criador = tarefa?.criada_por ? pessoa(tarefa.criada_por)?.nome : null;
  const editor = tarefa?.atualizada_por ? pessoa(tarefa.atualizada_por)?.nome : null;

  return (
    <div className="flex min-h-full flex-col">
      <SheetHeader className="border-b px-5 pt-5 pb-4">
        <SheetTitle className="text-xl font-bold">{nova ? "Nova tarefa" : "Tarefa"}</SheetTitle>
        <SheetDescription>
          {nova
            ? "Só o título é obrigatório. O resto já vem preenchido; mude se quiser."
            : somenteVer
              ? "Você está só vendo."
              : "Mude o que precisar e clique em Salvar."}
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-6 px-5 py-5">
        {situacao === "atrasada" && (
          <p className="flex items-center gap-2 rounded-xl bg-destructive/10 px-3.5 py-2.5 text-[0.9375rem] font-semibold text-destructive">
            <AlertTriangle aria-hidden className="size-4" />
            Atrasada: o prazo era {dataBR(tarefa!.fim)}.
          </p>
        )}
        {situacao === "perto" && (
          <p className="flex items-center gap-2 rounded-xl bg-st-aguardando-bg px-3.5 py-2.5 text-[0.9375rem] font-semibold text-st-aguardando">
            <Clock aria-hidden className="size-4" />
            Perto do prazo: {dataBR(tarefa!.fim)}.
          </p>
        )}

        <div className="space-y-2">
          <Rotulo htmlFor="titulo-tarefa">O que precisa ser feito?</Rotulo>
          <textarea
            id="titulo-tarefa"
            autoFocus={nova}
            rows={2}
            maxLength={300}
            value={f.titulo}
            disabled={somenteVer}
            onChange={(e) => set("titulo", e.target.value.replace(/\n/g, " "))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (nova) void salvar();
              }
            }}
            placeholder="Ex.: Enviar o ofício para a Câmara"
            className={cn(classeTextoSprint, "resize-none text-lg font-semibold")}
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="mb-2 text-[0.9375rem] font-semibold">{nova ? "Em que coluna?" : "Mover para:"}</legend>
          <div className="flex flex-wrap gap-2">
            {sprint.colunas.map((c) => (
              <Chip key={c.id} ativo={f.coluna === c.id} onClick={() => mover(c.id)} disabled={somenteVer || (f.coluna === c.id && !nova)}>
                <PontoCor cor={c.cor} />
                {c.nome}
                {!nova && f.coluna !== c.id && <ArrowRight aria-hidden className="size-3.5 opacity-50" />}
              </Chip>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="mb-2 text-[0.9375rem] font-semibold">Quem vai fazer?</legend>
          <div className="flex flex-wrap gap-2">
            {opcoesPessoas.map((p) => {
              const ativo = f.responsaveis.includes(p.id);
              return (
                <Chip
                  key={p.id}
                  ativo={ativo}
                  disabled={somenteVer}
                  className="pl-1"
                  onClick={() =>
                    set("responsaveis", ativo ? f.responsaveis.filter((x) => x !== p.id) : [...f.responsaveis, p.id])
                  }
                >
                  <AvatarPessoa pessoa={p} tamanho="sm" />
                  {p.id === eu ? "Eu" : nomeCurto(p.nome)}
                  {ativo && <Check aria-hidden className="size-3.5" />}
                </Chip>
              );
            })}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Rotulo htmlFor="inicio-tarefa">Começa</Rotulo>
            <input
              id="inicio-tarefa"
              type="date"
              value={f.inicio ?? ""}
              disabled={somenteVer}
              onChange={(e) => set("inicio", e.target.value || null)}
              className={classeCampoSprint}
            />
          </div>
          <div className="space-y-2">
            <Rotulo htmlFor="fim-tarefa">Prazo</Rotulo>
            <input
              id="fim-tarefa"
              type="date"
              value={f.fim ?? ""}
              min={f.inicio ?? undefined}
              disabled={somenteVer}
              onChange={(e) => set("fim", e.target.value || null)}
              aria-invalid={!datasOk}
              className={classeCampoSprint}
            />
          </div>
        </div>

        <fieldset className="space-y-2">
          <legend className="mb-2 text-[0.9375rem] font-semibold">Prioridade</legend>
          <div className="flex flex-wrap gap-2">
            {PRIORIDADES.map((p) => (
              <Chip key={p} ativo={f.prioridade === p} disabled={somenteVer} onClick={() => set("prioridade", f.prioridade === p ? null : p)}>
                {NOME_PRIORIDADE[p]}
              </Chip>
            ))}
          </div>
        </fieldset>

        {sprint.tipos.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-[0.9375rem] font-semibold">Tipo de atividade</legend>
            <div className="flex flex-wrap gap-2">
              {sprint.tipos.map((t) => (
                <Chip key={t.id} ativo={f.tipo === t.id} disabled={somenteVer} title={t.secao} onClick={() => set("tipo", f.tipo === t.id ? null : t.id)}>
                  <PontoCor cor={t.cor} />
                  {t.nome}
                </Chip>
              ))}
            </div>
          </fieldset>
        )}

        {sprint.frentes.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-[0.9375rem] font-semibold">Frente</legend>
            <div className="flex flex-wrap gap-2">
              {sprint.frentes.map((x) => (
                <Chip key={x.id} ativo={f.frente === x.id} disabled={somenteVer} onClick={() => set("frente", f.frente === x.id ? null : x.id)}>
                  <PontoCor cor={x.cor} />
                  {x.nome}
                </Chip>
              ))}
            </div>
          </fieldset>
        )}

        <div className="space-y-2">
          <Rotulo htmlFor="obs-tarefa" dica="opcional">
            Observações
          </Rotulo>
          <textarea
            id="obs-tarefa"
            rows={2}
            maxLength={4000}
            value={f.obs ?? ""}
            disabled={somenteVer}
            onChange={(e) => set("obs", e.target.value)}
            className={classeTextoSprint}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Rotulo htmlFor="texto-tarefa" dica="opcional; links viram clicáveis">
              Detalhes
            </Rotulo>
            {!editandoTexto && !somenteVer && (
              <Button variant="ghost" size="sm" onClick={() => setEditandoTexto(true)}>
                <Pencil aria-hidden />
                Editar
              </Button>
            )}
          </div>
          {editandoTexto && !somenteVer ? (
            <textarea
              id="texto-tarefa"
              rows={6}
              maxLength={20000}
              value={f.conteudo ?? ""}
              onChange={(e) => set("conteudo", e.target.value)}
              placeholder="Passo a passo, contatos, links…"
              className={classeTextoSprint}
            />
          ) : f.conteudo ? (
            <div
              className="rounded-xl [&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2 [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_li]:mt-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_p+p]:mt-2 [&_ul]:list-disc [&_ul]:pl-5 bg-muted/50 px-3.5 py-3 text-[0.9375rem] leading-relaxed break-words"
              dangerouslySetInnerHTML={{ __html: textoEmHtml(f.conteudo) }}
            />
          ) : (
            <p className="text-sm text-muted-foreground">Sem detalhes.</p>
          )}
        </div>

        {tarefa && (
          <p className="text-sm text-muted-foreground">
            Criada {criador ? `por ${criador} ` : ""}em {dataBR(tarefa.criada_em.slice(0, 10))}
            {tarefa.concluido_em && ` · entregue em ${dataBR(tarefa.concluido_em)}`}
            {editor && tarefa.atualizada_em !== tarefa.criada_em && ` · última mudança por ${editor} em ${dataBR(tarefa.atualizada_em.slice(0, 10))}`}
            {tarefa.no_historico && " · no Histórico"}
          </p>
        )}
      </div>

      {!somenteVer && (
        <div className="sticky bottom-0 space-y-2 border-t bg-popover px-5 py-4">
          {erro && (
            <p className="text-[0.9375rem] text-destructive" role="alert">
              {erro}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {podeExcluir ? (
              <Button variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={excluir}>
                <Trash2 aria-hidden />
                Excluir
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="outline" onClick={fechar}>
                {nova || mudou ? "Cancelar" : "Fechar"}
              </Button>
              <Button size="lg" onClick={salvar} disabled={salvando || !tituloOk || (!nova && !mudou)}>
                {salvando ? <Loader2 aria-hidden className="animate-spin" /> : <Check aria-hidden />}
                {nova ? "Criar tarefa" : "Salvar"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
