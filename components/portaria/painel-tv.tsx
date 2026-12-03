"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  Minimize2,
  Moon,
  Navigation,
  ParkingSquare,
  Sun,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { CLASSE_TOM, type TomStatus } from "@/lib/status-visual";
import { aplicarTema, lerTema, useTema } from "@/lib/tema";
import { Placa } from "@/components/placa";
import type { Agendamento, Usuario, Veiculo } from "@/lib/mock/types";

/** Um bloco do painel: a palavra do estado já pronta ("NA RUA", "SAI 14:00"). */
export type ItemPainel = {
  a: Agendamento;
  palavra: string;
  tom: TomStatus;
  /** À direita da palavra: "volta 16:30". */
  hora?: string;
  /** Linha de atenção: "atrasado 25 min", "corrida não aberta". */
  nota?: string;
};

/** Troca de página quando os blocos não cabem na tela. */
const TROCA_PAGINA_MS = 15_000;
/** Esconde cursor e botões depois de o mouse parar. */
const ESCONDER_MS = 3_000;
/** Altura fixa de cada bloco (px) — usada para saber quantos cabem. */
const ALTURA_BLOCO = 220;
const ESPACO = 20;

/**
 * Portaria em TV/monitor fixo, lida de 3 a 5 m. Só leitura: sem menu, sem
 * abas, sem hover. Abre no tema claro (a menos que a pessoa tenha escolhido
 * o escuro); mexer o mouse mostra os botões de tema e de sair.
 */
