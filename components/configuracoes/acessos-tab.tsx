"use client";

import { useMemo, useState } from "react";
import { Search, Shield, Truck } from "lucide-react";
import { useConfirmacao } from "@/components/confirmacao-provider";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useUsuarios } from "@/lib/store/usuarios-context";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { usePerfil } from "@/lib/perfil-context";
import { useAcesso } from "@/lib/store/acesso-context";
import { definirFrotaGeral } from "@/lib/data/frota";
import { definirMaster } from "@/app/(dashboard)/admin/actions";
import type { Usuario } from "@/lib/mock/types";

/**
 * Acessos especiais, que só o Master concede: Master (tudo) e "Gestão da
 * frota geral" (veículos de todas as secretarias). O resto do acesso vem da
 * árvore de unidades (responsáveis, em Unidades).
 */
export function AcessosTab() {
  const { usuarios, recarregar } = useUsuarios();
  const { buscarPorId: buscarOrgao } = useOrgaos();
  const { usuario: usuarioAtual } = usePerfil();
  const { confirmar, avisar } = useConfirmacao();
  const acesso = useAcesso();
  const [busca, setBusca] = useState("");
  const [alterandoId, setAlterandoId] = useState<string | null>(null);

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const especial = (u: Usuario) =>
      u.perfil === "master" || acesso.dados.frotaGeral.has(u.id);
    return usuarios
      .filter(
        (u) =>
          !termo ||
          [u.nome, u.email, u.cargo].some((v) =>
            (v ?? "").toLowerCase().includes(termo),
          ),
      )
      .sort((a, b) => {
        // Quem já tem acesso especial aparece primeiro.
        if (especial(a) !== especial(b)) return especial(a) ? -1 : 1;
        return a.nome.localeCompare(b.nome, "pt-BR");
      });
  }, [usuarios, busca, acesso.dados.frotaGeral]);

  async function alternarMaster(u: Usuario, valor: boolean) {
    if (!valor && u.id === usuarioAtual.id) {
      await avisar({
        titulo: "Não permitido",
        mensagem: "Você não pode remover o seu próprio acesso Master.",
      });
      return;
    }
    const ok = await confirmar({
      titulo: valor
        ? `Tornar "${u.nome}" Master?`
        : `Remover acesso Master de "${u.nome}"?`,
      mensagem: valor
        ? "A pessoa passa a ter acesso total ao sistema (todos os órgãos, pessoas, veículos e configurações). A função/cargo atual é mantida."
        : "A pessoa perde o acesso de Master e fica só com o que a árvore de unidades lhe dá.",
      destrutivo: !valor,
      rotuloOk: valor ? "Tornar Master" : "Remover acesso",
    });
    if (!ok) return;
    setAlterandoId(u.id);
    try {
      const r = await definirMaster(u.id, valor);
      if (!r.ok) {
        await avisar({ titulo: "Não foi possível", mensagem: r.erro });
        return;
      }
      await recarregar();
    } catch {
      await avisar({
        titulo: "Falha",
        mensagem: "Não foi possível alterar o acesso. Tente novamente.",
      });
    } finally {
      setAlterandoId(null);
    }
  }

  async function alternarFrotaGeral(u: Usuario, valor: boolean) {
    const ok = await confirmar({
      titulo: valor
        ? `Dar "Gestão da frota geral" a "${u.nome}"?`
        : `Remover "Gestão da frota geral" de "${u.nome}"?`,
      mensagem: valor
        ? "A pessoa passa a ver e gerir os veículos de todas as secretarias: cadastro, compartilhamento, manutenção, reservas, relatórios e o painel da portaria. Não ganha acesso a pessoas nem às configurações."
        : "A pessoa volta a gerir só os veículos das unidades pelas quais é responsável.",
      destrutivo: !valor,
      rotuloOk: valor ? "Dar permissão" : "Remover permissão",
    });
    if (!ok) return;
    setAlterandoId(u.id);
    try {
      await definirFrotaGeral(u.id, valor);
      acesso.recarregar();
    } catch {
      await avisar({
        titulo: "Falha",
        mensagem: "Não foi possível alterar a permissão. Tente novamente.",
      });
    } finally {
      setAlterandoId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-lg font-semibold">Acessos especiais</h2>
          <p className="text-sm text-muted-foreground max-w-2xl">
            <strong>Master</strong> vê e edita tudo.{" "}
            <strong>Frota geral</strong> (Transporte) vê e gere os veículos de
            todas as secretarias, sem acesso a pessoas. O acesso de gestor vem
            dos responsáveis de cada unidade, em Unidades.
          </p>
        </div>
        <div className="relative">
          <Search className="size-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar pessoa…"
            className="pl-8 w-[240px]"
          />
        </div>
      </div>

      <Card className="p-0 overflow-hidden">
        {lista.length === 0 ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            Ninguém encontrado.
          </div>
        ) : (
          <ul className="divide-y">
            {lista.map((u) => {
              const orgao = buscarOrgao(u.secretariaId);
              const master = u.perfil === "master";
              const frota = acesso.dados.frotaGeral.has(u.id);
              const iniciais = u.nome
                .split(" ")
                .filter(Boolean)
                .slice(0, 2)
                .map((n) => n[0])
                .join("")
                .toUpperCase();
              return (
                <li
                  key={u.id}
                  className="flex items-center gap-3 p-3 flex-wrap sm:flex-nowrap"
                >
                  <Avatar className="size-9">
                    {u.fotoUrl && <AvatarImage src={u.fotoUrl} alt={u.nome} />}
                    <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                      {iniciais || "?"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{u.nome}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {u.cargo || "—"}
                      {orgao ? ` · ${orgao.sigla}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <label
                      className="flex items-center gap-2 select-none"
                      title="Ver e gerir os veículos de todas as secretarias"
                    >
                      <Truck
                        className={
                          frota
                            ? "size-4 text-primary"
                            : "size-4 text-muted-foreground"
                        }
                      />
                      <span className="text-xs text-muted-foreground">
                        Frota geral
                      </span>
                      <Switch
                        checked={frota}
                        disabled={alterandoId === u.id}
                        onCheckedChange={(v) => alternarFrotaGeral(u, v)}
                        aria-label={`Gestão da frota geral de ${u.nome}`}
                      />
                    </label>
                    <label
                      className="flex items-center gap-2 select-none"
                      title={
                        u.id === usuarioAtual.id
                          ? "Você não pode remover o próprio acesso Master"
                          : "Conceder/remover acesso Master"
                      }
                    >
                      <Shield
                        className={
                          master
                            ? "size-4 text-primary"
                            : "size-4 text-muted-foreground"
                        }
                      />
                      <span className="text-xs text-muted-foreground">
                        Master
                      </span>
                      <Switch
                        checked={master}
                        disabled={
                          alterandoId === u.id ||
                          (master && u.id === usuarioAtual.id)
                        }
                        onCheckedChange={(v) => alternarMaster(u, v)}
                        aria-label={`Acesso Master de ${u.nome}`}
                      />
                    </label>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
