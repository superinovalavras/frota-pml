import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Símbolos que no tema escuro trocam pela versão "-branco"
 * (escudo com contorno branco, feito para fundo escuro).
 */
const PEDE_BRANCO_NO_ESCURO = new Set([
  "/marca/cga-simbolo.svg",
  "/marca/frota-simbolo.svg",
  "/marca/ponto-simbolo.svg",
  "/marca/sprints-simbolo.svg",
  "/marca/zoneamento-simbolo.svg",
]);

export function SimboloMarca({
  src,
  tamanho,
  className,
  priority,
}: {
  src: string;
  tamanho: number;
  className?: string;
  priority?: boolean;
}) {
  if (!PEDE_BRANCO_NO_ESCURO.has(src)) {
    return (
      <Image src={src} alt="" width={tamanho} height={tamanho} className={className} priority={priority} />
    );
  }
  return (
    <>
      <Image
        src={src}
        alt=""
        width={tamanho}
        height={tamanho}
        className={cn(className, "dark:hidden")}
        priority={priority}
      />
      <Image
        src={src.replace(".svg", "-branco.svg")}
        alt=""
        width={tamanho}
        height={tamanho}
        className={cn(className, "hidden dark:block")}
        priority={priority}
      />
    </>
  );
}
