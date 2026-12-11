import type { Metadata } from "next";
import { TvPagina } from "@/components/tv/tv-pagina";

export const metadata: Metadata = { title: "TV — CGA" };

/** Painel para a TV da secretaria (docs/modulos/tv.md). Fora do menu e do topo da CGA. */
export default function TvPage() {
  return <TvPagina />;
}
