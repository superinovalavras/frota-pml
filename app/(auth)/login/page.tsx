"use client";

import Link from "next/link";
import { useActionState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CampoSenha } from "@/components/campo-senha";
import { Label } from "@/components/ui/label";
import { AlertTriangle, LogIn } from "lucide-react";
import { RECUPERACAO_SENHA_EMAIL_ATIVA } from "@/lib/flags";
import { entrar, type EstadoLogin } from "./actions";
import { MolduraEntrada } from "@/components/moldura-entrada";

export default function LoginPage() {
  const [estado, acao, enviando] = useActionState<EstadoLogin, FormData>(
    entrar,
    null,
  );
  const sucesso = !!(estado && "ok" in estado);
  const erro = estado && "erro" in estado ? estado.erro : null;

  // Login OK → navegação COMPLETA (recarrega a página). Necessário para os
  // providers do layout raiz remontarem e buscarem os dados já com a sessão
  // (antes do login a RLS devolve tudo vazio — era a causa da "primeira
  // visão incompleta" que só se resolvia com F5).
  useEffect(() => {
    // A raiz leva à ferramenta deste endereço (lib/enderecos.ts); quem
    // veio da TV (?volta=tv) volta para o painel.
    if (!sucesso) return;
    const daTv = new URLSearchParams(window.location.search).get("volta") === "tv";
    window.location.assign(daTv ? "/tv" : "/");
  }, [sucesso]);

  return (
    <MolduraEntrada>
      <Card className="rounded-2xl p-0 shadow-2xl ring-0">
        <CardContent className="px-6 pt-7 pb-2 sm:px-8">
          <h1 className="text-2xl">Entrar</h1>
          <p className="mt-1 text-muted-foreground">
            Use o mesmo login da Prefeitura.
          </p>
        </CardContent>

        <form action={acao} className="px-6 pt-4 pb-8 space-y-5 sm:px-8">
          <div className="space-y-1.5">
            <Label htmlFor="identificador">Usuário, CPF, MASP ou e-mail</Label>
            <Input
              id="identificador"
              name="identificador"
              autoComplete="username"
              required
              placeholder="Ex.: joao.silva"
            />
            <p className="text-sm text-muted-foreground">
              Você pode usar só o <strong>usuário</strong>, a parte do seu
              e-mail antes do <strong>@</strong>.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <Label htmlFor="senha">Senha</Label>
              {RECUPERACAO_SENHA_EMAIL_ATIVA && (
                <Link
                  href="/esqueci-senha"
                  className="text-sm font-semibold text-primary underline underline-offset-4 hover:text-primary/80"
                >
                  Esqueci minha senha
                </Link>
              )}
            </div>
            <CampoSenha
              id="senha"
              name="senha"
              autoComplete="current-password"
              required
            />
          </div>

          {erro && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
            >
              <AlertTriangle className="size-4 shrink-0 mt-0.5" />
              <span>{erro}</span>
            </div>
          )}

          <Button
            type="submit"
            className="w-full"
            size="lg"
            disabled={enviando || sucesso}
          >
            <LogIn />
            {enviando || sucesso ? "Entrando…" : "Entrar"}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            Ainda não tem conta?{" "}
            <Link
              href="/criar-conta"
              className="font-semibold text-primary underline underline-offset-4 hover:text-primary/80"
            >
              Criar conta
            </Link>
          </p>
        </form>
      </Card>
    </MolduraEntrada>
  );
}
