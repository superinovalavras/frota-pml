import { Sidebar, SidebarMobileProvider } from "@/components/sidebar";
import { Topbar } from "@/components/topbar";
import { AvisoPonto } from "@/components/ponto/aviso-ponto";
import { VeiculosProvider } from "@/lib/store/veiculos-context";
import { AgendamentosProvider } from "@/lib/store/agendamentos-context";
import { ConfirmacaoProvider } from "@/components/confirmacao-provider";
import { GuardaRota } from "@/components/guarda-rota";
import { GateCarregando } from "@/components/gate-carregando";
import { Notificacoes } from "@/components/notificacoes";
import { ComunicadosProvider } from "@/lib/store/comunicados-context";
import { ComunicadoModal } from "@/components/comunicados/comunicado-modal";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <VeiculosProvider>
      <AgendamentosProvider>
        <ConfirmacaoProvider>
          <SidebarMobileProvider>
           <ComunicadosProvider>
            <GateCarregando>
              {/* Guia da CGA §07: topo azul na largura toda, menu à esquerda. */}
              <div className="flex h-screen w-screen flex-col overflow-hidden">
                <Topbar />
                <div className="flex flex-1 overflow-hidden">
                  <Sidebar />
                  <div className="flex-1 flex flex-col overflow-hidden">
                    <AvisoPonto />
                    <main className="flex-1 overflow-auto">
                      <GuardaRota>{children}</GuardaRota>
                    </main>
                  </div>
                </div>
              </div>
              <Notificacoes />
              <ComunicadoModal />
            </GateCarregando>
           </ComunicadosProvider>
          </SidebarMobileProvider>
        </ConfirmacaoProvider>
      </AgendamentosProvider>
    </VeiculosProvider>
  );
}
