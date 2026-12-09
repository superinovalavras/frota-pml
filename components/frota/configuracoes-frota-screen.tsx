"use client";

import { ShieldAlert } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { useAcesso } from "@/lib/store/acesso-context";
import { MarcaTab } from "@/components/admin/marca-tab";

/**
 * Configurações da Frota (só o Master). As gerais da CGA (funções,
 * módulos, acessos, comunicados) ficam em /configuracoes.
 */
export function ConfiguracoesFrotaScreen() {
  const { ehMaster } = useAcesso();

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
    <div className="p-4 md:p-6 space-y-6 max-w-3xl">
      <PageHeader
        titulo="Configurações da Frota"
        descricao="O que vale só para a Frota. Funções, módulos e acessos ficam nas Configurações da CGA."
      />
      <MarcaTab />
    </div>
  );
}
