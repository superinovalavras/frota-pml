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
import { listarPermissoes, listarResponsaveis } from "@/lib/data/frota";
import { usePerfil } from "@/lib/perfil-context";
import { useSuperintendencias } from "@/lib/store/superintendencias-context";
import type { UnidadeResponsavel, Usuario, Veiculo } from "@/lib/mock/types";
import { FROTA_GERAL, type Permissao, type PermissaoUsuario } from "@/lib/permissoes";
import {
  type DadosAcesso,
  ehMaster,
  ehResponsavel,
  filtrarVeiculosVisiveis,
  gereUnidade,
  gereVeiculo,
  pode,
  podeComunicados,
  podeNoVeiculo,
  temAlgumaPermissao,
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
  /** Responsável pela unidade ou com a permissão avulsa para ela. */
  pode: (perm: Permissao, secretariaId: string, sup: string | null) => boolean;
  /** Frota geral, responsável ou permissão avulsa no veículo. */
  podeNoVeiculo: (perm: Permissao, v: Veiculo) => boolean;
  /** Pode `perm` em ALGUMA unidade (Master, responsável ou permissão). */
  temAlguma: (perm: Permissao) => boolean;
  /** Recebeu `perm` como permissão avulsa (não conta ser responsável). */
  temAvulsa: (perm: Permissao) => boolean;
  /** Pode enviar comunicados (para a própria secretaria e outras). */
  comunicados: boolean;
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
  const [permissoes, setPermissoes] = useState<PermissaoUsuario[]>([]);
  const [pronto, setPronto] = useState(false);

  const recarregar = useCallback(() => {
    Promise.all([
      listarResponsaveis()
        .then(setResponsaveis)
        .catch((e) => console.warn("Falha ao carregar responsáveis", e)),
      listarPermissoes()
        .then(setPermissoes)
        .catch((e) => console.warn("Falha ao carregar permissões", e)),
    ]).finally(() => setPronto(true));
  }, []);

  useEffect(() => {
    if (logado) recarregar();
  }, [logado, recarregar]);

  const value = useMemo<AcessoValue>(() => {
    const dados: DadosAcesso = {
      responsaveis,
      frotaGeral: new Set(
        permissoes.filter((p) => p.permissao === FROTA_GERAL).map((p) => p.profileId),
      ),
      permissoes,
      superintendencias,
    };
    const responsavel = ehResponsavel(usuario, dados);
    return {
      dados,
      ehMaster: ehMaster(usuario),
      frotaGeral: temFrotaGeral(usuario, dados),
      ehResponsavel: responsavel,
      gereUnidade: (sec, sup) => gereUnidade(usuario, sec, sup, dados),
      gereVeiculo: (v) => gereVeiculo(usuario, v, dados),
      pode: (perm, sec, sup) => pode(usuario, perm, sec, sup, dados),
      podeNoVeiculo: (perm, v) => podeNoVeiculo(usuario, perm, v, dados),
      temAlguma: (perm) =>
        responsavel || temAlgumaPermissao(usuario, perm, dados),
      temAvulsa: (perm) => temAlgumaPermissao(usuario, perm, dados),
      comunicados: podeComunicados(usuario, dados),
      visiveis: (lista, u) => filtrarVeiculosVisiveis(lista, u ?? usuario, dados),
      pronto,
      recarregar,
    };
  }, [responsaveis, permissoes, superintendencias, usuario, pronto, recarregar]);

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
