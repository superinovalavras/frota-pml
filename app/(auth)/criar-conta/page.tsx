import type { Metadata } from "next";
import { criarSupabaseAdmin } from "@/lib/supabase/server";
import { FormCriarConta } from "./form-criar-conta";

export const metadata: Metadata = { title: "Criar conta" };

// A lista de secretarias muda pouco, mas tem de estar certa: sem cache.
export const dynamic = "force-dynamic";

export default async function CriarContaPage() {
  // Página pública: só nomes de secretarias, lidos pelo servidor.
  const { data } = await criarSupabaseAdmin()
    .from("secretarias")
    .select("id, nome")
    .order("nome");
  return <FormCriarConta secretarias={data ?? []} />;
}
