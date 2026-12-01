import { ComunicadosTab } from "@/components/admin/comunicados-tab";

/**
 * Comunicados de quem não é Master: responsável pela secretaria inteira ou
 * quem recebeu a permissão "comunicados" (migration 0023). O Master usa a
 * aba em Configurações.
 */
export default function ComunicadosPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Comunicados</h1>
        <p className="text-sm text-muted-foreground">
          Avisos para a sua secretaria. Você pode incluir outras secretarias,
          como as que dividem veículos com a sua.
        </p>
      </div>
      <ComunicadosTab />
    </div>
  );
}
