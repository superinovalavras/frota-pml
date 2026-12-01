"use client";

import { useState } from "react";
import {
  Layers,
  KeyRound,
  Palette,
  ShieldAlert,
  Megaphone,
  HardDrive,
} from "lucide-react";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { useAcesso } from "@/lib/store/acesso-context";
import { HierarquiaTab } from "@/components/admin/hierarquia-tab";
import { MarcaTab } from "@/components/admin/marca-tab";
import { ComunicadosTab } from "@/components/admin/comunicados-tab";
import { MedidorArmazenamento } from "@/components/relatorios/medidor-armazenamento";
import { ExportarLimpar } from "@/components/relatorios/exportar-limpar";
import { AcessosTab } from "./acessos-tab";

/**
 * Configurações do sistema — só o Master. Pessoas e unidades saíram daqui:
 * ficam em Equipe e Unidades, que cada gestor usa no próprio galho.
 */
export function ConfiguracoesScreen() {
  const { ehMaster } = useAcesso();
  const [aba, setAba] = useState("hierarquia");

  if (!ehMaster) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="flex items-center gap-4 py-10">
            <ShieldAlert className="size-8 text-destructive" />
            <div>
              <p className="font-medium">Acesso restrito</p>
              <p className="text-sm text-muted-foreground">
                Esta área é exclusiva do perfil Master.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Configurações</h1>
        <p className="text-sm text-muted-foreground">
          Funções, acessos especiais, comunicados, marca e armazenamento do
          sistema.
        </p>
      </div>

      <Tabs value={aba} onValueChange={setAba} className="space-y-6">
        <TabsList className="h-auto p-1 flex-wrap">
          <TabsTrigger value="hierarquia" className="gap-2 px-3 sm:px-4 py-2">
            <Layers className="size-4" />
            <span className="hidden sm:inline">Funções e hierarquia</span>
            <span className="sm:hidden">Funções</span>
          </TabsTrigger>
          <TabsTrigger value="acessos" className="gap-2 px-3 sm:px-4 py-2">
            <KeyRound className="size-4" />
            Acessos
          </TabsTrigger>
          <TabsTrigger value="comunicados" className="gap-2 px-3 sm:px-4 py-2">
            <Megaphone className="size-4" />
            <span className="hidden sm:inline">Comunicados</span>
            <span className="sm:hidden">Avisos</span>
          </TabsTrigger>
          <TabsTrigger value="marca" className="gap-2 px-3 sm:px-4 py-2">
            <Palette className="size-4" />
            Marca
          </TabsTrigger>
          <TabsTrigger value="armazenamento" className="gap-2 px-3 sm:px-4 py-2">
            <HardDrive className="size-4" />
            <span className="hidden sm:inline">Armazenamento</span>
            <span className="sm:hidden">Dados</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="hierarquia">
          <HierarquiaTab />
        </TabsContent>
        <TabsContent value="acessos">
          <AcessosTab />
        </TabsContent>
        <TabsContent value="comunicados">
          <ComunicadosTab />
        </TabsContent>
        <TabsContent value="marca">
          <MarcaTab />
        </TabsContent>
        <TabsContent value="armazenamento">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <MedidorArmazenamento />
            <ExportarLimpar />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
