"use client";

import { useState } from "react";
import { UserCog, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useUsuarios } from "@/lib/store/usuarios-context";
import type { UnidadeResponsavel } from "@/lib/mock/types";

export interface AlvoResponsaveis {
  secretariaId: string;
  /** null = a secretaria inteira. */
  superintendenciaId: string | null;
  nome: string;
}

interface Props {
  alvo: AlvoResponsaveis | null;
  responsaveis: UnidadeResponsavel[];
  onAdicionar: (alvo: AlvoResponsaveis, profileId: string) => Promise<void>;
  onRemover: (r: UnidadeResponsavel) => Promise<void>;
  onClose: () => void;
}

/**
 * Responsáveis (gestores) de uma unidade. Quem é responsável gere a unidade e
 * tudo abaixo dela. Só aparecem pessoas lotadas na mesma secretaria.
 */
export function ResponsaveisDialog({
  alvo,
  responsaveis,
  onAdicionar,
  onRemover,
  onClose,
}: Props) {
  const { usuarios, buscarPorId } = useUsuarios();
  const [escolhido, setEscolhido] = useState("");
  const [salvando, setSalvando] = useState(false);

  const daUnidade = alvo
    ? responsaveis.filter(
        (r) =>
          r.secretariaId === alvo.secretariaId &&
          r.superintendenciaId === alvo.superintendenciaId,
      )
    : [];
  const jaSao = new Set(daUnidade.map((r) => r.profileId));
  const candidatos = alvo
    ? usuarios
        .filter((u) => u.secretariaId === alvo.secretariaId && !jaSao.has(u.id))
        .sort((a, b) => a.nome.localeCompare(b.nome))
    : [];

  async function adicionar() {
    if (!alvo || !escolhido) return;
    setSalvando(true);
    try {
      await onAdicionar(alvo, escolhido);
      setEscolhido("");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog
      open={alvo !== null}
      onOpenChange={(o) => {
        if (!o) {
          setEscolhido("");
          onClose();
        }
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Responsáveis</DialogTitle>
          <DialogDescription>
            {alvo?.nome}. Quem for responsável gerencia esta unidade e tudo
            que está abaixo dela.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          {daUnidade.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Ninguém nomeado ainda.
            </p>
          ) : (
            <ul className="space-y-1">
              {daUnidade.map((r) => {
                const u = buscarPorId(r.profileId);
                return (
                  <li
                    key={r.id}
                    className="flex items-center gap-2 rounded-md border px-2 py-1.5"
                  >
                    <UserCog className="size-4 text-primary shrink-0" />
                    <span className="text-sm flex-1 truncate">
                      {u?.nome ?? "Usuário removido"}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 text-destructive hover:text-destructive"
                      aria-label={`Tirar ${u?.nome ?? "responsável"}`}
                      onClick={() => onRemover(r)}
                    >
                      <X className="size-3.5" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex gap-2">
          <Select value={escolhido} onValueChange={setEscolhido}>
            <SelectTrigger className="flex-1">
              <SelectValue placeholder="Escolher pessoa da secretaria..." />
            </SelectTrigger>
            <SelectContent>
              {candidatos.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={adicionar} disabled={!escolhido || salvando}>
            Nomear
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
