"use client";

import { useMemo, useState } from "react";
import { Plus, X, User, UserPlus, Search, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useUsuarios } from "@/lib/store/usuarios-context";
import { useOrgaos } from "@/lib/store/orgaos-context";
import type { Passageiro } from "@/lib/mock/types";

interface Props {
  passageiros: Passageiro[];
  setPassageiros: (p: Passageiro[]) => void;
  /** IDs de usuários a esconder do dropdown (ex.: solicitante, motorista) */
  excluirIds: string[];
}

/** Normaliza para busca: sem acentos, minúsculo. */
function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export function PassageirosSection({
  passageiros,
  setPassageiros,
  excluirIds,
}: Props) {
  const { usuarios, buscarPorId: buscarUsuario } = useUsuarios();
  const { buscarPorId: buscarOrgao } = useOrgaos();

  const [convidadoAberto, setConvidadoAberto] = useState(false);
  const [convidadoNome, setConvidadoNome] = useState("");
  const [convidadoMotivo, setConvidadoMotivo] = useState("");
  const [filtro, setFiltro] = useState("");

  const idsAdicionados = new Set(
    passageiros
      .filter((p) => p.tipo === "usuario")
      .map((p) => (p.tipo === "usuario" ? p.usuarioId : "")),
  );
  const disponiveis = usuarios
    .filter((u) => !idsAdicionados.has(u.id) && !excluirIds.includes(u.id))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  // Resultados da busca (nome, cargo ou sigla do órgão), sem acento. Limita a
  // 50 para não renderizar listas enormes.
  const filtrados = useMemo(() => {
    const termo = normalizar(filtro.trim());
    if (!termo) return [];
    return disponiveis
      .filter((u) => {
        const orgao = buscarOrgao(u.secretariaId);
        const alvo = normalizar(
          `${u.nome} ${u.cargo ?? ""} ${orgao?.sigla ?? ""}`,
        );
        return alvo.includes(termo);
      })
      .slice(0, 50);
    // buscarOrgao é estável; depende de filtro/disponíveis.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtro, disponiveis]);

  function adicionarUsuario(id: string) {
    setPassageiros([...passageiros, { tipo: "usuario", usuarioId: id }]);
    setFiltro("");
  }

  function adicionarConvidado() {
    const nome = convidadoNome.trim();
    if (!nome) return;
    setPassageiros([
      ...passageiros,
      {
        tipo: "convidado",
        nome,
        motivo: convidadoMotivo.trim() || undefined,
      },
    ]);
    setConvidadoNome("");
    setConvidadoMotivo("");
    setConvidadoAberto(false);
  }

  function remover(idx: number) {
    setPassageiros(passageiros.filter((_, i) => i !== idx));
  }

  const totalUsuarios = passageiros.filter((p) => p.tipo === "usuario").length;
  const totalConvidados = passageiros.filter(
    (p) => p.tipo === "convidado",
  ).length;

  return (
    <div className="md:col-span-2 space-y-3 rounded-md border p-3 bg-muted/20">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <Label className="text-sm">Passageiros da viagem</Label>
          <p className="text-xs text-muted-foreground">
            {passageiros.length === 0
              ? "Ninguém adicionado ainda."
              : `${passageiros.length} passageiro${passageiros.length === 1 ? "" : "s"}` +
                (totalConvidados > 0
                  ? ` (${totalUsuarios} servidor${totalUsuarios === 1 ? "" : "es"}, ${totalConvidados} convidado${totalConvidados === 1 ? "" : "s"})`
                  : "")}
          </p>
        </div>
        {totalUsuarios > 0 && (
          <p className="text-xs text-muted-foreground flex items-center gap-1">
            <Bell className="size-3.5" aria-hidden />
            Quem é servidor recebe um aviso no sino do sistema
          </p>
        )}
      </div>

      {passageiros.length > 0 && (
        <ul className="space-y-1.5">
          {passageiros.map((p, idx) => {
            if (p.tipo === "usuario") {
              const u = buscarUsuario(p.usuarioId);
              const orgao = u ? buscarOrgao(u.secretariaId) : null;
              const iniciais = (u?.nome || "?")
                .split(" ")
                .filter(Boolean)
                .slice(0, 2)
                .map((n) => n[0])
                .join("")
                .toUpperCase();
              return (
                <li
                  key={`u-${idx}`}
                  className="flex items-center gap-2 rounded-md bg-background px-2 py-1.5 border"
                >
                  <Avatar className="size-7">
                    <AvatarFallback className="bg-primary/10 text-primary text-[11px] font-semibold">
                      {iniciais}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">
                      {u?.nome ?? "Usuário removido"}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {u?.cargo || u?.email || "—"}
                      {orgao ? ` · ${orgao.sigla}` : ""}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => remover(idx)}
                    aria-label={`Tirar ${u?.nome ?? "passageiro"} da viagem`}
                  >
                    <X className="size-4" />
                  </Button>
                </li>
              );
            }
            return (
              <li
                key={`c-${idx}`}
                className="flex items-center gap-2 rounded-md bg-background px-2 py-1.5 border border-dashed"
              >
                <div className="size-7 rounded-full bg-secondary text-secondary-foreground flex items-center justify-center shrink-0">
                  <UserPlus className="size-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate flex items-center gap-2">
                    {p.nome}
                    <Badge variant="outline" className="text-xs">
                      Convidado
                    </Badge>
                  </p>
                  {p.motivo && (
                    <p className="text-xs text-muted-foreground truncate">
                      {p.motivo}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => remover(idx)}
                  aria-label={`Tirar ${p.nome} da viagem`}
                >
                  <X className="size-4" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="space-y-2">
        <div className="flex flex-wrap gap-2 items-end">
          <div className="flex-1 min-w-[200px]">
            <Label htmlFor="af-passageiro-busca" className="text-sm text-muted-foreground">
              Adicionar servidor
            </Label>
            <div className="relative">
              <Search className="size-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <Input
                id="af-passageiro-busca"
                value={filtro}
                onChange={(e) => setFiltro(e.target.value)}
                disabled={disponiveis.length === 0}
                placeholder={
                  disponiveis.length === 0
                    ? "Todos já adicionados"
                    : "Digite um nome para buscar…"
                }
                className="pl-8"
              />
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => setConvidadoAberto((v) => !v)}
          >
            <Plus className="size-4" />
            Convidado externo
          </Button>
        </div>

        {filtro.trim() !== "" && (
          <div className="rounded-md border bg-background max-h-56 overflow-y-auto divide-y">
            {filtrados.length === 0 ? (
              <p className="px-3 py-3 text-sm text-muted-foreground">
                Ninguém encontrado para “{filtro.trim()}”.
              </p>
            ) : (
              filtrados.map((u) => {
                const orgao = buscarOrgao(u.secretariaId);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => adicionarUsuario(u.id)}
                    className="w-full flex items-center gap-2 px-2.5 py-2 text-left hover:bg-muted/60 transition-colors"
                  >
                    <User className="size-3.5 text-muted-foreground shrink-0" />
                    <span className="flex flex-col items-start min-w-0 flex-1">
                      <span className="text-sm truncate">{u.nome}</span>
                      <span className="text-xs text-muted-foreground truncate">
                        {u.cargo || "—"}
                        {orgao ? ` · ${orgao.sigla}` : ""}
                      </span>
                    </span>
                    <Plus className="size-4 text-primary shrink-0" />
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {convidadoAberto && (
        <div className="rounded-md border bg-background p-3 space-y-2">
          <p className="text-xs text-muted-foreground">
            Pessoa de fora do sistema (visitante, fornecedor, etc.). Não receberá
            email.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <Label htmlFor="conv-nome" className="text-xs">
                Nome
              </Label>
              <Input
                id="conv-nome"
                value={convidadoNome}
                onChange={(e) => setConvidadoNome(e.target.value)}
                placeholder="Nome completo"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    adicionarConvidado();
                  }
                }}
              />
            </div>
            <div>
              <Label htmlFor="conv-motivo" className="text-xs">
                Motivo / vínculo (opcional)
              </Label>
              <Input
                id="conv-motivo"
                value={convidadoMotivo}
                onChange={(e) => setConvidadoMotivo(e.target.value)}
                placeholder="Ex.: visita técnica, fiscalização externa"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setConvidadoAberto(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={adicionarConvidado}
              disabled={!convidadoNome.trim()}
            >
              Adicionar
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
