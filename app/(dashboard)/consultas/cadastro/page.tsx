import { redirect } from "next/navigation";

/** Endereço antigo: o Cadastro × CEP virou aba do Zoneamento. */
export default function CadastroPage() {
  redirect("/consultas?aba=cadastro");
}
