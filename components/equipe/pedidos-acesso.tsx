"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirmacao } from "@/components/confirmacao-provider";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { UsuarioForm } from "@/components/admin/usuario-form";
import { formatCpf } from "@/lib/formatters";
import {
  listarPedidosAcesso,
  recusarPedidoAcesso,
  type PedidoAcesso,
} from "@/app/(dashboard)/admin/actions";

/**
 * Contas criadas pela própria pessoa em /criar-conta, esperando liberação
 * (0047). Liberar abre o formulário de sempre já preenchido: quem libera
 * escolhe a unidade e a função, e ao salvar o login é desbloqueado.
 * Some quando não há pedidos.
 */
export function PedidosAcesso() {
  const { buscarPorId: buscarOrgao } = useOrgaos();
  const { confirmar, avisar } = useConfirmacao();
  const [pedidos, setPedidos] = useState<PedidoAcesso[]>([]);
  const [liberando, setLiberando] = useState<PedidoAcesso | null>(null);
  const [recusandoId, setRecusandoId] = useState<string | null>(null);

  const carregar = useCallback(() => {
    listarPedidosAcesso()
      .then(setPedidos)
      .catch((e) => console.warn("Falha ao carregar pedidos de acesso", e));
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function recusar(p: PedidoAcesso) {
    const ok = await confirmar({
      titulo: `Recusar o pedido de "${p.nome}"?`,
      mensagem:
        "A conta criada por essa pessoa é apagada e ela não consegue entrar. Se for engano, ela pode pedir de novo.",
      destrutivo: true,
      rotuloOk: "Recusar",
    });
    if (!ok) return;
    setRecusandoId(p.id);
    const r = await recusarPedidoAcesso(p.id);
    setRecusandoId(null);
    if (!r.ok) await avisar({ titulo: "Não foi possível", mensagem: r.erro });
    carregar();
  }

  if (pedidos.length === 0) return null;

  return (
    <section
      aria-labelledby="titulo-pedidos"
      className="rounded-xl border border-primary/30 bg-primary/5 p-4 shadow-xs"
    >
      <h2 id="titulo-pedidos" className="flex items-center gap-2 text-base font-semibold">
        <UserPlus className="size-4 text-primary" aria-hidden />
        Pedidos de acesso ({pedidos.length})
      </h2>
      <p className="mt-0.5 text-sm text-muted-foreground">
        Pessoas que criaram a própria conta. Confira se trabalham com vocês
        antes de liberar.
      </p>

      <ul className="mt-3 divide-y rounded-lg border bg-card">
        {pedidos.map((p) => (
          <li
            key={p.id}
            className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <p className="font-medium">
                {p.nome} <span className="font-normal text-muted-foreground">· {p.cargo}</span>
              </p>
              <p className="text-sm text-muted-foreground">
                CPF {formatCpf(p.cpf)} · MASP {p.masp}
              </p>
              <p className="truncate text-sm text-muted-foreground">
                {p.email}
                {p.telefone ? ` · ${p.telefone}` : ""}
              </p>
              <p className="text-sm text-muted-foreground">
                {(p.secretariaId && buscarOrgao(p.secretariaId)?.nome) ||
                  "Secretaria não informada"}
                {" · "}
                pediu em {new Date(p.criadoEm).toLocaleDateString("pt-BR")}
              </p>
              {p.mensagem && (
                <p className="mt-1 text-sm">&ldquo;{p.mensagem}&rdquo;</p>
              )}
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={recusandoId === p.id}
                onClick={() => recusar(p)}
              >
                <X className="size-4" />
                Recusar
              </Button>
              <Button size="sm" onClick={() => setLiberando(p)}>
                <Check className="size-4" />
                Liberar
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <UsuarioForm
        aberto={liberando !== null}
        usuario={null}
        inicial={liberando ?? undefined}
        onClose={() => {
          setLiberando(null);
          carregar();
        }}
      />
    </section>
  );
}
