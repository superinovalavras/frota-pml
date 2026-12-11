"use client";

import { useMemo, useState } from "react";
import { MonitorPlay } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Segmentado } from "@/components/segmentado";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { useSuperintendencias } from "@/lib/store/superintendencias-context";
import type { CartaoSprint } from "@/lib/data/sprint";
import type { Veiculo } from "@/lib/mock/types";
import { CONFIG_PADRAO, configValida, type ConfigTv } from "@/lib/tv/config";
import { cn } from "@/lib/utils";

/** Opção de unidade da frota: "sec:<id>" ou "sup:<secId>:<supId>". */
type OpcaoFrota = { valor: string; rotulo: string };

function valorFrota(c: ConfigTv): string {
  if (!c.frotaSecretariaId) return "";
  return c.frotaSuperintendenciaId
    ? `sup:${c.frotaSecretariaId}:${c.frotaSuperintendenciaId}`
    : `sec:${c.frotaSecretariaId}`;
}

/**
 * "Montar esta TV" (docs/modulos/tv.md §3): o que ver, de qual equipe,
 * tempo de cada tela e nomes. Uma tela só; fica guardado nesta TV.
 */
export function MontarTv({
  sprints,
  veiculos,
  inicial,
  onLigar,
  onCancelar,
}: {
  sprints: CartaoSprint[];
  veiculos: Veiculo[];
  inicial: ConfigTv | null;
  onLigar: (c: ConfigTv) => void;
  onCancelar?: () => void;
}) {
  const { buscarPorId: secretaria } = useOrgaos();
  const { buscarPorId: superintendencia } = useSuperintendencias();
  const [c, setC] = useState<ConfigTv>(() => inicial ?? CONFIG_PADRAO);
  const muda = (p: Partial<ConfigTv>) => setC((x) => ({ ...x, ...p }));

  const opcoesFrota = useMemo<OpcaoFrota[]>(() => {
    const secs = new Map<string, OpcaoFrota>();
    const sups = new Map<string, OpcaoFrota>();
    for (const v of veiculos) {
      const s = secretaria(v.secretariaId);
      if (!secs.has(v.secretariaId))
        secs.set(v.secretariaId, {
          valor: `sec:${v.secretariaId}`,
          rotulo: `${s?.nome ?? "Secretaria"} (todos os carros)`,
        });
      if (v.superintendenciaId && !sups.has(v.superintendenciaId)) {
        const u = superintendencia(v.superintendenciaId);
        sups.set(v.superintendenciaId, {
          valor: `sup:${v.secretariaId}:${v.superintendenciaId}`,
          rotulo: `${s?.sigla ? `${s.sigla} · ` : ""}${u?.nome ?? "Unidade"}`,
        });
      }
    }
    const ordem = (a: OpcaoFrota, b: OpcaoFrota) => a.rotulo.localeCompare(b.rotulo, "pt-BR");
    return [...[...secs.values()].sort(ordem), ...[...sups.values()].sort(ordem)];
  }, [veiculos, secretaria, superintendencia]);

  const escolherFrota = (valor: string) => {
    const [tipo, sec, sup] = valor.split(":");
    muda({
      frotaSecretariaId: sec || null,
      frotaSuperintendenciaId: tipo === "sup" ? sup : null,
    });
  };

  const sugestaoTitulo = useMemo(() => {
    if (c.frota && c.frotaSecretariaId) {
      if (c.frotaSuperintendenciaId) return superintendencia(c.frotaSuperintendenciaId)?.nome ?? "";
      return secretaria(c.frotaSecretariaId)?.nome ?? "";
    }
    const primeira = sprints.find((s) => c.sprintIds.includes(s.id));
    return primeira?.unidade ?? "";
  }, [c, sprints, secretaria, superintendencia]);

  const alternarSprint = (id: string) =>
    muda({
      sprintIds: c.sprintIds.includes(id)
        ? c.sprintIds.filter((x) => x !== id)
        : [...c.sprintIds, id],
    });

  const valida = configValida(c);
  const ligar = () => {
    if (!valida) return;
    onLigar({
      ...c,
      // Só guarda o que vai ser usado.
      sprintIds: c.sprints ? c.sprintIds : [],
      titulo: c.titulo.trim() || sugestaoTitulo,
    });
  };

  return (
    <div className="min-h-screen bg-muted/40 px-4 py-10">
      <div className="mx-auto max-w-2xl rounded-2xl border bg-card p-6 shadow-sm sm:p-10">
        <div className="flex items-center gap-4">
          <img src="/marca/cga-simbolo.svg" alt="" className="size-12" />
          <div>
            <h1 className="text-3xl">Montar esta TV</h1>
            <p className="mt-1 text-muted-foreground">
              Escolha o que a TV mostra. Fica guardado só neste aparelho.
            </p>
          </div>
        </div>

        {/* 1. O que ver */}
        <section className="mt-10 space-y-4">
          <h2 className="text-xl">1. O que ver</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Opcao
              marcado={c.sprints}
              onChange={(v) => muda({ sprints: v })}
              icone="/marca/sprints-simbolo.svg"
              titulo="Sprints"
              detalhe="Semana, evolução e entregas"
            />
            <Opcao
              marcado={c.frota}
              onChange={(v) => muda({ frota: v })}
              icone="/marca/frota-simbolo.svg"
              titulo="Frota"
              detalhe="Carros na rua, saídas e livres"
            />
          </div>
        </section>

        {/* 2. De qual equipe */}
        {(c.sprints || c.frota) && (
          <section className="mt-10 space-y-6">
            <h2 className="text-xl">2. De qual equipe</h2>

            {c.sprints && (
              <fieldset className="space-y-2">
                <legend className="mb-2 font-medium">Sprints que esta TV mostra</legend>
                {sprints.length === 0 ? (
                  <p className="rounded-lg bg-muted p-4 text-muted-foreground">
                    Esta conta não participa nem acompanha nenhuma sprint. Peça ao gestor da
                    sprint para incluir a conta da TV como participante.
                  </p>
                ) : (
                  sprints.map((s) => (
                    <label
                      key={s.id}
                      className={cn(
                        "flex min-h-14 cursor-pointer items-center gap-4 rounded-xl border px-4 py-3 transition-colors",
                        c.sprintIds.includes(s.id) ? "border-primary bg-primary/5" : "hover:bg-muted/60",
                      )}
                    >
                      <input
                        type="checkbox"
                        className="size-5 accent-primary"
                        checked={c.sprintIds.includes(s.id)}
                        onChange={() => alternarSprint(s.id)}
                      />
                      <span className="flex-1">
                        <span className="block font-medium">{s.nome}</span>
                        <span className="block text-sm text-muted-foreground">
                          {[s.unidade, `${s.participantes} participante${s.participantes === 1 ? "" : "s"}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                    </label>
                  ))
                )}
              </fieldset>
            )}

            {c.frota && (
              <div className="space-y-2">
                <Label htmlFor="tv-frota">Carros de qual unidade</Label>
                {opcoesFrota.length === 0 ? (
                  <p className="rounded-lg bg-muted p-4 text-muted-foreground">
                    Esta conta não vê nenhum carro. A conta da TV precisa estar na unidade dona dos
                    carros.
                  </p>
                ) : (
                  <select
                    id="tv-frota"
                    value={valorFrota(c)}
                    onChange={(e) => escolherFrota(e.target.value)}
                    className="h-12 w-full rounded-lg border bg-background px-3 text-base"
                  >
                    <option value="" disabled>
                      Escolha a unidade
                    </option>
                    {opcoesFrota.map((o) => (
                      <option key={o.valor} value={o.valor}>
                        {o.rotulo}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </section>
        )}

        {/* 3. Detalhes */}
        <section className="mt-10 space-y-6">
          <h2 className="text-xl">3. Detalhes</h2>
          <div className="space-y-2">
            <p className="font-medium">Tempo de cada tela</p>
            <Segmentado
              rotulo="Tempo de cada tela"
              valor={String(c.segundos) as "15" | "25" | "40"}
              onChange={(v) => muda({ segundos: Number(v) as 15 | 25 | 40 })}
              opcoes={[
                { valor: "15", rotulo: "15 s" },
                { valor: "25", rotulo: "25 s" },
                { valor: "40", rotulo: "40 s" },
              ]}
            />
          </div>
          <div className="space-y-2">
            <p className="font-medium">Nomes na tela</p>
            <Segmentado
              rotulo="Nomes na tela"
              valor={c.nomes}
              onChange={(v) => muda({ nomes: v })}
              opcoes={[
                { valor: "primeiro", rotulo: "Primeiro nome" },
                { valor: "nenhum", rotulo: "Sem nomes" },
              ]}
            />
            <p className="text-sm text-muted-foreground">
              Aparecem só nas entregas e no condutor do carro. Atrasos nunca mostram nomes.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="tv-titulo">Texto do topo</Label>
            <Input
              id="tv-titulo"
              value={c.titulo}
              placeholder={sugestaoTitulo || "Ex.: Superintendência de Inovação · Recepção"}
              onChange={(e) => muda({ titulo: e.target.value })}
              maxLength={70}
              className="h-12 text-base"
            />
          </div>
        </section>

        <div className="mt-10 flex flex-wrap items-center justify-end gap-3">
          {onCancelar && (
            <Button variant="ghost" size="lg" onClick={onCancelar}>
              Voltar ao painel
            </Button>
          )}
          <Button size="lg" onClick={ligar} disabled={!valida}>
            <MonitorPlay />
            Ligar a TV
          </Button>
        </div>
        {!valida && (
          <p className="mt-3 text-right text-sm text-muted-foreground">
            Marque Sprints ou Frota e escolha a equipe para ligar.
          </p>
        )}
      </div>
    </div>
  );
}

function Opcao({
  marcado,
  onChange,
  icone,
  titulo,
  detalhe,
}: {
  marcado: boolean;
  onChange: (v: boolean) => void;
  icone: string;
  titulo: string;
  detalhe: string;
}) {
  return (
    <label
      className={cn(
        "flex min-h-20 cursor-pointer items-center gap-4 rounded-xl border px-4 py-3 transition-colors",
        marcado ? "border-primary bg-primary/5" : "hover:bg-muted/60",
      )}
    >
      <input
        type="checkbox"
        className="size-5 accent-primary"
        checked={marcado}
        onChange={(e) => onChange(e.target.checked)}
      />
      <img src={icone} alt="" className="size-10" />
      <span>
        <span className="block font-semibold">{titulo}</span>
        <span className="block text-sm text-muted-foreground">{detalhe}</span>
      </span>
    </label>
  );
}
