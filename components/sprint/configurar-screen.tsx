"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, Check, Loader2, Plus, Trash2, UserMinus, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useConfirmacao } from "@/components/confirmacao-provider";
import { useAcesso } from "@/lib/store/acesso-context";
import { cn } from "@/lib/utils";
import {
  adicionarParticipantes,
  excluirSprint,
  mudarParticipante,
  salvarSprint,
  tirarParticipante,
  type PessoaBusca,
} from "@/lib/data/sprint";
import {
  CORES,
  NOME_COR,
  novoIdDe,
  type Coluna,
  type CorSprint,
  type Frente,
  type PapelColuna,
  type TipoAtividade,
} from "@/lib/sprint/dominio";
import { AvatarPessoa, PontoCor, classeCampoSprint } from "./comum";
import { useSprint } from "./casca";
import { EscolherPessoas } from "./criar-sprint-screen";
import { SoGestor } from "./acompanhar-screen";

/** Configurar a sprint (gestor): nome, participantes, colunas, tipos, frentes, arquivar, excluir. */
export function ConfigurarScreen() {
  const { papel } = useSprint();
  if (!papel.gestor) return <SoGestor />;
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-5 md:px-6">
      <Nome />
      <Participantes />
      <Colunas />
      <Tipos />
      <Frentes />
      <Arquivar />
      <Excluir />
    </div>
  );
}

function Secao({ titulo, descricao, children }: { titulo: string; descricao?: string; children: React.ReactNode }) {
  return (
    <Card className="space-y-4 p-5 md:p-6">
      <div>
        <h2 className="text-lg font-bold">{titulo}</h2>
        {descricao && <p className="text-[0.9375rem] text-muted-foreground">{descricao}</p>}
      </div>
      {children}
    </Card>
  );
}

function useSalvar() {
  const { recarregar, avisar } = useSprint();
  const [salvando, setSalvando] = useState(false);
  const rodar = async (f: () => Promise<void>, ok: string) => {
    setSalvando(true);
    try {
      await f();
      await recarregar();
      avisar(ok);
      return true;
    } catch (e) {
      avisar((e as Error).message, true);
      return false;
    } finally {
      setSalvando(false);
    }
  };
  return { salvando, rodar };
}

function Nome() {
  const { sprint } = useSprint();
  const [nome, setNome] = useState(sprint.nome);
  const { salvando, rodar } = useSalvar();
  const mudou = nome.trim() !== sprint.nome && nome.trim().length > 0;
  return (
    <Secao titulo="Nome">
      <div className="flex flex-wrap gap-2">
        <label htmlFor="cfg-nome" className="sr-only">Nome da sprint</label>
        <input id="cfg-nome" value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} className={cn(classeCampoSprint, "flex-1")} />
        <Button disabled={!mudou || salvando} onClick={() => rodar(() => salvarSprint(sprint.id, { nome: nome.trim() }), "Nome salvo")}>
          <Check aria-hidden />
          Salvar
        </Button>
      </div>
    </Secao>
  );
}

