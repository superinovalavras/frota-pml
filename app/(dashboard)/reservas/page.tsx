import { Suspense } from "react";
import { ReservasScreen } from "@/components/reservas/reservas-screen";

/** useSearchParams (modo calendário/lista) exige Suspense no Next 16. */
export default function ReservasPage() {
  return (
    <Suspense fallback={null}>
      <ReservasScreen />
    </Suspense>
  );
}
