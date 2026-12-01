"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";
import { listarFrotaGeral, listarResponsaveis } from "@/lib/data/frota";
import { usePerfil } from "@/lib/perfil-context";
import { useSuperintendencias } from "@/lib/store/superintendencias-context";
import type { UnidadeResponsavel, Usuario, Veiculo } from "@/lib/mock/types";
import {
  type DadosAcesso,
  ehMaster,
  ehResponsavel,
  filtrarVeiculosVisiveis,
  gereUnidade,
  gereVeiculo,
  temFrotaGeral,
} from "@/lib/visibilidade";

interface AcessoValue {
  dados: DadosAcesso;
  /** Atalhos para o usuário logado. */
  ehMaster: boolean;
  frotaGeral: boolean;
  ehResponsavel: boolean;
  gereUnidade: (secretariaId: string, sup: string | null) => boolean;
  gereVeiculo: (v: Veiculo) => boolean;
  /** Veículos que `usuario` (padrão: o logado) pode ver e reservar. */
  visiveis: (lista: Veiculo[], usuario?: Usuario) => Veiculo[];
  /** true depois da primeira leitura de responsáveis e permissões. */
  pronto: boolean;
  /** Relê responsáveis e permissões (depois de mudar na administração). */
  recarregar: () => void;
}

const AcessoContext = createContext<AcessoValue | null>(null);

export function AcessoProvider({ children }: { children: ReactNode }) {
  const { usuario, logado } = usePerfil();
  const { superintendencias } = useSuperintendencias();
  const [responsaveis, setResponsaveis] = useState<UnidadeResponsavel[]>([]);
  const [frotaGeral, setFrotaGeral] = useState<string[]>([]);
  const [pronto, setPronto] = useState(false);

  const recarregar = useCallback(() => {
    Promise.all([
      listarResponsaveis()
        .then(setResponsaveis)
        .catch((e) => console.warn("Falha ao carregar responsáveis", e)),
      listarFrotaGeral()
        .then(setFrotaGeral)
        .catch((e) => console.warn("Falha ao carregar permissões", e)),
    ]).finally(() => setPronto(true));
  }, []);

  useEffect(() => {
    if (logado) recarregar();
  }, [logado, recarregar]);

  const value = useMemo<AcessoValue>(() => {
    const dados: DadosAcesso = {
      responsaveis,
      frotaGeral: new Set(frotaGeral),
      superintendencias,
    };
    return {
      dados,
      ehMaster: ehMaster(usuario),
      frotaGeral: temFrotaGeral(usuario, dados),
      ehResponsavel: ehResponsavel(usuario, dados),
      gereUnidade: (sec, sup) => gereUnidade(usuario, sec, sup, dados),
      gereVeiculo: (v) => gereVeiculo(usuario, v, dados),
      visiveis: (lista, u) => filtrarVeiculosVisiveis(lista, u ?? usuario, dados),
      pronto,
      recarregar,
    };
  }, [responsaveis, frotaGeral, superintendencias, usuario, pronto, recarregar]);

  return (
    <AcessoContext.Provider value={value}>{children}</AcessoContext.Provider>
  );
}

export function useAcesso() {
  const ctx = useContext(AcessoContext);
  if (!ctx) {
    throw new Error("useAcesso precisa estar dentro de <AcessoProvider>");
  }
  return ctx;
}
