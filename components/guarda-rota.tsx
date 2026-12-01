"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { ShieldAlert } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { usePerfil } from "@/lib/perfil-context";
import { useAcesso } from "@/lib/store/acesso-context";
import { navItemDaRota, rotaInicialParaPerfil } from "@/lib/navigation";

/**
 * Bloqueia rotas que a pessoa não pode abrir (mesma regra do menu, pelo
 * acesso: árvore de unidades, frota geral, Master). Mostra um aviso e volta
 * para a rota inicial. A sidebar já esconde os links — isto previne acesso
 * por URL direta. Quem decide de verdade é a RLS do banco.
 */
export function GuardaRota({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { usuario } = usePerfil();
  const acesso = useAcesso();

  const item = navItemDaRota(pathname);
  // Enquanto responsáveis/permissões não chegaram, não decide (evita
  // expulsar um gestor da Equipe por um instante de carregamento).
  const aguardando = !!item?.dependeDoAcesso && !acesso.pronto;

  // Rotas fora do menu (ex.: /perfil) ficam liberadas.
  const permitido =
    !item ||
    aguardando ||
    item.pode({
      perfil: usuario.perfil,
      ehMaster: acesso.ehMaster,
      frotaGeral: acesso.frotaGeral,
      ehResponsavel: acesso.ehResponsavel,
      temAlguma: acesso.temAlguma,
      temAvulsa: acesso.temAvulsa,
      comunicados: acesso.comunicados,
    });
  const casa = rotaInicialParaPerfil(usuario.perfil);

  // Quando o bloqueio é só o "pouso" na rota inicial genérica (/reservas) de
  // um perfil cuja casa é outra (portaria), redireciona sem o aviso.
  const souRedirecionadoDaLanding =
    pathname === "/reservas" && casa !== "/reservas";

  useEffect(() => {
    if (!permitido) {
      const t = setTimeout(
        () => router.replace(casa),
        souRedirecionadoDaLanding ? 0 : 1200,
      );
      return () => clearTimeout(t);
    }
  }, [permitido, router, casa, souRedirecionadoDaLanding]);

  if (aguardando) return null;
  if (!permitido && souRedirecionadoDaLanding) return null;

  if (!permitido) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="flex items-center gap-4 py-10">
            <ShieldAlert className="size-8 text-destructive shrink-0" />
            <div>
              <p className="font-medium">Acesso restrito</p>
              <p className="text-sm text-muted-foreground">
                Esta área não está disponível para o seu acesso.
                Redirecionando…
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
