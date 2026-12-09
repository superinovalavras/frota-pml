"use client";

import { useEffect, useState } from "react";
import {
  AREAS,
  carregarNucleo,
  type AreaPermissao,
  type ItemCatalogo,
  type Nucleo,
  type Pacote,
} from "@/lib/data/nucleo";

/**
 * Catálogo do núcleo, lido uma vez por sessão do navegador (muda só por
 * migration ou quando o Master liga um módulo).
 */
let cache: Promise<Nucleo> | null = null;

let versao = 0;
const ouvintes = new Set<() => void>();

/** Lê o catálogo de novo (depois de ligar/desligar um módulo). */
export function recarregarNucleo() {
  cache = null;
  versao += 1;
  ouvintes.forEach((f) => f());
}

export function useNucleo(): Nucleo | null {
  const [n, setN] = useState<Nucleo | null>(null);
  const [v, setV] = useState(versao);
  useEffect(() => {
    const f = () => setV(versao);
    ouvintes.add(f);
    return () => {
      ouvintes.delete(f);
    };
  }, []);
  useEffect(() => {
    let vivo = true;
    cache ??= carregarNucleo();
    cache
      .then((v) => {
        if (vivo) setN(v);
      })
      .catch((e) => {
        console.error("Falha ao carregar o catálogo de permissões", e);
        cache = null;
      });
    return () => {
      vivo = false;
    };
  }, [v]);
  return n;
}

/**
 * Itens que ainda não aparecem na tela: "frota.geral" é ligado pelo Master
 * em Configurações; "frota.motorista" só passa a valer na Fase 6.
 */
const OCULTAS = new Set(["frota.geral", "frota.motorista"]);

export function moduloLigado(n: Nucleo, secretariaId: string, modulo: string): boolean {
  if (modulo === "nucleo") return true;
  const m = n.modulos.find((x) => x.id === modulo);
  return !!m?.disponivel && !!n.ligados.get(secretariaId)?.has(modulo);
}

/**
 * Itens que aparecem no quadro. Com secretaria: só os dos módulos ligados
 * nela; sem: os de qualquer módulo disponível.
 */
export function itensVisiveis(n: Nucleo, secretariaId: string | null): ItemCatalogo[] {
  return n.catalogo.filter((i) => {
    if (i.soMaster || OCULTAS.has(i.chave)) return false;
    if (secretariaId) return moduloLigado(n, secretariaId, i.moduloId);
    return (
      i.moduloId === "nucleo" ||
      !!n.modulos.find((m) => m.id === i.moduloId)?.disponivel
    );
  });
}

export type GrupoArea = {
  id: AreaPermissao;
  rotulo: string;
  itens: ItemCatalogo[];
};

export function gruposPorArea(itens: ItemCatalogo[]): GrupoArea[] {
  return AREAS.map((a) => ({
    ...a,
    itens: itens.filter((i) => i.area === a.id),
  })).filter((g) => g.itens.length > 0);
}

/** Pacotes com pelo menos um item visível; cada um só com os itens visíveis. */
export function pacotesVisiveis(n: Nucleo, itens: ItemCatalogo[]): Pacote[] {
  const vis = new Set(itens.map((i) => i.chave));
  return n.pacotes
    .map((p) => ({ ...p, chaves: p.chaves.filter((c) => vis.has(c)) }))
    .filter((p) => p.chaves.length > 0);
}
