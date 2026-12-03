"use client";

import { createContext, useCallback, useContext, useState } from "react";
import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

/** Linha do resumo mostrado na confirmação (ex.: Veículo, Data, Destino). */
export interface ItemResumo {
  rotulo: string;
  valor: ReactNode;
}

interface OpcoesConfirmar {
  titulo: string;
  mensagem?: string;
  /** Do que se trata, para a pessoa conferir antes de dizer sim. */
  resumo?: ItemResumo[];
  destrutivo?: boolean;
  rotuloOk?: string;
  rotuloCancelar?: string;
}

interface OpcoesAvisar {
  titulo: string;
  mensagem?: string;
  rotuloOk?: string;
}

interface ConfirmacaoContextValue {
  confirmar: (opts: OpcoesConfirmar) => Promise<boolean>;
  avisar: (opts: OpcoesAvisar) => Promise<void>;
}

type Estado =
  | ({ tipo: "confirmar"; resolver: (v: boolean) => void } & OpcoesConfirmar)
  | ({ tipo: "avisar"; resolver: () => void } & OpcoesAvisar);

const Ctx = createContext<ConfirmacaoContextValue | null>(null);

export function ConfirmacaoProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<Estado | null>(null);

  const confirmar = useCallback((opts: OpcoesConfirmar) => {
    return new Promise<boolean>((resolve) => {
      setEstado({ tipo: "confirmar", ...opts, resolver: resolve });
    });
  }, []);

  const avisar = useCallback((opts: OpcoesAvisar) => {
    return new Promise<void>((resolve) => {
      setEstado({ tipo: "avisar", ...opts, resolver: resolve });
    });
  }, []);

  function fechar(escolha: boolean) {
    if (!estado) return;
    if (estado.tipo === "confirmar") {
      estado.resolver(escolha);
    } else {
      estado.resolver();
    }
    setEstado(null);
  }

  return (
    <Ctx.Provider value={{ confirmar, avisar }}>
      {children}
      <Dialog
        open={!!estado}
        onOpenChange={(o) => {
          if (!o) fechar(false);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {estado?.tipo === "confirmar" && estado.destrutivo && (
                <AlertTriangle className="size-5 text-destructive" />
              )}
              {estado?.titulo}
            </DialogTitle>
            {estado?.mensagem && (
              <DialogDescription className="whitespace-pre-line">
                {estado.mensagem}
              </DialogDescription>
            )}
          </DialogHeader>
          {estado?.tipo === "confirmar" &&
            estado.resumo &&
            estado.resumo.length > 0 && <ResumoConfirmacao itens={estado.resumo} />}
          <DialogFooter className="flex-row flex-wrap sm:justify-end gap-2">
            {estado?.tipo === "confirmar" && (
              <Button variant="outline" onClick={() => fechar(false)}>
                {estado.rotuloCancelar ?? "Cancelar"}
              </Button>
            )}
            <Button
              variant={
                estado?.tipo === "confirmar" && estado.destrutivo
                  ? "destructive"
                  : "default"
              }
              onClick={() => fechar(true)}
              autoFocus
            >
              {estado?.tipo === "confirmar"
                ? estado.rotuloOk ?? "Confirmar"
                : estado?.rotuloOk ?? "Entendi"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Ctx.Provider>
  );
}

/** Caixa com "do que se trata" (veículo, placa, data, destino). */
export function ResumoConfirmacao({ itens }: { itens: ItemResumo[] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 rounded-xl border bg-muted/50 px-4 py-3 text-sm">
      {itens.map((i) => (
        <div key={i.rotulo} className="contents">
          <dt className="text-muted-foreground">{i.rotulo}</dt>
          <dd className="min-w-0 font-semibold break-words">{i.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

export function useConfirmacao() {
  const ctx = useContext(Ctx);
  if (!ctx) {
    throw new Error(
      "useConfirmacao precisa estar dentro de <ConfirmacaoProvider>",
    );
  }
  return ctx;
}
