import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "./types";
import { precisaTrocarSenha } from "@/lib/auth/marca-senha";
import { dominioDoCookie, entradaDoEndereco } from "@/lib/enderecos";

/** Rotas que funcionam sem sessão (o resto vai para /login). */
const ROTAS_PUBLICAS = ["/login", "/esqueci-senha", "/criar-conta"];

/**
 * Renova a sessão do Supabase a cada requisição e exige login: sem sessão,
 * qualquer rota protegida redireciona para /login.
 *
 * Públicas: /login, /esqueci-senha, /criar-conta, /auth/* e /api/*.
 *   - /auth/confirm recebe o link de recuperação e é quem CRIA a sessão —
 *     se exigisse sessão, o link nunca funcionaria;
 *   - /api/* faz a própria autorização e responde JSON, então não pode ser
 *     redirecionada.
 * /nova-senha fica PROTEGIDA de propósito: só se chega nela depois que o
 * /auth/confirm validou o token e abriu a sessão.
 */
export async function atualizarSessao(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;

  const host = request.headers.get("host");
  const supabase = createServerClient<Database>(url, key, {
    cookieOptions: { domain: dominioDoCookie(host) },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // Importante: chamar getUser() — força a renovação do token se necessário.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Exige login: sem sessão, redireciona rotas protegidas para /login.
  const path = request.nextUrl.pathname;
  const ehPublico =
    ROTAS_PUBLICAS.includes(path) ||
    path.startsWith("/auth/") ||
    path.startsWith("/api");
  if (!user && !ehPublico) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/login";
    // A TV volta sozinha para o painel depois do login.
    destino.search = path === "/tv" ? "?volta=tv" : "";
    return redirecionarComCookies(destino, response);
  }

  // Senha provisória (cadastro, reset ou a antiga 123456): só entra no
  // sistema depois de criar a própria senha em /nova-senha.
  if (user && precisaTrocarSenha(user) && path !== "/nova-senha") {
    if (path.startsWith("/api")) {
      return NextResponse.json(
        { erro: "Crie a sua senha antes de continuar." },
        { status: 403 },
      );
    }
    if (!path.startsWith("/auth/")) {
      const destino = request.nextUrl.clone();
      destino.pathname = "/nova-senha";
      destino.search = "";
      return redirecionarComCookies(destino, response);
    }
  }

  // Raiz: cada endereço leva à sua ferramenta (ponto.cga… → Ponto,
  // cga… → Início, o resto → Frota). Ver lib/enderecos.ts.
  if (path === "/") {
    const destino = request.nextUrl.clone();
    destino.pathname = entradaDoEndereco(host);
    return redirecionarComCookies(destino, response);
  }

  return response;
}

/** Redireciona sem perder os cookies da sessão renovada nesta requisição. */
function redirecionarComCookies(destino: URL, base: NextResponse) {
  const r = NextResponse.redirect(destino);
  for (const c of base.cookies.getAll()) r.cookies.set(c);
  return r;
}