function Participantes() {
  const { sprint, eu, participantes, tarefas } = useSprint();
  const { confirmar } = useConfirmacao();
  const router = useRouter();
  const { salvando, rodar } = useSalvar();
  const [novas, setNovas] = useState<PessoaBusca[]>([]);
  const [pondo, setPondo] = useState(false);
  const gestores = participantes.filter((p) => p.gestor).length;

  async function tirar(id: string, nome: string) {
    const n = tarefas.filter((t) => !t.no_historico && t.responsaveis.includes(id)).length;
    const ok = await confirmar({
      titulo: id === eu ? "Sair da sprint?" : `Tirar ${nome} da sprint?`,
      mensagem:
        (n ? `As ${n} tarefas com ${id === eu ? "você" : "essa pessoa"} ficam, com o nome no histórico. ` : "") +
        (id === eu ? "Você deixa de ver esta sprint." : "Dá para adicionar de novo depois."),
      destrutivo: true,
      rotuloOk: id === eu ? "Sair" : "Tirar",
    });
    if (!ok) return;
    const feito = await rodar(() => tirarParticipante(sprint.id, id), id === eu ? "Você saiu da sprint" : `${nome} saiu da sprint`);
    if (feito && id === eu) router.replace("/sprint");
  }

  return (
    <Secao
      titulo="Participantes"
      descricao="Quem participa vê a sprint e cria, edita e move tarefas. O gestor também configura e acompanha. “Pode abrir o período” deixa a pessoa abrir a próxima semana."
    >
      <ul className="divide-y rounded-xl border">
        {participantes.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
            <AvatarPessoa pessoa={p} />
            <div className="min-w-40 flex-1">
              <p className="font-medium">
                {p.nome}
                {p.id === eu && <span className="text-muted-foreground"> (você)</span>}
              </p>
              <p className="text-sm text-muted-foreground">{[p.cargo, p.unidade].filter(Boolean).join(" · ")}</p>
            </div>
            <label className="flex min-h-10 items-center gap-2 text-sm font-medium">
              <Switch
                checked={p.gestor}
                disabled={salvando || (p.gestor && gestores <= 1)}
                onCheckedChange={(v) => rodar(() => mudarParticipante(sprint.id, p.id, { gestor: v }), v ? `${p.nome} agora é gestor` : `${p.nome} deixou de ser gestor`)}
              />
              Gestor
            </label>
            <label className="flex min-h-10 items-center gap-2 text-sm font-medium">
              <Switch
                checked={p.gestor || p.abre_semana}
                disabled={salvando || p.gestor}
                onCheckedChange={(v) => rodar(() => mudarParticipante(sprint.id, p.id, { abre_semana: v }), "Salvo")}
              />
              Pode abrir o período
            </label>
            <Button
              variant="ghost"
              size="sm"
              disabled={salvando || (p.gestor && gestores <= 1)}
              title={p.gestor && gestores <= 1 ? "A sprint precisa de pelo menos um gestor" : undefined}
              onClick={() => tirar(p.id, p.nome)}
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <UserMinus aria-hidden />
              {p.id === eu ? "Sair" : "Tirar"}
            </Button>
          </li>
        ))}
      </ul>

      {pondo ? (
        <div className="space-y-4 rounded-xl border border-dashed p-4">
          <EscolherPessoas eu={eu} escolhidas={novas} setEscolhidas={setNovas} jaEstao={participantes.map((p) => p.id)} rotuloBusca="Adicionar pessoas" />
          <div className="flex gap-2">
            <Button
              disabled={!novas.length || salvando}
              onClick={async () => {
                if (await rodar(() => adicionarParticipantes(sprint.id, novas.map((p) => p.id)), `${novas.length} ${novas.length === 1 ? "pessoa entrou" : "pessoas entraram"}`)) {
                  setNovas([]);
                  setPondo(false);
                }
              }}
            >
              {salvando ? <Loader2 aria-hidden className="animate-spin" /> : <Check aria-hidden />}
              Adicionar na sprint
            </Button>
            <Button variant="outline" onClick={() => { setNovas([]); setPondo(false); }}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="outline" onClick={() => setPondo(true)}>
          <UserPlus aria-hidden />
          Adicionar pessoas
        </Button>
      )}
    </Secao>
  );
}

function SeletorCor({ valor, onChange, rotulo }: { valor: CorSprint; onChange: (c: CorSprint) => void; rotulo: string }) {
  return (
    <div className="relative">
      <PontoCor cor={valor} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
      <select aria-label={rotulo} value={valor} onChange={(e) => onChange(e.target.value as CorSprint)} className={cn(classeCampoSprint, "w-32 pl-8 text-[0.9375rem]")}>
        {CORES.map((c) => (
          <option key={c} value={c}>{NOME_COR[c]}</option>
        ))}
      </select>
    </div>
  );
}

function BotoesOrdem({ i, n, mover, nome }: { i: number; n: number; mover: (de: number, para: number) => void; nome: string }) {
  return (
    <span className="flex">
      <Button variant="ghost" size="icon-sm" disabled={i === 0} onClick={() => mover(i, i - 1)} aria-label={`Subir ${nome}`}>
        <ArrowUp aria-hidden />
      </Button>
      <Button variant="ghost" size="icon-sm" disabled={i === n - 1} onClick={() => mover(i, i + 1)} aria-label={`Descer ${nome}`}>
        <ArrowDown aria-hidden />
      </Button>
    </span>
  );
}

