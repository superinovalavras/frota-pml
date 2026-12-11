import type { Metadata } from "next";
import {
  Atkinson_Hyperlegible_Mono,
  Atkinson_Hyperlegible_Next,
  Poppins,
} from "next/font/google";
import "./globals.css";
import { SCRIPT_TEMA } from "@/lib/tema-script";
import { FuncoesProvider } from "@/lib/store/funcoes-context";
import { OrgaosProvider } from "@/lib/store/orgaos-context";
import { SuperintendenciasProvider } from "@/lib/store/superintendencias-context";
import { UsuariosProvider } from "@/lib/store/usuarios-context";
import { PerfilProvider } from "@/lib/perfil-context";
import { AcessoProvider } from "@/lib/store/acesso-context";
import { NotificacoesProvider } from "@/lib/store/notificacoes-context";
import { BrandingProvider } from "@/lib/store/branding-context";
import { SISTEMA } from "@/lib/sistema";

// Guia de identidade da CGA (§05): Poppins nos títulos e botões,
// Atkinson Hyperlegible no texto (I, l e 1 e 0 e O não se confundem).
const atkinson = Atkinson_Hyperlegible_Next({
  variable: "--font-atkinson",
  subsets: ["latin"],
});

const atkinsonMono = Atkinson_Hyperlegible_Mono({
  variable: "--font-atkinson-mono",
  subsets: ["latin"],
});

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: `${SISTEMA.sigla} — ${SISTEMA.nome}`,
  description: `${SISTEMA.descricao} ${SISTEMA.instituicao}.`,
  icons: { icon: "/marca/cga-simbolo.svg" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${atkinson.variable} ${atkinsonMono.variable} ${poppins.variable} h-full antialiased`}
      // O script de tema põe/tira a classe "dark" antes da hidratação.
      suppressHydrationWarning
    >
      <head>
        {/* Aplica o tema salvo antes de pintar (evita piscar branco). */}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body className="min-h-full bg-background text-foreground">
        <BrandingProvider>
          <FuncoesProvider>
            <OrgaosProvider>
              <SuperintendenciasProvider>
                <UsuariosProvider>
                  <PerfilProvider>
                    <AcessoProvider>
                      <NotificacoesProvider>{children}</NotificacoesProvider>
                    </AcessoProvider>
                  </PerfilProvider>
                </UsuariosProvider>
              </SuperintendenciasProvider>
            </OrgaosProvider>
          </FuncoesProvider>
        </BrandingProvider>
      </body>
    </html>
  );
}
