import type { LucideIcon } from "lucide-react";
import {
  Ban,
  CheckCheck,
  CircleCheck,
  Hourglass,
  Navigation,
  Repeat,
  Wrench,
  XCircle,
} from "lucide-react";
import type { StatusAgendamento, StatusVeiculo } from "@/lib/mock/types";

/**
 * Tom visual de um estado. As cores ficam nos tokens `--st-*` do
 * globals.css (claro e escuro), separadas das cores da marca.
 *   livre       → disponível / reserva aprovada (verde)
 *   aguardando  → pendente de aprovação (âmbar)
 *   emuso       → na rua / em andamento (azul-céu)
 *   manutencao  → em manutenção (laranja)
 *   indisponivel→ indisponível / cancelada / atrasada (vermelho)
 *   encerrada   → concluída / substituída (cinza)
 */
export type TomStatus =
  | "livre"
  | "aguardando"
  | "emuso"
  | "manutencao"
  | "indisponivel"
  | "encerrada";

/** Classes prontas por tom (Tailwind precisa dos nomes literais). */
export const CLASSE_TOM: Record<
  TomStatus,
  {
    chip: string;
    ponto: string;
    bloco: string;
    texto: string;
    borda: string;
    /** Contorno (ring) do item escolhido. */
    anel: string;
  }
> = {
  livre: {
    chip: "bg-st-livre-bg text-st-livre border-st-livre-borda/40",
    ponto: "bg-st-livre-borda",
    bloco: "bg-st-livre-bg text-st-livre border-st-livre-borda",
    texto: "text-st-livre",
    borda: "border-st-livre-borda",
    anel: "ring-st-livre-borda",
  },
  aguardando: {
    chip: "bg-st-aguardando-bg text-st-aguardando border-st-aguardando-borda/40",
    ponto: "bg-st-aguardando-borda",
    bloco: "bg-st-aguardando-bg text-st-aguardando border-st-aguardando-borda",
    texto: "text-st-aguardando",
    borda: "border-st-aguardando-borda",
    anel: "ring-st-aguardando-borda",
  },
  emuso: {
    chip: "bg-st-emuso-bg text-st-emuso border-st-emuso-borda/40",
    ponto: "bg-st-emuso-borda",
    bloco: "bg-st-emuso-bg text-st-emuso border-st-emuso-borda",
    texto: "text-st-emuso",
    borda: "border-st-emuso-borda",
    anel: "ring-st-emuso-borda",
  },
  manutencao: {
    chip: "bg-st-manutencao-bg text-st-manutencao border-st-manutencao-borda/40",
    ponto: "bg-st-manutencao-borda",
    bloco: "bg-st-manutencao-bg text-st-manutencao border-st-manutencao-borda",
    texto: "text-st-manutencao",
    borda: "border-st-manutencao-borda",
    anel: "ring-st-manutencao-borda",
  },
  indisponivel: {
    chip: "bg-st-indisponivel-bg text-st-indisponivel border-st-indisponivel-borda/40",
    ponto: "bg-st-indisponivel-borda",
    bloco: "bg-st-indisponivel-bg text-st-indisponivel border-st-indisponivel-borda",
    texto: "text-st-indisponivel",
    borda: "border-st-indisponivel-borda",
    anel: "ring-st-indisponivel-borda",
  },
  encerrada: {
    chip: "bg-st-encerrada-bg text-st-encerrada border-st-encerrada-borda/40",
    ponto: "bg-st-encerrada-borda",
    bloco: "bg-st-encerrada-bg text-st-encerrada border-st-encerrada-borda",
    texto: "text-st-encerrada",
    borda: "border-st-encerrada-borda",
    anel: "ring-st-encerrada-borda",
  },
};

export const VISUAL_AGENDAMENTO: Record<
  StatusAgendamento,
  { tom: TomStatus; icone: LucideIcon }
> = {
  pendente: { tom: "aguardando", icone: Hourglass },
  confirmado: { tom: "livre", icone: CircleCheck },
  em_andamento: { tom: "emuso", icone: Navigation },
  concluido: { tom: "encerrada", icone: CheckCheck },
  cancelado: { tom: "indisponivel", icone: XCircle },
  substituido: { tom: "encerrada", icone: Repeat },
};

export const VISUAL_VEICULO: Record<
  StatusVeiculo,
  { tom: TomStatus; icone: LucideIcon }
> = {
  disponivel: { tom: "livre", icone: CircleCheck },
  em_uso: { tom: "emuso", icone: Navigation },
  manutencao: { tom: "manutencao", icone: Wrench },
  indisponivel: { tom: "indisponivel", icone: Ban },
};
