import { Suspense } from "react";
import { ZoneamentoScreen } from "@/components/consultas/zoneamento-screen";

export default function ZoneamentoPage() {
  // useSearchParams (?cep=, vindo do Cadastro × CEP) pede um Suspense.
  return (
    <Suspense>
      <ZoneamentoScreen />
    </Suspense>
  );
}
