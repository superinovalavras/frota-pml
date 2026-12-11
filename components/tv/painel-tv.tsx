"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Maximize, Settings } from "lucide-react";
import type { DadosSprint } from "@/lib/data/sprint";
import type { Agendamento, Veiculo } from "@/lib/mock/types";
import { useUsuarios } from "@/lib/store/usuarios-context";
import type { ConfigTv } from "@/lib/tv/config";
import {
  evolucaoDaSprint,
  frotaHoje,
  semanaDaSprint,
  ultimasEntregas,
  type SemanaTv,
} from "@/lib/tv/calculos";
import { TelaEntregues, TelaEvolucao, TelaFrota, TelaSemana } from "./telas-tv";
import s from "./tv.module.css";

export type DadosTv = {
  sprints: DadosSprint[];
  veiculos: Veiculo[];
  agendamentos: Agendamento[];
};

type Slide = { chave: string; nome: string; conteudo: React.ReactNode };

const fmtData = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" });
const hhmm = (d: Date) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Até 3 sprints por tela na "semana"; mais que isso, alterna. */
function emGrupos<T>(lista: T[], n: number): T[][] {
  const r: T[][] = [];
  for (let i = 0; i < lista.length; i += n) r.push(lista.slice(i, i + n));
  return r;
}

/**
 * O painel em rodízio (docs/modulos/tv.md §4–5): palco de 1920×1080
 * escalado para a tela, topo com relógio, rodapé com a tela atual, a
 * próxima e a barra de tempo. ← → troca, espaço pausa.
 */
