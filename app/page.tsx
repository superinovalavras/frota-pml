import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { entradaDoEndereco } from "@/lib/enderecos";

// Normalmente o proxy já redireciona a raiz; isto é a reserva.
export default async function RootPage() {
  redirect(entradaDoEndereco((await headers()).get("host")));
}
