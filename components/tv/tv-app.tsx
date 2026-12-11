"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { carregarSprint, minhasSprints, type CartaoSprint, type DadosSprint } from "@/lib/data/sprint";
import { listarAgendamentosDoDia, listarVeiculos } from "@/lib/data/frota";
import { hoje } from "@/lib/sprint/dominio";
import type { Veiculo } from "@/lib/mock/types";
import { configValida, lerConfigTv, salvarConfigTv, type ConfigTv } from "@/lib/tv/config";
import { MontarTv } from "./montar-tv";
import { PainelTv, type DadosTv } from "./painel-tv";

/** Relê os dados a cada minuto (isso também mantém a sessão ativa). */
const RELEITURA_MS = 60_000;

type Modo = "montar" | "painel";

/**
 * Página da TV (docs/modulos/tv.md): aberta com a conta da TV, só lê o que
 * essa conta já vê. Sem config válida neste aparelho, abre "Montar esta TV".
 */
export function TvApp() {
  // Só roda no navegador (tv-pagina.tsx carrega sem SSR): lê a config já no início.
  const [config, setConfig] = useState<ConfigTv | null>(() => lerConfigTv());
  const [modo, setModo] = useState<Modo>(() => (config && configValida(config) ? "painel" : "montar"));

  // A TV usa sempre o tema claro (guia da CGA), sem mudar a escolha salva.
  useEffect(() => {
    document.documentElement.classList.remove("dark");
    document.title = "TV — CGA";
  }, []);

  // ---- Opções para montar (sprints e carros que a conta vê) ----
  const [opcoes, setOpcoes] = useState<{ sprints: CartaoSprint[]; veiculos: Veiculo[] } | null>(null);
  const [erroOpcoes, setErroOpcoes] = useState<string | null>(null);
  useEffect(() => {
    if (modo !== "montar" || opcoes) return;
    Promise.all([minhasSprints(), listarVeiculos()])
      .then(([sp, ve]) => setOpcoes({ sprints: sp.filter((x) => !x.arquivada_em), veiculos: ve }))
      .catch((e: unknown) => setErroOpcoes(e instanceof Error ? e.message : String(e)));
  }, [modo, opcoes]);

  // ---- Dados do painel ----
  const [dados, setDados] = useState<DadosTv | null>(null);
  const [atualizadoEm, setAtualizadoEm] = useState<Date | null>(null);
  const [semConexaoDesde, setSemConexaoDesde] = useState<Date | null>(null);
  const falhouEm = useRef<Date | null>(null);

  const ler = useCallback(async (c: ConfigTv) => {
    try {
      const [sprints, veiculos, agendamentos] = await Promise.all([
        c.sprints ? Promise.all(c.sprintIds.map((id) => carregarSprint(id))) : Promise.resolve([]),
        c.frota ? listarVeiculos() : Promise.resolve([]),
        c.frota ? listarAgendamentosDoDia(hoje()) : Promise.resolve([]),
      ]);
      setDados({
        // Sprint excluída ou que a conta deixou de ver some sozinha.
        sprints: sprints.filter((d): d is DadosSprint => !!d && !d.sprint.arquivada_em),
        veiculos,
        agendamentos,
      });
      setAtualizadoEm(new Date());
      falhouEm.current = null;
      setSemConexaoDesde(null);
    } catch {
      // Mantém o último retrato na tela e avisa no rodapé.
      falhouEm.current ??= new Date();
      setSemConexaoDesde(falhouEm.current);
    }
  }, []);

  useEffect(() => {
    if (modo !== "painel" || !config) return;
    const primeira = setTimeout(() => void ler(config), 0);
    const id = setInterval(() => void ler(config), RELEITURA_MS);
    // Volta a ler assim que a rede voltar.
    const online = () => void ler(config);
    addEventListener("online", online);
    return () => {
      clearTimeout(primeira);
      clearInterval(id);
      removeEventListener("online", online);
    };
  }, [modo, config, ler]);

  // ---- Tela acesa e recarga diária às 4h ----
  useEffect(() => {
    if (modo !== "painel") return;
    type Trava = { release: () => Promise<void> };
    let trava: Trava | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<Trava> } };
    const pedir = () => {
      if (document.visibilityState !== "visible" || !nav.wakeLock) return;
      nav.wakeLock.request("screen").then((t) => (trava = t)).catch(() => {});
    };
    pedir();
    document.addEventListener("visibilitychange", pedir);

    const agora = new Date();
    const as4 = new Date(agora);
    as4.setHours(4, 0, 0, 0);
    if (as4 <= agora) as4.setDate(as4.getDate() + 1);
    const recarga = setTimeout(() => location.reload(), as4.getTime() - agora.getTime());

    return () => {
      document.removeEventListener("visibilitychange", pedir);
      clearTimeout(recarga);
      void trava?.release().catch(() => {});
    };
  }, [modo]);

  if (modo === "montar") {
    if (erroOpcoes)
      return (
        <div className="grid min-h-screen place-content-center p-6 text-center">
          <p className="text-lg">Não foi possível ler as sprints e os carros desta conta.</p>
          <p className="mt-2 text-muted-foreground">{erroOpcoes}</p>
        </div>
      );
    if (!opcoes)
      return (
        <div className="grid min-h-screen place-content-center text-muted-foreground">Carregando…</div>
      );
    return (
      <MontarTv
        sprints={opcoes.sprints}
        veiculos={opcoes.veiculos}
        inicial={config}
        onCancelar={config && configValida(config) ? () => setModo("painel") : undefined}
        onLigar={(c) => {
          salvarConfigTv(c);
          setConfig(c);
          setDados(null);
          setModo("painel");
          void document.documentElement.requestFullscreen?.().catch(() => {});
        }}
      />
    );
  }

  return (
    <PainelTv
      config={config!}
      dados={dados}
      atualizadoEm={atualizadoEm}
      semConexaoDesde={semConexaoDesde}
      onConfigurar={() => {
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
        setOpcoes(null);
        setModo("montar");
      }}
    />
  );
}
