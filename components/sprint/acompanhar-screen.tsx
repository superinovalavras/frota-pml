"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  CLASSE_COR,
  curta,
  difDias,
  hoje,
  intervaloTexto,
  nomeDia,
  papelDe,
  parada,
  porPrazo,
  segundaDe,
  somaDias,
  type Tarefa,
} from "@/lib/sprint/dominio";
import { AvatarPessoa, EtiquetaPrioridade, PontoCor } from "./comum";

const pl = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
import { useSprint } from "./casca";

/** Tela do gestor: o que importa primeiro, em ordem. */
export function AcompanharScreen() {
  const router = useRouter();
  const { sprint, tarefas, semana, participantes, papel, pessoa, abrir } = useSprint();
  if (!papel.acompanha) return <SoGestor />;

  const h = hoje();
  const cols = sprint.colunas;
  const papelT = (t: Tarefa) => papelDe(cols, t.coluna);
  const abertas = tarefas.filter((t) => !t.no_historico && papelT(t) === "normal");
  const entregueEm = (t: Tarefa, a: string, b: string) => !!t.concluido_em && t.concluido_em >= a && t.concluido_em <= b;

  // 1. Compromisso da semana
  const w = semana;
  const entreguesSemana = w ? tarefas.filter((t) => entregueEm(t, w.inicio, w.fim)) : [];
  const noPrazo = w ? abertas.filter((t) => t.fim && t.fim <= w.fim && t.fim >= h) : [];
  const atrasadasSemana = w ? abertas.filter((t) => t.fim && t.fim <= w.fim && t.fim < h) : [];
  const compromisso = entreguesSemana.length + noPrazo.length + atrasadasSemana.length;
  const pct = compromisso ? Math.round((entreguesSemana.length / compromisso) * 100) : 0;
  const faltam = w ? difDias(h, w.fim) : 0;

  // 2. Atenção
  const atrasadas = abertas.filter((t) => t.fim && t.fim < h).sort(porPrazo);
  const paradas = abertas.filter((t) => parada(t, cols, h) && !(t.fim && t.fim < h));
  const semResp = tarefas.filter((t) => !t.no_historico && papelT(t) !== "entregue" && !t.responsaveis.length);

  // 3. Por pessoa
  const porPessoa = participantes.map((p) => ({
    p,
    abertas: abertas.filter((t) => t.responsaveis.includes(p.id)).length,
    atrasadas: atrasadas.filter((t) => t.responsaveis.includes(p.id)).length,
    entregues: entreguesSemana.filter((t) => t.responsaveis.includes(p.id)).length,
  }));

  // 4. Por tipo (90 dias)
  const ini90 = somaDias(h, -90);
  const porTipo = [...sprint.tipos, { id: "", nome: "Sem tipo", cor: "cinza" as const, secao: "" }].map((tp) => {
    const doTipo = tarefas.filter((t) => (t.tipo ?? "") === tp.id);
    const entregas = doTipo.filter((t) => entregueEm(t, ini90, h));
    return {
      tp,
      abertas: doTipo.filter((t) => !t.no_historico && papelT(t) === "normal").length,
      entregues: entregas.length,
      atrasadas: doTipo.filter((t) => atrasadas.includes(t)).length,
      ultima: doTipo.map((t) => t.concluido_em ?? "").sort().at(-1) ?? "",
    };
  }).filter((x) => x.tp.id || x.abertas || x.entregues);
  const maxTipo = Math.max(1, ...porTipo.map((x) => x.abertas + x.entregues));

  // 5. Entregas por semana (12) e agenda (14 dias)
  const seg0 = segundaDe(h);
  const semanas = Array.from({ length: 12 }, (_, i) => {
    const a = somaDias(seg0, -7 * (11 - i));
    return { a, n: tarefas.filter((t) => entregueEm(t, a, somaDias(a, 6))).length, atual: i === 11 };
  });
  const maxSem = Math.max(1, ...semanas.map((s) => s.n));
  const fimAgenda = somaDias(h, 13);
  const agenda = abertas.filter((t) => t.fim && t.fim >= h && t.fim <= fimAgenda).sort(porPrazo);
  const diasAgenda = [...new Set(agenda.map((t) => t.fim!))];

  const verPessoa = (id: string) => {
    try {
      localStorage.setItem(`sprint-filtro-pessoa:${sprint.id}`, id);
    } catch {
      /* sem localStorage */
    }
    router.push(`/sprint/${sprint.id}`);
  };

  const mini = (lista: Tarefa[], vazio: string, nota?: (t: Tarefa) => string) =>
    lista.length ? (
      <ul className="divide-y">
        {lista.slice(0, 10).map((t) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => abrir({ id: t.id })}
              className="flex w-full items-center gap-3 py-2.5 text-left hover:text-primary focus-visible:text-primary focus-visible:outline-none"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{t.titulo}</span>
                <span className="block truncate text-sm text-muted-foreground">
                  {t.responsaveis.map((id) => pessoa(id)?.nome).filter(Boolean).join(", ") || "sem responsável"}
                  {nota ? ` · ${nota(t)}` : ""}
                </span>
              </span>
              <EtiquetaPrioridade p={t.prioridade} />
              <span className="w-12 text-right text-sm font-semibold tabular-nums">{curta(t.fim) || "—"}</span>
            </button>
          </li>
        ))}
        {lista.length > 10 && <li className="pt-2 text-sm text-muted-foreground">e mais {lista.length - 10}</li>}
      </ul>
    ) : (
      <p className="py-2 text-[0.9375rem] text-muted-foreground">{vazio}</p>
    );

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-5 md:px-6">
      {/* 1. Semana */}
      <Card className="space-y-4 p-5 md:p-6">
        {w ? (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h2 className="text-xl font-bold">Semana de {intervaloTexto(w.inicio, w.fim)}</h2>
              <p className="text-[0.9375rem] text-muted-foreground">
                {faltam > 0 ? `Faltam ${faltam} dia${faltam === 1 ? "" : "s"}` : faltam === 0 ? "Último dia" : "Já terminou"}
              </p>
            </div>
            <p className="text-[0.9375rem]">
              <span className="text-3xl font-extrabold tabular-nums">{pct}%</span>
              <span className="ml-2 text-muted-foreground">
                do combinado entregue ({entreguesSemana.length} de {compromisso})
              </span>
            </p>
            <div className="flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${pl(entreguesSemana.length, "entregue", "entregues")}, ${noPrazo.length} no prazo, ${pl(atrasadasSemana.length, "atrasada", "atrasadas")}`}>
              {compromisso > 0 && (
                <>
                  <div className="bg-primary" style={{ width: `${(entreguesSemana.length / compromisso) * 100}%` }} />
                  <div className="bg-primary/30" style={{ width: `${(noPrazo.length / compromisso) * 100}%` }} />
                  <div className="bg-destructive" style={{ width: `${(atrasadasSemana.length / compromisso) * 100}%` }} />
                </>
              )}
            </div>
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
              <li className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-primary" />{pl(entreguesSemana.length, "entregue", "entregues")}</li>
              <li className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-primary/30" />{noPrazo.length} no prazo</li>
              <li className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-destructive" />{pl(atrasadasSemana.length, "atrasada", "atrasadas")}</li>
            </ul>
          </>
        ) : (
          <p className="text-[0.9375rem] text-muted-foreground">Nenhum período aberto. Abra o primeiro no botão “Abrir período”.</p>
        )}
      </Card>

      {/* 2. Atenção */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">Precisa de atenção</h2>
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="p-5">
            <h3 className="font-semibold text-destructive">Atrasadas ({atrasadas.length})</h3>
            {mini(atrasadas, "Nenhuma atrasada.")}
          </Card>
          <Card className="p-5">
            <h3 className="font-semibold">Paradas há 7 dias ou mais ({paradas.length})</h3>
            {mini(paradas, "Nada parado.", (t) => cols.find((c) => c.id === t.coluna)?.nome ?? "")}
          </Card>
          <Card className="p-5">
            <h3 className="font-semibold">Sem responsável ({semResp.length})</h3>
            {mini(semResp, "Toda tarefa tem alguém.")}
          </Card>
        </div>
      </section>

      {/* 3. Por pessoa */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">Por pessoa</h2>
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[32rem] text-[0.9375rem]">
            <thead className="border-b bg-muted/40 text-sm text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-2.5 text-left font-semibold">Pessoa</th>
                <th scope="col" className="px-4 py-2.5 text-right font-semibold">Abertas</th>
                <th scope="col" className="px-4 py-2.5 text-right font-semibold">Atrasadas</th>
                <th scope="col" className="px-4 py-2.5 text-right font-semibold">Entregues no período</th>
                <th className="w-10"><span className="sr-only">Ver quadro</span></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {porPessoa.map(({ p, abertas: a, atrasadas: at, entregues: e }) => (
                <tr key={p.id} className="cursor-pointer hover:bg-muted/40" onClick={() => verPessoa(p.id)}>
                  <td className="px-4 py-2.5">
                    <button type="button" onClick={(ev) => { ev.stopPropagation(); verPessoa(p.id); }} className="flex items-center gap-3 text-left focus-visible:underline focus-visible:outline-none">
                      <AvatarPessoa pessoa={p} />
                      <span>
                        <span className="block font-medium">{p.nome}</span>
                        <span className="block text-sm text-muted-foreground">{[p.unidade, p.gestor ? "gestor" : ""].filter(Boolean).join(" · ")}</span>
                      </span>
                    </button>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{a}</td>
                  <td className={cn("px-4 py-2.5 text-right tabular-nums", at > 0 && "font-semibold text-destructive")}>{at}</td>
                  <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{e}</td>
                  <td className="pr-3 text-muted-foreground"><ChevronRight aria-hidden className="size-4" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      {/* 4. Por tipo */}
      {sprint.tipos.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-bold">Por tipo de atividade</h2>
            <p className="text-sm text-muted-foreground">Abertas agora e entregues nos últimos 90 dias.</p>
          </div>
          <Card className="space-y-3 p-5">
            {porTipo.map((x) => (
              <div key={x.tp.id || "sem"} className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[14rem_1fr_auto]">
                <span className="flex items-center gap-2 truncate font-medium" title={x.tp.secao || undefined}>
                  <PontoCor cor={x.tp.cor} />
                  {x.tp.nome}
                </span>
                <span className="flex h-3 overflow-hidden rounded-full bg-muted">
                  <span className={cn(CLASSE_COR[x.tp.cor].barra, "opacity-40")} style={{ width: `${(x.abertas / maxTipo) * 100}%` }} />
                  <span className={CLASSE_COR[x.tp.cor].barra} style={{ width: `${(x.entregues / maxTipo) * 100}%` }} />
                </span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {pl(x.abertas, "aberta", "abertas")} · <span className="font-semibold text-foreground">{pl(x.entregues, "entregue", "entregues")}</span>
                  {x.atrasadas > 0 && <span className="text-destructive"> · {pl(x.atrasadas, "atrasada", "atrasadas")}</span>}
                  {x.ultima && ` · última em ${curta(x.ultima)}`}
                </span>
              </div>
            ))}
          </Card>
        </section>
      )}

      {/* 5. Entregas e agenda */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <h2 className="text-lg font-bold">Entregas por semana</h2>
          <div className="flex h-40 items-end gap-1.5" role="img" aria-label={`Entregas nas últimas 12 semanas: ${semanas.map((s) => s.n).join(", ")}`}>
            {semanas.map((s) => (
              <div key={s.a} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="text-xs font-semibold tabular-nums">{s.n || ""}</span>
                <div className={cn("w-full rounded-t-md", s.atual ? "bg-primary" : "bg-primary/35")} style={{ height: `${(s.n / maxSem) * 100}%`, minHeight: s.n ? 4 : 0 }} />
              </div>
            ))}
          </div>
          <div className="flex gap-1.5 text-[0.6875rem] text-muted-foreground tabular-nums">
            {semanas.map((s) => (
              <span key={s.a} className={cn("flex-1 text-center", s.atual && "font-semibold text-foreground")}>{curta(s.a)}</span>
            ))}
          </div>
        </Card>
        <Card className="space-y-3 p-5">
          <h2 className="text-lg font-bold">Próximos 14 dias</h2>
          {diasAgenda.length ? (
            <ol className="space-y-3">
              {diasAgenda.map((d) => (
                <li key={d}>
                  <p className="text-sm font-semibold text-muted-foreground">
                    {d === h ? "Hoje" : `${nomeDia(d)}, ${curta(d)}`}
                  </p>
                  <ul>
                    {agenda.filter((t) => t.fim === d).map((t) => (
                      <li key={t.id}>
                        <button type="button" onClick={() => abrir({ id: t.id })} className="w-full truncate py-1 text-left hover:text-primary focus-visible:text-primary focus-visible:outline-none">
                          {t.titulo}
                        </button>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-[0.9375rem] text-muted-foreground">Nenhum prazo nos próximos 14 dias.</p>
          )}
        </Card>
      </div>

      <div>
        <Button size="lg" asChild>
          <Link href={`/sprint/${sprint.id}/relatorio`}>
            <FileSpreadsheet aria-hidden />
            Fazer o relatório
          </Link>
        </Button>
      </div>
    </div>
  );
}

export function SoGestor() {
  return (
    <div className="p-4 md:p-6">
      <Card className="p-5 text-[0.9375rem]">Esta tela é do gestor da sprint.</Card>
    </div>
  );
}