const PAPEIS: { v: PapelColuna; r: string }[] = [
  { v: "normal", r: "Trabalho" },
  { v: "ideias", r: "Ideias / depois" },
  { v: "entregue", r: "Entregue" },
];

function Colunas() {
  const { sprint, tarefas } = useSprint();
  const [cols, setCols] = useState<Coluna[]>(sprint.colunas);
  const { salvando, rodar } = useSalvar();
  const mudou = JSON.stringify(cols) !== JSON.stringify(sprint.colunas);
  const entregues = cols.filter((c) => c.papel === "entregue").length;
  const ideias = cols.filter((c) => c.papel === "ideias").length;
  const vazias = cols.some((c) => !c.nome.trim());
  const erro = entregues !== 1 ? "Marque exatamente uma coluna como “Entregue”." : ideias > 1 ? "Só uma coluna pode ser de ideias." : vazias ? "Toda coluna precisa de nome." : "";
  const mudar = (i: number, patch: Partial<Coluna>) => setCols((c) => c.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const mover = (de: number, para: number) =>
    setCols((c) => {
      const n = [...c];
      const [x] = n.splice(de, 1);
      n.splice(para, 0, x);
      return n;
    });
  const emUso = (id: string) => tarefas.filter((t) => !t.no_historico && t.coluna === id).length;

  return (
    <Secao titulo="Colunas" descricao="Nome, cor e ordem. Uma coluna é a de “Entregue” (conta como feita); uma pode ser de ideias e coisas para depois.">
      <ul className="space-y-2">
        {cols.map((c, i) => {
          const n = emUso(c.id);
          return (
            <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-xl border p-2">
              <BotoesOrdem i={i} n={cols.length} mover={mover} nome={c.nome} />
              <input aria-label="Nome da coluna" value={c.nome} maxLength={40} onChange={(e) => mudar(i, { nome: e.target.value })} className={cn(classeCampoSprint, "min-w-36 flex-1")} />
              <SeletorCor valor={c.cor} onChange={(cor) => mudar(i, { cor })} rotulo={`Cor de ${c.nome}`} />
              <select aria-label={`Papel de ${c.nome}`} value={c.papel} onChange={(e) => mudar(i, { papel: e.target.value as PapelColuna })} className={cn(classeCampoSprint, "w-40 text-[0.9375rem]")}>
                {PAPEIS.map((p) => (
                  <option key={p.v} value={p.v}>{p.r}</option>
                ))}
              </select>
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={cols.length <= 1 || n > 0}
                title={n > 0 ? `Mova as ${n} tarefas antes de apagar` : "Apagar coluna"}
                aria-label={`Apagar ${c.nome}`}
                onClick={() => setCols((x) => x.filter((_, j) => j !== i))}
              >
                <Trash2 aria-hidden />
              </Button>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          disabled={cols.length >= 12}
          onClick={() => setCols((x) => [...x, { id: novoIdDe("Nova coluna", x.map((y) => y.id)), nome: "Nova coluna", cor: "cinza", papel: "normal" }])}
        >
          <Plus aria-hidden />
          Adicionar coluna
        </Button>
        <span className="flex-1" />
        {erro && <span className="text-sm text-destructive">{erro}</span>}
        {mudou && (
          <Button variant="ghost" onClick={() => setCols(sprint.colunas)} disabled={salvando}>
            Desfazer
          </Button>
        )}
        <Button disabled={!mudou || !!erro || salvando} onClick={() => rodar(() => salvarSprint(sprint.id, { colunas: cols.map((c) => ({ ...c, nome: c.nome.trim() })) }), "Colunas salvas")}>
          <Check aria-hidden />
          Salvar colunas
        </Button>
      </div>
    </Secao>
  );
}

function Tipos() {
  const { sprint } = useSprint();
  const [tipos, setTipos] = useState<TipoAtividade[]>(sprint.tipos);
  const { salvando, rodar } = useSalvar();
  const mudou = JSON.stringify(tipos) !== JSON.stringify(sprint.tipos);
  const vazio = tipos.some((t) => !t.nome.trim());
  const mudar = (i: number, patch: Partial<TipoAtividade>) => setTipos((c) => c.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const mover = (de: number, para: number) =>
    setTipos((c) => {
      const n = [...c];
      const [x] = n.splice(de, 1);
      n.splice(para, 0, x);
      return n;
    });
  return (
    <Secao
      titulo="Tipos de atividade"
      descricao="Opcional. Servem para filtrar e para o relatório: a seção do relatório é o eixo em que as entregas desse tipo entram na planilha."
    >
      {tipos.length > 0 && (
        <ul className="space-y-2">
          {tipos.map((t, i) => (
            <li key={t.id} className="grid gap-2 rounded-xl border p-2 sm:grid-cols-[auto_1fr_auto_auto] sm:items-center">
              <BotoesOrdem i={i} n={tipos.length} mover={mover} nome={t.nome} />
              <input aria-label="Nome do tipo" value={t.nome} maxLength={60} onChange={(e) => mudar(i, { nome: e.target.value })} className={classeCampoSprint} />
              <SeletorCor valor={t.cor} onChange={(cor) => mudar(i, { cor })} rotulo={`Cor de ${t.nome}`} />
              <Button variant="ghost" size="icon-sm" aria-label={`Apagar ${t.nome}`} onClick={() => setTipos((x) => x.filter((_, j) => j !== i))}>
                <Trash2 aria-hidden />
              </Button>
              <div className="sm:col-span-4 sm:pl-[4.5rem]">
                <label htmlFor={`secao-${t.id}`} className="sr-only">Seção do relatório</label>
                <input
                  id={`secao-${t.id}`}
                  value={t.secao ?? ""}
                  maxLength={200}
                  placeholder="Seção do relatório (opcional)"
                  onChange={(e) => mudar(i, { secao: e.target.value })}
                  className={cn(classeCampoSprint, "h-10 text-[0.9375rem]")}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          disabled={tipos.length >= 20}
          onClick={() => setTipos((x) => [...x, { id: novoIdDe("tipo", x.map((y) => y.id)), nome: "", cor: "azul", secao: "" }])}
        >
          <Plus aria-hidden />
          Adicionar tipo
        </Button>
        <span className="flex-1" />
        {vazio && <span className="text-sm text-destructive">Todo tipo precisa de nome.</span>}
        {mudou && (
          <Button variant="ghost" onClick={() => setTipos(sprint.tipos)} disabled={salvando}>
            Desfazer
          </Button>
        )}
        <Button
          disabled={!mudou || vazio || salvando}
          onClick={() =>
            rodar(
              () => salvarSprint(sprint.id, { tipos: tipos.map((t) => ({ ...t, nome: t.nome.trim(), secao: t.secao?.trim() || "" })) }),
              "Tipos salvos",
            )
          }
        >
          <Check aria-hidden />
          Salvar tipos
        </Button>
      </div>
    </Secao>
  );
}

function Frentes() {
  const { sprint } = useSprint();
  const [frentes, setFrentes] = useState<Frente[]>(sprint.frentes);
  const { salvando, rodar } = useSalvar();
  const mudou = JSON.stringify(frentes) !== JSON.stringify(sprint.frentes);
  const vazio = frentes.some((f) => !f.nome.trim());
  const mudar = (i: number, patch: Partial<Frente>) => setFrentes((c) => c.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const mover = (de: number, para: number) =>
    setFrentes((c) => {
      const n = [...c];
      const [x] = n.splice(de, 1);
      n.splice(para, 0, x);
      return n;
    });
  return (
    <Secao
      titulo="Frentes"
      descricao="Opcional. Para separar as tarefas por frente de trabalho. A primeira é a padrão: a tarefa nova já vem com ela e o cartão só mostra a etiqueta das outras."
    >
      {frentes.length > 0 && (
        <ul className="space-y-2">
          {frentes.map((f, i) => (
            <li key={f.id} className="grid gap-2 rounded-xl border p-2 sm:grid-cols-[auto_1fr_auto_auto] sm:items-center">
              <BotoesOrdem i={i} n={frentes.length} mover={mover} nome={f.nome} />
              <div className="flex items-center gap-2">
                <input aria-label="Nome da frente" value={f.nome} maxLength={60} onChange={(e) => mudar(i, { nome: e.target.value })} className={classeCampoSprint} />
                {i === 0 && <span className="shrink-0 text-sm text-muted-foreground">padrão</span>}
              </div>
              <SeletorCor valor={f.cor} onChange={(cor) => mudar(i, { cor })} rotulo={`Cor de ${f.nome}`} />
              <Button variant="ghost" size="icon-sm" aria-label={`Apagar ${f.nome}`} onClick={() => setFrentes((x) => x.filter((_, j) => j !== i))}>
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          disabled={frentes.length >= 20}
          onClick={() => setFrentes((x) => [...x, { id: novoIdDe("frente", x.map((y) => y.id)), nome: "", cor: "cinza" }])}
        >
          <Plus aria-hidden />
          Adicionar frente
        </Button>
        <span className="flex-1" />
        {vazio && <span className="text-sm text-destructive">Toda frente precisa de nome.</span>}
        {mudou && (
          <Button variant="ghost" onClick={() => setFrentes(sprint.frentes)} disabled={salvando}>
            Desfazer
          </Button>
        )}
        <Button
          disabled={!mudou || vazio || salvando}
          onClick={() => rodar(() => salvarSprint(sprint.id, { frentes: frentes.map((f) => ({ ...f, nome: f.nome.trim() })) }), "Frentes salvas")}
        >
          <Check aria-hidden />
          Salvar frentes
        </Button>
      </div>
    </Secao>
  );
}

function Arquivar() {
  const { sprint } = useSprint();
  const { confirmar } = useConfirmacao();
  const { salvando, rodar } = useSalvar();
  const arquivada = !!sprint.arquivada_em;
  return (
    <Secao
      titulo={arquivada ? "Sprint arquivada" : "Arquivar a sprint"}
      descricao={
        arquivada
          ? "Ela está fora da lista e ninguém mexe nas tarefas. Dá para trazer de volta."
          : "Quando o projeto acabar. A sprint sai da lista principal e ninguém mexe mais nas tarefas; continua no relatório."
      }
    >
      <div>
        {arquivada ? (
          <Button variant="outline" disabled={salvando} onClick={() => rodar(() => salvarSprint(sprint.id, { arquivada_em: null }), "A sprint voltou")}>
            <ArchiveRestore aria-hidden />
            Trazer de volta
          </Button>
        ) : (
          <Button
            variant="outline"
            disabled={salvando}
            onClick={async () => {
              const ok = await confirmar({
                titulo: "Arquivar a sprint?",
                mensagem: "Ela sai da lista principal e as tarefas ficam só para ver. Dá para trazer de volta depois.",
                resumo: [{ rotulo: "Sprint", valor: sprint.nome }],
                rotuloOk: "Arquivar",
              });
              if (ok) await rodar(() => salvarSprint(sprint.id, { arquivada_em: new Date().toISOString() }), "Sprint arquivada");
            }}
          >
            <Archive aria-hidden />
            Arquivar
          </Button>
        )}
      </div>
    </Secao>
  );
}

/** Excluir de vez: só o Master ou quem criou a sprint (migration 0045). */
function Excluir() {
  const { sprint, eu, avisar } = useSprint();
  const { ehMaster } = useAcesso();
  const { confirmar } = useConfirmacao();
  const router = useRouter();
  const [excluindo, setExcluindo] = useState(false);
  if (!ehMaster && sprint.criada_por !== eu) return null;
  return (
    <Secao
      titulo="Excluir a sprint"
      descricao="Apaga a sprint de vez, com todos os ciclos de trabalho e tarefas. Não dá para desfazer. Se o projeto só acabou, prefira arquivar."
    >
      <div>
        <Button
          variant="outline"
          className="border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive"
          disabled={excluindo}
          onClick={async () => {
            const ok = await confirmar({
              titulo: "Excluir a sprint de vez?",
              mensagem: "Somem junto todos os ciclos de trabalho e tarefas dela. Não dá para desfazer.",
              resumo: [{ rotulo: "Sprint", valor: sprint.nome }],
              rotuloOk: "Excluir",
              destrutivo: true,
            });
            if (!ok) return;
            setExcluindo(true);
            try {
              await excluirSprint(sprint.id);
              router.push("/sprint");
            } catch (e) {
              avisar((e as Error).message, true);
              setExcluindo(false);
            }
          }}
        >
          {excluindo ? <Loader2 aria-hidden className="animate-spin" /> : <Trash2 aria-hidden />}
          {excluindo ? "Excluindo…" : "Excluir sprint"}
        </Button>
      </div>
    </Secao>
  );
}
