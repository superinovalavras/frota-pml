import { PageHeader } from "@/components/page-header";
import { ComunicadosTab } from "@/components/admin/comunicados-tab";

/**
 * Comunicados de quem não é Master: responsável pela secretaria inteira ou
 * quem recebeu a permissão "comunicados" (migration 0023). O Master usa a
 * aba em Configurações.
 */
export default function ComunicadosPage() {
  return (
    <div className="p-4 md:p-6 space-y-6">
      <PageHeader
        titulo="Comunicados"
        descricao="Avisos para a sua secretaria. Você pode incluir outras secretarias, como as que dividem veículos com a sua."
      />
      <ComunicadosTab />
    </div>
  );
}
