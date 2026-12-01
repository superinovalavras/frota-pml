import { cn } from "@/lib/utils";
import {
  rotuloStatusAgendamento,
  rotuloStatusVeiculo,
} from "@/lib/formatters";
import type { StatusAgendamento, StatusVeiculo } from "@/lib/mock/types";
import {
  CLASSE_TOM,
  VISUAL_AGENDAMENTO,
  VISUAL_VEICULO,
  type TomStatus,
} from "@/lib/status-visual";
import type { LucideIcon } from "lucide-react";

type Props = {
  className?: string;
  /** "md" para listas; "lg" para destaque (portaria, detalhe). */
  tamanho?: "sm" | "md" | "lg";
} & (
  | { agendamento: StatusAgendamento; veiculo?: never; tom?: never }
  | { veiculo: StatusVeiculo; agendamento?: never; tom?: never }
  | {
      tom: TomStatus;
      icone: LucideIcon;
      rotulo: string;
      agendamento?: never;
      veiculo?: never;
    }
);

const TAMANHO = {
  sm: "h-6 gap-1 px-2 text-xs [&>svg]:size-3.5",
  md: "h-7 gap-1.5 px-2.5 text-[13px] [&>svg]:size-4",
  lg: "h-9 gap-2 px-3.5 text-base [&>svg]:size-5",
};

/** Etiqueta única de estado: cor + ícone + texto (nunca só a cor). */
export function StatusChip(props: Props) {
  const { className, tamanho = "md" } = props;
  let tom: TomStatus;
  let Icone: LucideIcon;
  let rotulo: string;
  if (props.agendamento) {
    ({ tom, icone: Icone } = VISUAL_AGENDAMENTO[props.agendamento]);
    rotulo = rotuloStatusAgendamento(props.agendamento);
  } else if (props.veiculo) {
    ({ tom, icone: Icone } = VISUAL_VEICULO[props.veiculo]);
    rotulo = rotuloStatusVeiculo(props.veiculo);
  } else {
    tom = props.tom;
    Icone = props.icone;
    rotulo = props.rotulo;
  }
  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center rounded-full border font-semibold whitespace-nowrap",
        TAMANHO[tamanho],
        CLASSE_TOM[tom].chip,
        className,
      )}
    >
      <Icone aria-hidden />
      {rotulo}
    </span>
  );
}
