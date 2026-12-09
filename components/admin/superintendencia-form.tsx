"use client";

import { useState } from "react";
import { useAoMudar } from "@/lib/use-ao-mudar";
import { AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { useAcesso } from "@/lib/store/acesso-context";
import { useSuperintendencias } from "@/lib/store/superintendencias-context";
import type { Superintendencia, TipoSubdivisao } from "@/lib/mock/types";
import {
  ROTULO_TIPO_SUBDIVISAO,
  emOrdemDeArvore,
  idsDoGalho,
} from "@/lib/unidades";

const RAIZ = "__secretaria__";

interface Props {
  aberto: boolean;
  superintendencia: Superintendencia | null;
  /** Órgão pré-selecionado ao criar uma nova (a partir do grupo do órgão). */
  secretariaInicialId?: string;
  /** Subdivisão de cima pré-selecionada ao criar ("Adicionar abaixo"). */
  parentInicialId?: string | null;
  onClose: () => void;
}

export function SuperintendenciaForm({
  aberto,
  superintendencia,
  secretariaInicialId,
  parentInicialId,
  onClose,
}: Props) {
  const { orgaos: todosOrgaos } = useOrgaos();
  const acesso = useAcesso();
  // Gestor: só as secretarias e os pontos da árvore que ele gere (a RLS
  // exige gerir a unidade de cima para criar ou mover).
  const orgaos = acesso.ehMaster
    ? todosOrgaos
    : todosOrgaos.filter(
        (o) =>
          acesso.pode("nucleo.unidades_editar", o.id, null) ||
          acesso.dados.superintendencias.some(
            (x) => x.secretariaId === o.id && acesso.pode("nucleo.unidades_editar", o.id, x.id),
          ),
      );
  const { salvar, superintendencias } = useSuperintendencias();
  const editando = superintendencia !== null;

  const [nome, setNome] = useState("");
  const [sigla, setSigla] = useState("");
  const [secretariaId, setSecretariaId] = useState("");
  const [parentId, setParentId] = useState<string>(RAIZ);
  const [tipo, setTipo] = useState<TipoSubdivisao>("superintendencia");
  const [erro, setErro] = useState<string | null>(null);

  useAoMudar([aberto, superintendencia, secretariaInicialId, parentInicialId, orgaos], () => {
    if (!aberto) return;
    if (superintendencia) {
      setNome(superintendencia.nome);
      setSigla(superintendencia.sigla);
      setSecretariaId(superintendencia.secretariaId);
      setParentId(superintendencia.parentId ?? RAIZ);
      setTipo(superintendencia.tipo);
    } else {
      setNome("");
      setSigla("");
      setSecretariaId(secretariaInicialId ?? orgaos[0]?.id ?? "");
      setParentId(parentInicialId ?? RAIZ);
      setTipo("superintendencia");
    }
    setErro(null);
  });

  // Onde ela pode ficar: qualquer subdivisão da mesma secretaria, menos ela
  // mesma e as que estão abaixo dela (evita ciclo).
  const proibidas = superintendencia
    ? idsDoGalho(superintendencias, superintendencia.id)
    : new Set<string>();
  const opcoesAcima = emOrdemDeArvore(superintendencias, secretariaId).filter(
    ({ s }) =>
      !proibidas.has(s.id) && acesso.pode("nucleo.unidades_editar", secretariaId, s.id),
  );
  const podeRaiz = acesso.pode("nucleo.unidades_editar", secretariaId, null);

  function aoSalvar() {
    setErro(null);
    const nomeLimpo = nome.trim();
    const siglaLimpa = sigla.trim().toUpperCase();
    if (!nomeLimpo) {
      setErro("Informe o nome da subdivisão.");
      return;
    }
    if (!siglaLimpa) {
      setErro("Informe a sigla.");
      return;
    }
    if (!secretariaId) {
      setErro("Selecione o órgão ao qual ela pertence.");
      return;
    }
    // Sigla única dentro do mesmo órgão.
    const conflito = superintendencias.find(
      (s) =>
        s.id !== superintendencia?.id &&
        s.secretariaId === secretariaId &&
        s.sigla.toUpperCase() === siglaLimpa,
    );
    if (conflito) {
      setErro(`Já existe uma subdivisão "${siglaLimpa}" neste órgão.`);
      return;
    }
    salvar({
      id:
        superintendencia?.id ??
        `sup-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      nome: nomeLimpo,
      sigla: siglaLimpa,
      secretariaId,
      parentId: parentId === RAIZ ? null : parentId,
      tipo,
    });
    onClose();
  }

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editando ? "Editar subdivisão" : "Nova subdivisão"}
          </DialogTitle>
          <DialogDescription>
            Subdivisão de um órgão da prefeitura.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>
              Órgão <span className="text-destructive">*</span>
            </Label>
            <Select
              value={secretariaId}
              onValueChange={(v) => {
                setSecretariaId(v);
                setParentId(RAIZ);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Selecionar órgão..." />
              </SelectTrigger>
              <SelectContent>
                {orgaos.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.sigla} — {o.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Fica abaixo de</Label>
            <Select value={parentId} onValueChange={setParentId}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {podeRaiz && (
                  <SelectItem value={RAIZ}>Direto abaixo do secretário</SelectItem>
                )}
                {opcoesAcima.map(({ s, nivel }) => (
                  <SelectItem key={s.id} value={s.id}>
                    {/* recuo com espaço não separável, mostra o nível */}
                    {"   ".repeat(nivel)}
                    {s.sigla} — {s.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Tipo</Label>
            <Select
              value={tipo}
              onValueChange={(v) => setTipo(v as TipoSubdivisao)}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(ROTULO_TIPO_SUBDIVISAO) as TipoSubdivisao[]).map(
                  (t) => (
                    <SelectItem key={t} value={t}>
                      {ROTULO_TIPO_SUBDIVISAO[t]}
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="sf-nome">Nome</Label>
            <Input
              id="sf-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Superintendência de Trânsito"
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sf-sigla">Sigla</Label>
            <Input
              id="sf-sigla"
              value={sigla}
              onChange={(e) => setSigla(e.target.value.toUpperCase())}
              placeholder="Ex.: SUTRAN"
              maxLength={12}
              className="uppercase"
            />
          </div>
        </div>

        {erro && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
            <AlertTriangle className="size-4 text-destructive shrink-0 mt-0.5" />
            <p className="text-destructive">{erro}</p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={aoSalvar}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
