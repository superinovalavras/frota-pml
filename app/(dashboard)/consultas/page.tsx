import { Suspense } from "react";
import { ConsultasScreen } from "@/components/consultas/consultas-screen";

export default function ConsultasPage() {
  // useSearchParams (?aba=, ?cep=) pede um Suspense.
  return (
    <Suspense>
      <ConsultasScreen />
    </Suspense>
  );
}
