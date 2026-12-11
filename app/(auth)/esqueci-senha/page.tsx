"use client";

import Link from "next/link";
import { Suspense, useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, MailCheck, Send } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { enviarLinkRecuperacao, type EstadoRecuperacao } from "./actions";
import { MolduraEntrada } from "@/components/moldura-entrada";

/** useSearchParams exige Suspense (Next 16) — daí o wrapper abaixo. */
export default function EsqueciSenhaPage() {
  return (
    <Suspense>
      <Conteudo />
    </Suspense>
  );
}

function Conteudo() {
  const [estado, acao, enviando] = useActionState<EstadoRecuperacao, FormData>(
    enviarLinkRecuperacao,
    null,
  );
  const enviado = estado && "ok" in estado ? estado : null;
  // /auth/confirm manda "?erro=link" quando o token já era.
  const linkInvalido = useSearchParams().get("erro") === "link" && !estado;
  const erro =
    estado && "erro" in estado
      ? estado.erro
      : linkInvalido
        ? "Seu link expirou ou já tinha sido usado. Peça um novo abaixo."
        : null;

  return (
    <MolduraEntrada>
      <div>
        <Card className="overflow-hidden rounded-2xl p-0 shadow-2xl ring-0">


          {enviado ? (
            <CardContent className="px-6 py-8 text-center space-y-3">
              <MailCheck className="size-12 mx-auto text-primary" />
              <h1 className="text-xl">Link enviado!</h1>
              <p className="text-sm text-muted-foreground">
                Enviamos um link para{" "}
                <strong className="text-foreground">
                  {enviado.emailMascarado}
                </strong>
                . Abra seu e-mail e clique nele para criar a senha nova.
              </p>
              <p className="text-xs text-muted-foreground">
                O link vale por 1 hora e só pode ser usado uma vez. Não achou?
                Veja no spam ou na caixa de lixo eletrônico.
              </p>
              <Button asChild variant="outline" className="w-full mt-2">
                <Link href="/login">
                  <ArrowLeft className="size-4" />
                  Voltar ao login
                </Link>
              </Button>
            </CardContent>
          ) : (
            <>
              <CardContent className="px-6 pt-6 pb-2 text-center">
                <h1 className="text-2xl">
                  Esqueci minha senha
                </h1>
                <p className="text-sm text-muted-foreground mt-1.5">
                  Vamos mandar um link de recuperação para o e-mail do seu
                  cadastro.
                </p>
              </CardContent>

              <form action={acao} className="px-6 pt-4 pb-8 space-y-4">
                <div className="space-y-1.5 text-left">
                  <Label htmlFor="identificador">
                    Usuário, CPF, MASP ou e-mail
                  </Label>
                  <Input
                    id="identificador"
                    name="identificador"
                    autoComplete="username"
                    required
                    autoFocus
                    placeholder="Ex.: joao.silva"
                  />
                  <p className="text-sm text-muted-foreground">
                    Serve só para acharmos seu cadastro — o link vai para o
                    e-mail registrado nele.
                  </p>
                </div>

                {erro && (
                  <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
                    <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                    <span>{erro}</span>
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full"
                  size="lg"
                  disabled={enviando}
                >
                  <Send className="size-4" />
                  {enviando ? "Enviando…" : "Enviar link de recuperação"}
                </Button>

                <Button asChild variant="ghost" className="w-full">
                  <Link href="/login">
                    <ArrowLeft className="size-4" />
                    Voltar ao login
                  </Link>
                </Button>
              </form>
            </>
          )}
        </Card>

        <p className="text-center text-sm text-topo-muted mt-6">
          Sem acesso ao seu e-mail? Peça a um Master para resetar sua senha.
        </p>
      </div>
    </MolduraEntrada>
  );
}
