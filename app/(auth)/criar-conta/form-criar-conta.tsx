"use client";

import Link from "next/link";
import { startTransition, useActionState } from "react";
import { AlertTriangle, CheckCircle2, UserPlus } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CampoSenha } from "@/components/campo-senha";
import { MolduraEntrada } from "@/components/moldura-entrada";
import { criarConta, type EstadoCriarConta } from "./actions";

const classeSelect =
  "h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-10 sm:text-[0.9375rem] dark:bg-input/30";

export function FormCriarConta({
  secretarias,
}: {
  secretarias: { id: string; nome: string }[];
}) {
  const [estado, acao, enviando] = useActionState<EstadoCriarConta, FormData>(
    criarConta,
    null,
  );
  const erro = estado && "erro" in estado ? estado.erro : null;


  if (estado && "ok" in estado) {
    return (
      <MolduraEntrada>
        <Card className="rounded-2xl p-0 shadow-2xl ring-0">
          <CardContent className="px-6 py-8 sm:px-8 space-y-4">
            <CheckCircle2 className="size-10 text-primary" aria-hidden />
            <h1 className="text-2xl">Pedido enviado</h1>
            <p className="text-muted-foreground">
              Sua conta foi criada e está esperando liberação. Quando quem
              cuida da sua equipe liberar, é só entrar com o seu e-mail e a
              senha que você escolheu.
            </p>
            <Button asChild variant="outline" className="w-full" size="lg">
              <Link href="/login">Voltar para o login</Link>
            </Button>
          </CardContent>
        </Card>
      </MolduraEntrada>
    );
  }

  return (
    <MolduraEntrada>
      <Card className="rounded-2xl p-0 shadow-2xl ring-0">
        <CardContent className="px-6 pt-7 pb-2 sm:px-8">
          <h1 className="text-2xl">Criar conta</h1>
          <p className="mt-1 text-muted-foreground">
            Sua conta só funciona depois que alguém da sua secretaria liberar.
          </p>
        </CardContent>

        <form
          // Envio manual: com action={...} o React limpa o formulário depois
          // de cada envio, e no erro a pessoa perderia tudo o que digitou.
          onSubmit={(e) => {
            e.preventDefault();
            const dados = new FormData(e.currentTarget);
            startTransition(() => acao(dados));
          }}
          className="px-6 pt-4 pb-8 space-y-5 sm:px-8">
          {/* Isca para robôs: escondida de quem usa a página. */}
          <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
            <label>
              Site
              <input name="site" tabIndex={-1} autoComplete="off" />
            </label>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="nome">Nome completo</Label>
            <Input id="nome" name="nome" autoComplete="name" required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
            />
            <p className="text-sm text-muted-foreground">
              É com ele que você vai entrar.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cpf">CPF</Label>
              <Input
                id="cpf"
                name="cpf"
                inputMode="numeric"
                placeholder="000.000.000-00"
                maxLength={14}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="masp">MASP</Label>
              <Input id="masp" name="masp" inputMode="numeric" maxLength={20} required />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cargo">Cargo</Label>
            <Input
              id="cargo"
              name="cargo"
              autoComplete="organization-title"
              maxLength={100}
              placeholder="Ex.: Assistente Administrativo"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="telefone">Telefone (opcional)</Label>
            <Input id="telefone" name="telefone" type="tel" autoComplete="tel" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="secretaria">Secretaria onde você trabalha</Label>
            <select
              id="secretaria"
              name="secretaria"
              required
              defaultValue=""
              className={classeSelect}
            >
              <option value="" disabled>
                Escolha…
              </option>
              {secretarias.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mensagem">Setor (opcional)</Label>
            <Textarea
              id="mensagem"
              name="mensagem"
             
              rows={2}
              maxLength={500}
              placeholder="Onde você trabalha dentro da secretaria"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="senha">Senha</Label>
            <CampoSenha
              id="senha"
              name="senha"
              autoComplete="new-password"
              minLength={6}
              required
            />
            <p className="text-sm text-muted-foreground">
              Pelo menos 6 caracteres.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirmar">Repita a senha</Label>
            <CampoSenha
              id="confirmar"
              name="confirmar"
              autoComplete="new-password"
              minLength={6}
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

          <Button type="submit" className="w-full" size="lg" disabled={enviando}>
            <UserPlus />
            {enviando ? "Enviando…" : "Criar conta"}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            Já tem conta?{" "}
            <Link
              href="/login"
              className="font-semibold text-primary underline underline-offset-4 hover:text-primary/80"
            >
              Entrar
            </Link>
          </p>
        </form>
      </Card>
    </MolduraEntrada>
  );
}
