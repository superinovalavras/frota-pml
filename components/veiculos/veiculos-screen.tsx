"use client";

import { useMemo, useState } from "react";
import { Plus, Car, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useVeiculos } from "@/lib/store/veiculos-context";
import { useAcesso } from "@/lib/store/acesso-context";
import { usePerfil } from "@/lib/perfil-context";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { useSuperintendencias } from "@/lib/store/superintendencias-context";
import { emOrdemDeArvore } from "@/lib/unidades";
import { PageHeader } from "@/components/page-header";
import { VeiculoCard } from "./veiculo-card";
import { VeiculoForm } from "./veiculo-form";
import type { Veiculo } from "@/lib/mock/types";

interface Grupo {
  chave: string;
  titulo: string;
  nivel?: number;
  veiculos: Veiculo[];
}

interface Secao {
  chave: string;
  titulo: string;
  descricao: string;
  grupos: Grupo[];
}

/**
 * Veículos em seções:
 *   1. da sua secretaria, por unidade (frota geral da secretaria primeiro,
 *      depois a árvore);
 *   2. compartilhados com a sua secretaria;
 *   3. outras secretarias (só frota geral e Master), um grupo por secretaria.
 * A busca por placa/marca/modelo filtra todas as seções.
 */
export function VeiculosScreen() {
  const { veiculos } = useVeiculos();
  const { visiveis: visiveisPara, frotaGeral, temAlguma } = useAcesso();
  const { usuario } = usePerfil();
  const { orgaos, buscarPorId: buscarOrgao } = useOrgaos();
  const { superintendencias } = useSuperintendencias();
  // Cadastra quem tem a frota geral, é responsável por alguma unidade ou
  // recebeu "cadastrar e editar veículos" (migration 0023).
  const podeCadastrar = frotaGeral || temAlguma("frota.veiculos_editar");

  const [modo, setModo] = useState<"criar" | "editar" | null>(null);
  const [editando, setEditando] = useState<Veiculo | null>(null);
  const [busca, setBusca] = useState("");

  const visiveis = useMemo(
    () => visiveisPara(veiculos),
    [veiculos, visiveisPara],
  );

  const secoes = useMemo<Secao[]>(() => {
    const termo = busca.trim().toLowerCase().replace(/[\s-]/g, "");
    const filtrados = visiveis.filter((v) => {
      if (!termo) return true;
      return [v.placa, v.marca, v.modelo, `${v.marca}${v.modelo}`].some((x) =>
        (x ?? "").toLowerCase().replace(/[\s-]/g, "").includes(termo),
      );
    });
    const porPlaca = (a: Veiculo, b: Veiculo) => a.placa.localeCompare(b.placa);
    const minha = usuario.secretariaId;

    // 1. Da sua secretaria, por unidade.
    const meus = filtrados.filter((v) => v.secretariaId === minha);
    const gruposMeus: Grupo[] = [];
    const raiz = meus.filter((v) => v.superintendenciaId === null);
    if (raiz.length) {
      gruposMeus.push({
        chave: "raiz",
        titulo: "Frota geral da secretaria",
        veiculos: raiz.sort(porPlaca),
      });
    }
    const vistos = new Set(raiz.map((v) => v.id));
    for (const { s, nivel } of emOrdemDeArvore(superintendencias, minha)) {
      const daUnidade = meus.filter((v) => v.superintendenciaId === s.id);
      daUnidade.forEach((v) => vistos.add(v.id));
      if (daUnidade.length) {
        gruposMeus.push({
          chave: s.id,
          titulo: `${s.sigla} — ${s.nome}`,
          nivel,
          veiculos: daUnidade.sort(porPlaca),
        });
      }
    }
    const semUnidade = meus.filter((v) => !vistos.has(v.id));
    if (semUnidade.length) {
      gruposMeus.push({
        chave: "outros",
        titulo: "Outras unidades",
        veiculos: semUnidade.sort(porPlaca),
      });
    }

    // 2. Compartilhados com a sua secretaria.
    const deFora = filtrados.filter((v) => v.secretariaId !== minha);
    const compartilhados = deFora.filter((v) =>
      v.secretariasVisiveis?.includes(minha),
    );
    // Sem frota geral, tudo o que é de fora e visível é compartilhado.
    const restantes = frotaGeral
      ? deFora.filter((v) => !v.secretariasVisiveis?.includes(minha))
      : [];
    const compartilhadosFinal = frotaGeral ? compartilhados : deFora;

    // 3. Outras secretarias (frota geral / Master), uma por grupo.
    const gruposOutras: Grupo[] = orgaos
      .filter((o) => o.id !== minha)
      .map((o) => ({
        chave: o.id,
        titulo: `${o.sigla} — ${o.nome}`,
        veiculos: restantes
          .filter((v) => v.secretariaId === o.id)
          .sort(porPlaca),
      }))
      .filter((g) => g.veiculos.length > 0);

    const saida: Secao[] = [
      {
        chave: "minha",
        titulo: `Da sua secretaria${buscarOrgao(minha) ? ` · ${buscarOrgao(minha)!.sigla}` : ""}`,
        descricao: "Por unidade, a partir da frota geral da secretaria.",
        grupos: gruposMeus,
      },
      {
        chave: "compartilhados",
        titulo: "Compartilhados com você",
        descricao: "De outras secretarias, liberados para a sua usar.",
        grupos: compartilhadosFinal.length
          ? [
              {
                chave: "comp",
                titulo: "",
                veiculos: compartilhadosFinal.sort(porPlaca),
              },
            ]
          : [],
      },
    ];
    if (frotaGeral) {
      saida.push({
        chave: "outras",
        titulo: "Outras secretarias",
        descricao: "Visíveis para você pela gestão da frota geral.",
        grupos: gruposOutras,
      });
    }
    return saida.filter((s) => s.grupos.length > 0);
  }, [
    visiveis,
    busca,
    usuario.secretariaId,
    superintendencias,
    orgaos,
    frotaGeral,
    buscarOrgao,
  ]);

  const totalFiltrado = secoes.reduce(
    (t, s) => t + s.grupos.reduce((g, x) => g + x.veiculos.length, 0),
    0,
  );

  function abrirNovo() {
    setEditando(null);
    setModo("criar");
  }
  function abrirEdicao(v: Veiculo) {
    setEditando(v);
    setModo("editar");
  }
  function fechar() {
    setModo(null);
    setEditando(null);
  }

  return (
    <div className="min-h-full bg-muted/50 p-4 md:p-6 space-y-6">
      <PageHeader
        titulo="Veículos"
        descricao={`${visiveis.length} ${visiveis.length === 1 ? "veículo" : "veículos"}${frotaGeral ? " na frota" : " que você pode usar"}. Toque num carro para ver os detalhes.`}
        acao={
          podeCadastrar && (
            <Button onClick={abrirNovo}>
              <Plus className="size-4" />
              Novo veículo
            </Button>
          )
        }
      />

      {visiveis.length > 0 && (
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar placa, marca ou modelo"
            className="h-11 bg-card pl-9 text-base"
            aria-label="Buscar veículo"
          />
        </div>
      )}

      {visiveis.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 gap-3 text-center">
            <Car className="size-12 text-muted-foreground" />
            <div>
              <p className="font-medium">Nenhum veículo cadastrado</p>
              <p className="text-sm text-muted-foreground">
                Cadastre o primeiro veículo da frota.
              </p>
            </div>
            {podeCadastrar && (
              <Button onClick={abrirNovo} className="mt-2">
                <Plus className="size-4" />
                Adicionar veículo
              </Button>
            )}
          </CardContent>
        </Card>
      ) : totalFiltrado === 0 ? (
        <p className="text-sm text-muted-foreground py-8">
          Nenhum veículo encontrado para “{busca.trim()}”.
        </p>
      ) : (
        <div className="space-y-10">
          {secoes.map((secao) => (
            <section key={secao.chave} aria-labelledby={`secao-${secao.chave}`}>
              {/* Título simples sobre o fundo da página: o azul cheio fica só
                  para a ação principal ("Novo veículo"). */}
              <div className="mb-4 border-b pb-2.5">
                <h2
                  id={`secao-${secao.chave}`}
                  className="flex items-center gap-2 text-lg font-bold"
                >
                  <span className="h-5 w-1 rounded-full bg-primary" aria-hidden />
                  {secao.titulo}
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
                    {secao.grupos.reduce((t, g) => t + g.veiculos.length, 0)}
                  </span>
                </h2>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {secao.descricao}
                </p>
              </div>
              {/* Uma grade só por seção: carros de unidades diferentes ficam
                  lado a lado, cada um com o nome da unidade em cima. */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {secao.grupos.flatMap((g) =>
                  g.veiculos.map((v) => (
                    <div key={v.id} className="flex min-w-0 flex-col gap-1.5">
                      {secao.grupos.some((x) => x.titulo) && (
                        <span className="min-h-4 truncate text-xs font-semibold text-foreground/70">
                          {g.titulo ?? ""}
                        </span>
                      )}
                      <VeiculoCard veiculo={v} onClick={() => abrirEdicao(v)} />
                    </div>
                  )),
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      <VeiculoForm modo={modo} veiculo={editando} onClose={fechar} />
    </div>
  );
}