export function PainelTV({
  itens,
  encerradas,
  numeros,
  atualizadoEm,
  veiculoPorId,
  condutorDe,
  siglaSec,
  onSair,
}: {
  itens: ItemPainel[];
  encerradas: ItemPainel[];
  numeros: { naRua: number; saemHoje: number; atrasados: number; noPatio: number };
  atualizadoEm: Date;
  veiculoPorId: Map<string, Veiculo>;
  condutorDe: (a: Agendamento) => Usuario | undefined;
  siglaSec: (u: Usuario | undefined) => string;
  onSair: () => void;
}) {
  const [tema, setTema] = useTema();
  const escuro = tema === "escuro";

  // Sem escolha salva ("igual ao aparelho"), o painel abre claro. Ao sair,
  // volta a valer a preferência da pessoa.
  useEffect(() => {
    if (tema === "sistema") document.documentElement.classList.remove("dark");
  }, [tema]);
  useEffect(() => () => aplicarTema(lerTema()), []);

  // Relógio próprio (a cada 10 s, para o minuto não atrasar).
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setAgora(new Date()), 10_000);
    return () => clearInterval(id);
  }, []);

  // Cursor e botões só aparecem enquanto o mouse se mexe.
  const [mexendo, setMexendo] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function aoMexer() {
    setMexendo(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMexendo(false), ESCONDER_MS);
  }
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  // Esc sai do painel.
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSair();
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onSair]);

  // Quantos blocos cabem: mede a área da grade.
  const grade = useRef<HTMLDivElement>(null);
  const [porPagina, setPorPagina] = useState(9);
  useEffect(() => {
    const el = grade.current;
    if (!el) return;
    const medir = () => {
      const colunas = el.clientWidth >= 2400 ? 4 : 3;
      const linhas = Math.max(
        1,
        Math.floor((el.clientHeight + ESPACO) / (ALTURA_BLOCO + ESPACO)),
      );
      setPorPagina(colunas * linhas);
    };
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [passo, setPasso] = useState(0);
  const totalPaginas = Math.max(1, Math.ceil(itens.length / porPagina));
  useEffect(() => {
    if (totalPaginas <= 1) return;
    const id = setInterval(() => setPasso((p) => p + 1), TROCA_PAGINA_MS);
    return () => clearInterval(id);
  }, [totalPaginas]);
  const pagina = passo % totalPaginas;
  const visiveis = itens.slice(pagina * porPagina, (pagina + 1) * porPagina);

  const minutos = Math.max(
    0,
    Math.floor((agora.getTime() - atualizadoEm.getTime()) / 60_000),
  );

  return (
    <div
      onMouseMove={aoMexer}
      className={cn(
        "fixed inset-0 z-40 flex flex-col gap-6 overflow-hidden bg-background p-8 text-foreground",
        !mexendo && "cursor-none",
      )}
    >
      <div className="pml-faixa absolute inset-x-0 top-0 h-2" aria-hidden />

      {/* Topo: números grandes + relógio */}
      <header className="flex items-stretch gap-5">
        <NumeroTV valor={numeros.atrasados} rotulo="Atrasados" tom="indisponivel" icone={AlertTriangle} apagado={numeros.atrasados === 0} />
        <NumeroTV valor={numeros.naRua} rotulo="Na rua" tom="emuso" icone={Navigation} />
        <NumeroTV valor={numeros.saemHoje} rotulo="Saem hoje" tom="aguardando" icone={CalendarClock} />
        <NumeroTV valor={numeros.noPatio} rotulo="No pátio" tom="livre" icone={ParkingSquare} />
        <div className="ml-auto flex shrink-0 flex-col items-end justify-center text-right">
          <div className="text-[5.5rem] leading-none font-extrabold tabular-nums tracking-tight">
            {agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
          </div>
          <div className="mt-2 text-2xl font-semibold text-muted-foreground">
            {agora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}
          </div>
          <div className="mt-1 text-xl text-muted-foreground">
            {minutos === 0 ? "atualizado agora" : `atualizado há ${minutos} min`}
          </div>
        </div>
      </header>

      {/* Blocos: Atrasados → Na rua → Próximas */}
      <div ref={grade} className="min-h-0 flex-1">
        {itens.length === 0 ? (
          <div className="flex h-full items-center justify-center rounded-3xl border-2 border-dashed text-center text-4xl font-semibold text-muted-foreground">
            Nenhum veículo na rua e nenhuma saída prevista para hoje.
          </div>
        ) : (
          <ul className="grid grid-cols-3 gap-5 min-[2400px]:grid-cols-4">
            {visiveis.map((it) => (
              <BlocoTV
                key={it.a.id}
                item={it}
                veiculo={veiculoPorId.get(it.a.veiculoId)}
                condutor={condutorDe(it.a)}
                siglaSec={siglaSec}
              />
            ))}
          </ul>
        )}
      </div>

      {/* Rodapé: encerradas recolhidas + página + botões (só com o mouse) */}
      <footer className="flex min-h-14 items-center gap-4 border-t pt-4">
        <span className="shrink-0 text-2xl font-bold">
          Encerradas hoje: {encerradas.length}
        </span>
        <div className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden">
          {encerradas.slice(0, 10).map((e) => {
            const v = veiculoPorId.get(e.a.veiculoId);
            return (
              <span key={e.a.id} className="flex shrink-0 items-center gap-2">
                {v && <Placa placa={v.placa} tamanho="md" />}
                <span className={cn("text-lg font-bold uppercase", CLASSE_TOM[e.tom].texto)}>
                  {e.palavra}
                </span>
              </span>
            );
          })}
        </div>
        {totalPaginas > 1 && (
          <span className="shrink-0 text-xl font-semibold text-muted-foreground tabular-nums">
            Página {pagina + 1} de {totalPaginas}
          </span>
        )}
        <div
          className={cn(
            "flex shrink-0 items-center gap-2 transition-opacity",
            mexendo ? "opacity-100" : "pointer-events-none opacity-0",
          )}
        >
          <button
            type="button"
            onClick={() => setTema(escuro ? "claro" : "escuro")}
            className="inline-flex h-11 items-center gap-2 rounded-full border bg-card px-4 text-base font-semibold"
          >
            {escuro ? <Sun className="size-5" /> : <Moon className="size-5" />}
            {escuro ? "Tema claro" : "Tema escuro"}
          </button>
          <button
            type="button"
            onClick={onSair}
            className="inline-flex h-11 items-center gap-2 rounded-full border bg-card px-4 text-base font-semibold"
          >
            <Minimize2 className="size-5" />
            Sair do painel
          </button>
        </div>
      </footer>
    </div>
  );
}

function NumeroTV({
  valor,
  rotulo,
  tom,
  icone: Icone,
  apagado,
}: {
  valor: number;
  rotulo: string;
  tom: TomStatus;
  icone: LucideIcon;
  apagado?: boolean;
}) {
  const c = CLASSE_TOM[tom];
  return (
    <div
      className={cn(
        "flex min-w-52 flex-col justify-center rounded-3xl border border-l-[10px] bg-card px-6 py-4 shadow-sm",
        apagado ? "border-border" : c.borda,
      )}
    >
      <div
        className={cn(
          "flex items-center gap-2 text-2xl font-bold",
          apagado ? "text-muted-foreground" : c.texto,
        )}
      >
        <Icone className="size-7" aria-hidden />
        {rotulo}
      </div>
      <div className="mt-1 text-[5rem] leading-none font-extrabold tabular-nums">
        {valor}
      </div>
    </div>
  );
}

function BlocoTV({
  item,
  veiculo,
  condutor,
  siglaSec,
}: {
  item: ItemPainel;
  veiculo: Veiculo | undefined;
  condutor: Usuario | undefined;
  siglaSec: (u: Usuario | undefined) => string;
}) {
  const c = CLASSE_TOM[item.tom];
  const modelo = veiculo
    ? [veiculo.marca, veiculo.modelo].filter(Boolean).join(" ") || veiculo.modelo
    : "Veículo";
  const linha = [condutor?.nome, siglaSec(condutor), item.a.destino]
    .filter(Boolean)
    .join(" · ");
  return (
    <li
      className={cn(
        "flex flex-col justify-between gap-2 overflow-hidden rounded-3xl border border-l-[14px] bg-card px-6 py-4 shadow-sm",
        c.borda,
      )}
      style={{ height: ALTURA_BLOCO }}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className={cn("truncate text-[2.25rem] leading-tight font-black uppercase", c.texto)}>
          {item.palavra}
        </span>
        {item.hora && (
          <span className="shrink-0 text-[1.75rem] leading-none font-bold tabular-nums">
            {item.hora}
          </span>
        )}
      </div>
      <div className="flex min-w-0 items-center gap-4">
        {veiculo && <Placa placa={veiculo.placa} tamanho="xl" />}
        <span className="line-clamp-2 min-w-0 text-2xl leading-tight font-bold">
          {modelo}
        </span>
      </div>
      <div className="flex min-w-0 items-center justify-between gap-3 text-xl">
        <span className="truncate text-muted-foreground">{linha || "—"}</span>
        {item.nota && (
          <span className={cn("shrink-0 font-bold", CLASSE_TOM.indisponivel.texto)}>
            {item.nota}
          </span>
        )}
      </div>
    </li>
  );
}
