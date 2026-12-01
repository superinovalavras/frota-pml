import { StatusChip } from "@/components/status-chip";
import type { StatusAgendamento } from "@/lib/mock/types";

/** Mantido por compatibilidade: use `StatusChip` em código novo. */
export function StatusBadge({ status }: { status: StatusAgendamento }) {
  return <StatusChip agendamento={status} />;
}
