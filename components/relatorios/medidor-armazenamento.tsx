"use client";

import { useCallback, useEffect, useState } from "react";
import {
  HardDrive,
  Database,
  Image as ImageIcon,
  RefreshCw,
  AlertTriangle,
  Trash2,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  analisarFotosOrfas,
  apagarFotosOrfas,
  usoArmazenamento,
  type ResumoFotosOrfas,
  type UsoArmazenamento,
} from "@/app/(dashboard)/relatorios/actions";

// Limites do plano GRATUITO do Supabase. Se migrarem para o plano Pro, ajuste
// aqui (Pro = 8192 MB de banco). O medidor é só informativo.
const LIMITE_BANCO_MB = 500;
const LIMITE_FOTOS_MB = 1024; // 1 GB

function paraMb(bytes: number): number {
  return bytes / 1024 / 1024;
}
function formatar(mb: number): string {
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(mb < 10 ? 2 : 1)} MB`;
}
function corBarra(pct: number): string {
  if (pct >= 85) return "bg-destructive";
  if (pct >= 60) return "bg-st-aguardando-borda";
  return "bg-primary";
}

function Barra({
  icone: Icone,
  rotulo,
  usadoMb,
  limiteMb,
  detalhe,
}: {
  icone: typeof Database;
  rotulo: string;
  usadoMb: number;
  limiteMb: number;
  detalhe?: string;
}) {
  const pct = Math.min(100, (usadoMb / limiteMb) * 100);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-1.5 font-medium">
          <Icone className="size-4 text-muted-foreground" />
          {rotulo}
        </span>
        <span className="text-muted-foreground tabular-nums">
          {formatar(usadoMb)} de {formatar(limiteMb)} (
          {pct.toFixed(pct < 1 ? 1 : 0)}%)
        </span>
      </div>
      <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
        <div
          className={cn("h-full rounded-full transition-all", corBarra(pct))}
          style={{ width: `${Math.max(pct, 1.5)}%` }}
        />
      </div>
      {detalhe && (
        <p className="text-[0.8125rem] text-foreground/80">{detalhe}</p>
      )}
    </div>
  );
}

/**
 * Medidor de armazenamento (só Master): mostra quanto do banco e das fotos já
 * foi consumido, para o Master saber quando arquivar/limpar reservas antigas.
 */
export function MedidorArmazenamento() {
  const [dados, setDados] = useState<UsoArmazenamento | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);

  // A carga inicial (no effect) só mexe no estado depois do await; quem
  // recarrega depois de uma ação passa por carregar(), que liga o "carregando".
  const buscar = useCallback(
    () =>
      usoArmazenamento()
        .then((r) => {
          if (r.ok) {
            setDados(r);
          } else {
            setErro(r.erro);
            setDados(null);
          }
        })
        .catch(() => setErro("Não foi possível medir o armazenamento."))
        .finally(() => setCarregando(false)),
    [],
  );

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    await buscar();
  }, [buscar]);

  useEffect(() => {
    buscar();
  }, [buscar]);

  const [orfas, setOrfas] = useState<ResumoFotosOrfas | null>(null);
  const [trabalhando, setTrabalhando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  async function verificarOrfas() {
    setTrabalhando(true);
    setAviso(null);
    const r = await analisarFotosOrfas();
    setTrabalhando(false);
    if (r.ok) setOrfas(r);
    else setAviso(r.erro);
  }

  async function apagarOrfas() {
    if (!orfas || orfas.orfas === 0) return;
    const ok = window.confirm(
      `Apagar ${orfas.orfas} foto(s) sem uso? Isso não pode ser desfeito.`,
    );
    if (!ok) return;
    setTrabalhando(true);
    setAviso(null);
    const r = await apagarFotosOrfas();
    setTrabalhando(false);
    if (r.ok) {
      setAviso(
        `${r.apagadas} foto(s) apagada(s), ${formatar(paraMb(r.bytes))} liberados.`,
      );
      setOrfas(null);
      carregar();
    } else {
      setAviso(r.erro);
    }
  }

  const bancoMb = dados ? paraMb(dados.bancoBytes) : 0;
  const fotosMb = dados ? paraMb(dados.fotosBytes) : 0;
  const pctBanco = (bancoMb / LIMITE_BANCO_MB) * 100;
  const alerta = pctBanco >= 80;

  return (
    <Card>
      <CardContent className="space-y-4 px-4 py-2 sm:px-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <HardDrive className="size-5 text-primary" />
            Armazenamento
          </h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={carregar}
            disabled={carregando}
            className="gap-1.5 text-muted-foreground"
          >
            <RefreshCw className={cn("size-4", carregando && "animate-spin")} />
            Atualizar
          </Button>
        </div>

        {carregando && !dados ? (
          <p className="text-sm text-muted-foreground">Medindo…</p>
        ) : erro ? (
          <div className="flex items-start gap-2 rounded-xl border border-st-aguardando-borda/40 bg-st-aguardando-bg p-3 text-sm">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-st-aguardando" />
            <div>
              <p className="font-medium">Medição indisponível</p>
              <p className="text-muted-foreground mt-0.5">{erro}</p>
            </div>
          </div>
        ) : dados ? (
          <>
            <Barra
              icone={Database}
              rotulo="Banco de dados"
              usadoMb={bancoMb}
              limiteMb={LIMITE_BANCO_MB}
              detalhe="Onde ficam as reservas, usuários e configurações."
            />
            <Barra
              icone={ImageIcon}
              rotulo="Fotos (Storage)"
              usadoMb={fotosMb}
              limiteMb={LIMITE_FOTOS_MB}
              detalhe={`${dados.fotosArquivos} arquivo${dados.fotosArquivos === 1 ? "" : "s"} (fotos de perfil e de veículos).`}
            />
            <p className="text-[0.8125rem] text-foreground/80">
              Limites do plano gratuito do Supabase (500 MB de banco · 1 GB de
              fotos).
              {alerta
                ? " ⚠️ Banco acima de 80% — use “Exportar e limpar” para arquivar e apagar reservas antigas."
                : " Há bastante folga; limpar reservas antigas raramente é necessário."}
            </p>

            <div className="border-t pt-4 space-y-2">
              <p className="text-sm font-medium">Fotos sem uso</p>
              <p className="text-[0.8125rem] text-foreground/80">
                Fotos antigas de perfil, veículo ou logo que não estão mais em
                nenhum cadastro. Fotos enviadas nas últimas 24 horas são
                ignoradas.
              </p>
              {orfas && (
                <p className="text-sm tabular-nums">
                  {orfas.orfas === 0
                    ? "Nenhuma foto sem uso."
                    : `${orfas.orfas} foto(s) sem uso, ${formatar(paraMb(orfas.bytesOrfas))}.`}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={verificarOrfas}
                  disabled={trabalhando}
                >
                  Verificar
                </Button>
                {orfas && orfas.orfas > 0 && (
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={apagarOrfas}
                    disabled={trabalhando}
                    className="gap-1.5"
                  >
                    <Trash2 className="size-4" />
                    Apagar {orfas.orfas} foto(s)
                  </Button>
                )}
              </div>
              {aviso && (
                <p className="text-sm text-muted-foreground">{aviso}</p>
              )}
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
