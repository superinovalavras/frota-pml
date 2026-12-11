"use client";

import { useMemo, useState } from "react";
import { Megaphone, Info, AlertTriangle, Siren, CircleCheck, CircleSlash, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { StatusChip } from "@/components/status-chip";
import type { TomStatus } from "@/lib/status-visual";
import { usePerfil } from "@/lib/perfil-context";
import { useComunicados } from "@/lib/store/comunicados-context";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { TextoComunicado } from "./texto-comunicado";
import type { Comunicado, NivelComunicado } from "@/lib/mock/types";

const NIVEL: Record<NivelComunicado, { rotulo: string; icon: LucideIcon; tom: TomStatus }> = {
  informativo: { rotulo: "Informativo", icon: Info, tom: "emuso" },
  importante: { rotulo: "Importante", icon: AlertTriangle, tom: "aguardando" },
  urgente: { rotulo: "Urgente", icon: Siren, tom: "indisponivel" },
};

function fmt(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
}

export function AvisosScreen() {
  const { usuario } = usePerfil();
  const { todos, carregando } = useComunicados();
  const { orgaos } = useOrgaos();

  // Momento de referência para "ativo agora", lido uma vez ao abrir a tela
  // (ler o relógio durante o render não é permitido).
  const [agora] = useState(() => Date.now());

  const meus = useMemo(() => {
    return todos
      .filter(
        (c) =>
          c.publicoAlvo === "todos" ||
          c.secretarias.includes(usuario.secretariaId),
      )
      .map((c) => ({
        c,
        ativoAgora:
          c.ativo &&
          new Date(c.inicioEm).getTime() <= agora &&
          agora <= new Date(c.fimEm).getTime(),
      }))
      .sort(
        (a, b) =>
          new Date(b.c.inicioEm).getTime() - new Date(a.c.inicioEm).getTime(),
      );
  }, [todos, usuario.secretariaId, agora]);

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-3xl">
      <PageHeader
        titulo="Avisos"
        descricao="Comunicados enviados a você, inclusive os que você já fechou."
      />

      {carregando ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : meus.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 p-10 text-center">
          <Megaphone className="size-10 text-muted-foreground" aria-hidden />
          <p className="font-medium">Nenhum aviso por aqui</p>
          <p className="text-sm text-muted-foreground">
            Quando a sua secretaria mandar um comunicado, ele aparece nesta
            tela e numa janela ao abrir o sistema.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {meus.map(({ c, ativoAgora }: { c: Comunicado; ativoAgora: boolean }) => {
            const n = NIVEL[c.nivel] ?? NIVEL.informativo;
            return (
              <Card key={c.id} className="p-4 space-y-2">
                <h2 className="text-lg font-bold leading-snug">{c.titulo}</h2>
                <div className="flex items-center gap-2 flex-wrap">
                  <StatusChip tamanho="sm" tom={n.tom} icone={n.icon} rotulo={n.rotulo} />
                  {ativoAgora ? (
                    <StatusChip tamanho="sm" tom="livre" icone={CircleCheck} rotulo="Em vigor" />
                  ) : (
                    <StatusChip tamanho="sm" tom="encerrada" icone={CircleSlash} rotulo="Encerrado" />
                  )}
                </div>
                <TextoComunicado texto={c.mensagem} className="text-[0.9375rem]" />
                <p className="text-sm text-muted-foreground">
                  {fmt(c.inicioEm)} — {fmt(c.fimEm)}
                  {c.secretariaId && (
                    <>
                      {" · Enviado por "}
                      {orgaos.find((o) => o.id === c.secretariaId)?.nome ??
                        "outra secretaria"}
                    </>
                  )}
                </p>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
