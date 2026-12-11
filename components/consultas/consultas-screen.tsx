"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Building2, ListChecks, MapPin, TriangleAlert, Upload } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/page-header";
import { useAcessoNav } from "@/lib/use-acesso-nav";
import { EstadoTabelas, tabelasVazias, useTabelas } from "@/components/consultas/comum";
import { AbaZoneamento } from "@/components/consultas/zoneamento-screen";
import { AbaCadastro } from "@/components/consultas/cadastro-screen";
import { AbaAtividades } from "@/components/consultas/atividades-screen";

const ABAS = [
  { id: "zoneamento", rotulo: "Zoneamento", icone: MapPin },
  { id: "cadastro", rotulo: "Cadastro × CEP", icone: Building2 },
  { id: "atividades", rotulo: "Atividades por zona", icone: ListChecks },
] as const;
type Aba = (typeof ABAS)[number]["id"];

/**
 * Consultas da Sala Mineira numa tela só, com abas (a aba vai na URL:
 * ?aba=cadastro). As abas ficam montadas, escondidas, para não perder o
 * que a pessoa digitou ao trocar. "Atualizar dados" abre outra tela.
 */
export function ConsultasScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { tabelas, erro } = useTabelas();
  const { nav } = useAcessoNav();
  const podeAtualizar = nav.ehMaster || nav.temAvulsa("consultas.atualizar");

  const pedida = params.get("aba");
  const aba: Aba = ABAS.some((a) => a.id === pedida) ? (pedida as Aba) : "zoneamento";
  const cep = params.get("cep") ?? "";

  function trocar(nova: string) {
    const p = new URLSearchParams(params.toString());
    if (nova === "zoneamento") p.delete("aba");
    else p.set("aba", nova);
    const qs = p.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 p-4 md:p-6">
      <PageHeader
        titulo="Zoneamento"
        icone={
          <Image
            src="/marca/zoneamento-simbolo.svg"
            alt=""
            width={36}
            height={36}
            className="size-9 shrink-0"
          />
        }
        descricao="Consultas da Sala Mineira"
        acao={
          podeAtualizar && (
            <Link href="/consultas/atualizar" className={buttonVariants({ variant: "outline" })}>
              <Upload aria-hidden />
              Atualizar dados
            </Link>
          )
        }
      />

      <AvisoResponsabilidade />

      {tabelasVazias(tabelas) || erro ? (
        <EstadoTabelas tabelas={tabelas} erro={erro} />
      ) : (
        <Tabs value={aba} onValueChange={trocar} className="gap-6">
          <TabsList className="grid w-full grid-cols-3 gap-1 border bg-card p-1 shadow-xs group-data-horizontal/tabs:h-auto sm:flex sm:w-fit">
            {ABAS.map(({ id, rotulo, icone: Icone }) => (
              <TabsTrigger
                key={id}
                value={id}
                className="h-auto min-h-10 flex-col gap-1 px-2 py-2 text-center text-sm leading-tight whitespace-normal sm:flex-none sm:flex-row sm:gap-2 sm:px-4 sm:text-[0.9375rem] data-active:bg-primary/10 data-active:font-semibold data-active:text-primary dark:data-active:bg-primary/15 dark:data-active:text-primary"
              >
                <Icone aria-hidden className="size-4" />
                {rotulo}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="zoneamento" forceMount className="mt-0 data-[state=inactive]:hidden">
            <AbaZoneamento t={tabelas!} cepInicial={cep} ativa={aba === "zoneamento"} />
          </TabsContent>
          <TabsContent value="cadastro" forceMount className="mt-0 data-[state=inactive]:hidden">
            <AbaCadastro t={tabelas!} ativa={aba === "cadastro"} />
          </TabsContent>
          <TabsContent value="atividades" forceMount className="mt-0 data-[state=inactive]:hidden">
            <AbaAtividades t={tabelas!} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

/** Aviso fixo, em todas as abas: quem sugere o CNAE responde por ele. */
function AvisoResponsabilidade() {
  return (
    <div
      role="note"
      className="flex gap-3.5 rounded-2xl border-2 border-st-indisponivel-borda bg-st-indisponivel-bg p-4 text-foreground md:p-5"
    >
      <TriangleAlert aria-hidden className="mt-0.5 size-7 shrink-0 text-st-indisponivel" strokeWidth={2.25} />
      <div className="space-y-1">
        <p className="text-lg leading-snug font-bold text-st-indisponivel">
          Cuidado ao sugerir CNAEs para o empresário
        </p>
        <p className="max-w-[65ch] text-[0.9375rem] leading-relaxed">
          Quem sugere um CNAE se torna responsável por ele poder funcionar no endereço. Sugira só o
          que a consulta confirmar e, na dúvida, peça orientação antes.
        </p>
      </div>
    </div>
  );
}