export function PainelTv({
  config,
  dados,
  atualizadoEm,
  semConexaoDesde,
  onConfigurar,
}: {
  config: ConfigTv;
  dados: DadosTv | null;
  atualizadoEm: Date | null;
  semConexaoDesde: Date | null;
  onConfigurar: () => void;
}) {
  const { buscarPorId: usuario } = useUsuarios();
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setAgora(new Date()), 5_000);
    return () => clearInterval(id);
  }, []);
  // Os cálculos só mudam de minuto em minuto.
  const minuto = Math.floor(agora.getTime() / 60_000);

  // ---- Telas do rodízio (tela sem nada para mostrar é pulada) ----
  const slides = useMemo<Slide[]>(() => {
    if (!dados) return [];
    const ref = new Date(minuto * 60_000);
    const r: Slide[] = [];
    const comNomes = config.nomes === "primeiro";
    if (config.sprints && dados.sprints.length) {
      const semanas = dados.sprints
        .map((d) => semanaDaSprint(d))
        .filter((x): x is SemanaTv => !!x && (x.compromisso > 0 || x.vencem.length > 0));
      emGrupos(semanas, 3).forEach((g, i) =>
        r.push({ chave: `semana-${i}`, nome: "Sprints – período", conteudo: <TelaSemana sprints={g} /> }),
      );
      for (const d of dados.sprints) {
        const ev = evolucaoDaSprint(d);
        if (ev) r.push({ chave: `evolucao-${ev.id}`, nome: "Sprints – evolução", conteudo: <TelaEvolucao dados={ev} /> });
      }
      const entregas = ultimasEntregas(dados.sprints, comNomes);
      if (entregas.length)
        r.push({
          chave: "entregues",
          nome: "Sprints – entregas",
          conteudo: <TelaEntregues itens={entregas} sprints={dados.sprints.length} />,
        });
    }
    if (config.frota && config.frotaSecretariaId) {
      const f = frotaHoje(
        dados.veiculos,
        dados.agendamentos,
        config.frotaSecretariaId,
        config.frotaSuperintendenciaId,
        ref,
      );
      if (f)
        r.push({
          chave: "frota",
          nome: "Frota – hoje",
          conteudo: (
            <TelaFrota
              dados={f}
              comNomes={comNomes}
              agora={ref.getTime()}
              condutor={(a) => usuario(a.motoristaId ?? a.solicitanteId)}
            />
          ),
        });
    }
    return r;
  }, [dados, config, minuto, usuario]);

  // ---- Rodízio ----
  const [indice, setIndice] = useState(0);
  const pausado = useRef(false);
  const inicio = useRef(0);
  const pausaEm = useRef(0);
  const barra = useRef<HTMLDivElement>(null);
  const total = slides.length;
  const atual = total ? indice % total : 0;

  const ir = useCallback(
    (passo: number) => {
      if (!total) return;
      setIndice((i) => (((i % total) + passo) % total + total) % total);
      inicio.current = performance.now();
      if (pausado.current) pausaEm.current = inicio.current;
    },
    [total],
  );

  useEffect(() => {
    inicio.current = performance.now();
    let quadro = 0;
    const passo = (t: number) => {
      if (!pausado.current && total > 1) {
        const f = (t - inicio.current) / (config.segundos * 1000);
        if (f >= 1) ir(1);
        if (barra.current) barra.current.style.width = `${Math.min(f, 1) * 100}%`;
      } else if (total <= 1 && barra.current) {
        barra.current.style.width = "0";
      }
      quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [config.segundos, ir, total]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") ir(1);
      else if (e.key === "ArrowLeft") ir(-1);
      else if (e.key === " ") {
        e.preventDefault();
        pausado.current = !pausado.current;
        if (pausado.current) pausaEm.current = performance.now();
        else inicio.current += performance.now() - pausaEm.current;
      }
    };
    addEventListener("keydown", tecla);
    return () => removeEventListener("keydown", tecla);
  }, [ir]);

  // ---- Palco escalado para a tela ----
  const palco = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const escalar = () => {
      const k = Math.min(innerWidth / 1920, innerHeight / 1080);
      if (palco.current) palco.current.style.transform = `translate(-50%, -50%) scale(${k})`;
    };
    escalar();
    addEventListener("resize", escalar);
    return () => removeEventListener("resize", escalar);
  }, []);

  // ---- Botões aparecem quando alguém mexe o mouse ou toca a tela ----
  const [controles, setControles] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const mostrar = () => {
      setControles(true);
      clearTimeout(t);
      t = setTimeout(() => setControles(false), 4_000);
    };
    addEventListener("pointermove", mostrar);
    addEventListener("pointerdown", mostrar);
    return () => {
      clearTimeout(t);
      removeEventListener("pointermove", mostrar);
      removeEventListener("pointerdown", mostrar);
    };
  }, []);

  const telaCheia = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  };

  const data = fmtData.format(agora);
  const slide = slides[atual];
  const proximo = total > 1 ? slides[(atual + 1) % total] : null;
  const minAtras = atualizadoEm ? Math.floor((agora.getTime() - atualizadoEm.getTime()) / 60_000) : null;

  return (
    <div className={`${s.fundo} ${controles ? "" : s.semCursor}`}>
      <div ref={palco} className={s.palco}>
        <header className={s.topo}>
          <img src="/marca/cga-logo-horizontal-branco.svg" alt="CGA – Central de Gestão Ágil" />
          <div className={s.titulo}>{config.titulo}</div>
          <div className={s.direita}>
            <span className={s.data}>{data.charAt(0).toUpperCase() + data.slice(1)}</span>
            <span className={s.hora}>{hhmm(agora)}</span>
          </div>
        </header>

        <main className={s.telas}>
          {!dados ? (
            <div className={s.nada}>
              <strong>Carregando…</strong>
            </div>
          ) : slide ? (
            <section key={`${slide.chave}-${atual}`} className={s.tela}>
              {slide.conteudo}
            </section>
          ) : (
            <div className={s.nada}>
              <strong>Nada para mostrar agora</strong>
              <span>Assim que houver tarefas no período ou carros reservados, eles aparecem aqui.</span>
            </div>
          )}
        </main>

        <footer className={s.rodape}>
          <div ref={barra} className={s.progresso} />
          <span className={s.agora}>{slide?.nome ?? ""}</span>
          <span className={s.seguir}>
            {proximo && (
              <>
                a seguir: <b>{proximo.nome}</b>
              </>
            )}
          </span>
          <span className={s.pontos}>
            {total > 1 && slides.map((x, k) => <i key={x.chave} className={k === atual ? s.on : ""} />)}
          </span>
          <span className={s.status}>
            {semConexaoDesde ? (
              <span className={s.statusAlerta}>sem conexão desde {hhmm(semConexaoDesde)}</span>
            ) : minAtras === null ? (
              ""
            ) : minAtras < 1 ? (
              "atualizado agora"
            ) : (
              `atualizado há ${minAtras} min`
            )}
          </span>
        </footer>
      </div>

      <div className={`${s.controles} ${controles ? "" : s.controlesOcultos}`}>
        <button type="button" onClick={telaCheia}>
          <Maximize size={20} aria-hidden /> Tela cheia
        </button>
        <button type="button" onClick={onConfigurar}>
          <Settings size={20} aria-hidden /> Configurar
        </button>
      </div>
    </div>
  );
}
