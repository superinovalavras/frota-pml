"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Building2, ListChecks, MapPin, Upload } from "lucide-react";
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
  const podeAtualizar = nav.ehMaster || nav.temAlguma("consultas.atualizar");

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

      {tabelasVazias(tabelas) || erro ? (
        <EstadoTabelas tabelas={tabelas} erro={erro} />
      ) : (
        <Tabs value={aba} onValueChange={trocar} className="gap-6">
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1 border bg-card p-1 shadow-xs sm:w-fit">
            {ABAS.map(({ id, rotulo, icone: Icone }) => (
              <TabsTrigger
                key={id}
                value={id}
                className="h-10 flex-none gap-2 px-3 text-[0.9375rem] sm:px-4 data-active:bg-primary/10 data-active:font-semibold data-active:text-primary dark:data-active:bg-primary/15 dark:data-active:text-primary"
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
