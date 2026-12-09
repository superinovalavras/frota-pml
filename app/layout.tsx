import type { Metadata } from "next";
import { Outfit, Geist_Mono } from "next/font/google";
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

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: `${SISTEMA.sigla} — ${SISTEMA.nome}`,
  description: `${SISTEMA.descricao} ${SISTEMA.instituicao}.`,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${outfit.variable} ${geistMono.variable} h-full antialiased`}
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
