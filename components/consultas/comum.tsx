"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, FileDown, LoaderCircle, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { carregarTabelas } from "@/lib/data/consultas";
import type { Tabelas } from "@/lib/consultas/regras";
import { baixarPdf, type ArquivoRelatorio } from "@/lib/relatorio-arquivo";

/** Tabelas de zoneamento, carregadas uma vez por aba. */
export function useTabelas() {
  const [tabelas, setTabelas] = useState<Tabelas | null>(null);
  const [erro, setErro] = useState("");

  const carregar = useCallback((recarregar = false) => {
    setErro("");
    carregarTabelas(recarregar)
      .then(setTabelas)
      .catch((e: Error) => setErro(e.message));
  }, []);

  useEffect(() => {
    let vivo = true;
    carregarTabelas()
      .then((t) => vivo && setTabelas(t))
      .catch((e: Error) => vivo && setErro(e.message));
    return () => {
      vivo = false;
    };
  }, []);

  return { tabelas, erro, recarregar: () => carregar(true) };
}

/** Sem módulo ligado (ou tabelas vazias), sem erro e sem carregamento. */
export function EstadoTabelas({
  tabelas,
  erro,
}: {
  tabelas: Tabelas | null;
  erro: string;
}) {
  if (erro) {
    return (
      <Card className="p-5 text-[0.9375rem]">
        Não deu para carregar as tabelas agora. Confira a internet e recarregue a página.
      </Card>
    );
  }
  if (!tabelas) {
    return <p className="text-[0.9375rem] text-muted-foreground">Carregando as tabelas…</p>;
  }
  return (
    <Card className="p-5 text-[0.9375rem] text-muted-foreground">
      As Consultas da Sala Mineira ainda não estão ligadas para a sua secretaria, ou as
      tabelas ainda não foram carregadas.
    </Card>
  );
}

export const tabelasVazias = (t: Tabelas | null) => !t || (!t.ceps.size && !t.cnaes.size);

/** Copia para a área de transferência (com plano B para navegador que bloqueia). */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = texto;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

/** Botão que copia e mostra "copiado" no próprio botão por alguns segundos. */
export function BotaoCopiar({
  texto,
  rotulo,
  copiado,
  variant = "default",
  size = "default",
  aoFalhar,
}: {
  texto: string | (() => string);
  rotulo: string;
  copiado: string;
  variant?: "default" | "outline";
  size?: "default" | "sm";
  aoFalhar?: (texto: string) => void;
}) {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!ok) return;
    const t = setTimeout(() => setOk(false), 2500);
    return () => clearTimeout(t);
  }, [ok]);
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={async () => {
        const t = typeof texto === "function" ? texto() : texto;
        if (await copiarTexto(t)) setOk(true);
        else aoFalhar?.(t);
      }}
    >
      {ok ? <Check aria-hidden /> : <Copy aria-hidden />}
      <span aria-live="polite">{ok ? copiado : rotulo}</span>
    </Button>
  );
}

/** Etiqueta de zona com o nome por extenso no título. */
export function EtiquetaZona({ zona, nome }: { zona: string; nome: string }) {
  return (
    <span
      title={nome ? `${zona} (${nome})` : zona}
      className="inline-flex items-center rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-semibold tracking-wide text-primary tabular-nums"
    >
      {zona}
    </span>
  );
}

/** Linha de ajuda ou de erro embaixo de um campo. */
export function Info({
  id,
  erro,
  children,
}: {
  id: string;
  erro?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <p
      id={id}
      aria-live="polite"
      className={cn(
        "flex min-h-6 flex-wrap items-center gap-x-1.5 gap-y-1 text-sm",
        erro ? "text-destructive" : "text-muted-foreground",
      )}
    >
      {erro && <X aria-hidden className="size-4 shrink-0" />}
      {children}
    </p>
  );
}

/** Campo grande (letra fácil de ler para quem tem pouca prática). */
export const classeCampo =
  "h-12 w-full min-w-0 rounded-xl border border-input bg-background pl-11 pr-11 text-lg tabular-nums outline-none transition-colors placeholder:text-muted-foreground/80 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/15";

/** "Consulta em 11/12/2026 às 14:05", para o rodapé dos PDFs. */
export function momentoDaConsulta(): string {
  const agora = new Date();
  return `Consulta em ${agora.toLocaleDateString("pt-BR")} às ${agora.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

/**
 * Baixa um PDF do que está na tela. jsPDF só carrega no clique; enquanto
 * gera, o botão avisa e não aceita outro clique.
 */
export function BotaoPdf({
  gerar,
  size = "default",
}: {
  gerar: () => ArquivoRelatorio;
  size?: "default" | "sm";
}) {
  const [estado, setEstado] = useState<"parado" | "gerando" | "falhou">("parado");
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size={size}
        disabled={estado === "gerando"}
        onClick={async () => {
          setEstado("gerando");
          try {
            await baixarPdf(gerar());
            setEstado("parado");
          } catch {
            setEstado("falhou");
          }
        }}
      >
        {estado === "gerando" ? (
          <LoaderCircle aria-hidden className="animate-spin" />
        ) : (
          <FileDown aria-hidden />
        )}
        <span aria-live="polite">{estado === "gerando" ? "Gerando o PDF…" : "Baixar PDF"}</span>
      </Button>
      {estado === "falhou" && (
        <p role="alert" className="basis-full text-sm text-destructive">
          Não deu para gerar o PDF. Confira a internet e tente de novo.
        </p>
      )}
    </>
  );
}

/** Título de cada aba, com a linha de onde vêm os dados. */
export function TituloAba({ titulo, children }: { titulo: string; children?: React.ReactNode }) {
  return (
    <div>
      <h2 className="text-xl leading-tight font-bold tracking-tight">{titulo}</h2>
      {children && <p className="mt-1 text-[0.9375rem] text-muted-foreground">{children}</p>}
    </div>
  );
}
