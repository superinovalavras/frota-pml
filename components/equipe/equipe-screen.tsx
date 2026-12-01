"use client";

import { useMemo, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Car,
  Shield,
  IdCard,
  KeyRound,
  Truck,
  Network,
} from "lucide-react";
import { temCnhValida } from "@/lib/agendamento-utils";
import { useConfirmacao } from "@/components/confirmacao-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useUsuarios } from "@/lib/store/usuarios-context";
import { useFuncoes } from "@/lib/store/funcoes-context";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { useSuperintendencias } from "@/lib/store/superintendencias-context";
import { useAcesso } from "@/lib/store/acesso-context";
import { UsuarioForm } from "@/components/admin/usuario-form";
import { resetarSenhaUsuario } from "@/app/(dashboard)/admin/actions";
import { USUARIO_MASTER_ID } from "@/lib/mock/usuarios";
import { chaveUnidade, opcoesDeUnidade } from "@/lib/unidades";
import type { Usuario } from "@/lib/mock/types";

const TODAS = "_todas";

/**
 * Equipe: as pessoas do galho de quem está logado (a unidade pela qual é
 * responsável e tudo abaixo). O Master vê todo mundo. Gestor não mexe em
 * Master nem em quem tem a frota geral — esses ficam só para consulta.
 */
export function EquipeScreen() {
  const { usuarios, remover } = useUsuarios();
  const { buscarPorId: buscarFuncao } = useFuncoes();
  const { orgaos, buscarPorId: buscarOrgao } = useOrgaos();
  const { superintendencias, buscarPorId: buscarSub } = useSuperintendencias();
  const { confirmar, avisar } = useConfirmacao();
  const acesso = useAcesso();
  const [editando, setEditando] = useState<Usuario | null>(null);
  const [criando, setCriando] = useState(false);
  const [busca, setBusca] = useState("");
  const [unidade, setUnidade] = useState(TODAS);
  const [resetandoId, setResetandoId] = useState<string | null>(null);

  const doGalho = useMemo(
    () =>
      acesso.ehMaster
        ? usuarios
        : usuarios.filter((u) =>
            acesso.gereUnidade(u.secretariaId, u.superintendenciaId),
          ),
    [usuarios, acesso],
  );

  const opcoesUnidade = useMemo(
    () => opcoesDeUnidade(orgaos, superintendencias, acesso.gereUnidade),
    [orgaos, superintendencias, acesso],
  );

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return doGalho
      .filter(
        (u) =>
          unidade === TODAS ||
          chaveUnidade(u.secretariaId, u.superintendenciaId) === unidade,
      )
      .filter(
        (u) =>
          !termo ||
          [u.nome, u.cpf, u.masp, u.email, u.cargo].some((v) =>
            (v ?? "").toLowerCase().includes(termo),
          ),
      )
      .sort((a, b) => {
        if (a.hierarquia !== b.hierarquia) return a.hierarquia - b.hierarquia;
        return a.nome.localeCompare(b.nome, "pt-BR");
      });
  }, [doGalho, busca, unidade]);

  /** Gestor (não Master) só consulta Master e quem tem a frota geral. */
  function protegido(u: Usuario): boolean {
    if (acesso.ehMaster) return false;
    return u.perfil === "master" || acesso.dados.frotaGeral.has(u.id);
  }

  async function tentarRemover(u: Usuario) {
    if (u.id === USUARIO_MASTER_ID) {
      await avisar({
        titulo: "Não é possível excluir",
        mensagem: "O usuário Master não pode ser removido.",
      });
      return;
    }
    const ok = await confirmar({
      titulo: `Excluir "${u.nome}"?`,
      mensagem:
        "O cadastro deste usuário será removido. Reservas em andamento que o referenciam ficarão sem solicitante/motorista.",
      destrutivo: true,
      rotuloOk: "Excluir",
    });
    if (ok) remover(u.id);
  }

  /** Plano B do "Esqueci minha senha", para quem não abre o próprio e-mail. */
  async function resetarSenha(u: Usuario) {
    const ok = await confirmar({
      titulo: `Resetar a senha de "${u.nome}"?`,
      mensagem:
        "A senha atual para de funcionar na hora. Vamos gerar uma senha temporária para você entregar à pessoa — ela troca por uma senha própria no Perfil depois de entrar.",
      rotuloOk: "Resetar senha",
    });
    if (!ok) return;

    setResetandoId(u.id);
    try {
      const r = await resetarSenhaUsuario(u.id);
      if (!r.ok) {
        await avisar({ titulo: "Não foi possível", mensagem: r.erro });
        return;
      }
      await avisar({
        titulo: "Senha temporária gerada",
        mensagem: `Entregue esta senha a ${u.nome.split(" ")[0]}:\n\n${r.senhaTemporaria}\n\nAnote agora — ela não será exibida de novo. Oriente a pessoa a trocá-la no Perfil.`,
      });
    } catch {
      await avisar({
        titulo: "Falha",
        mensagem: "Não foi possível resetar a senha. Tente novamente.",
      });
    } finally {
      setResetandoId(null);
    }
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold">Equipe</h1>
          <p className="text-sm text-muted-foreground">
            {acesso.ehMaster
              ? "Todas as pessoas cadastradas."
              : "As pessoas das unidades pelas quais você é responsável."}{" "}
            {doGalho.length} pessoa{doGalho.length === 1 ? "" : "s"}.
          </p>
        </div>
        <Button onClick={() => setCriando(true)}>
          <Plus className="size-4" />
          Nova pessoa
        </Button>
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="size-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome, CPF, MASP…"
            className="pl-8"
          />
        </div>
        {opcoesUnidade.length > 1 && (
          <Select value={unidade} onValueChange={setUnidade}>
            <SelectTrigger className="w-full sm:w-auto sm:min-w-[240px]">
              <Network className="size-4 mr-1" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODAS}>Todas as unidades</SelectItem>
              {opcoesUnidade.map((o) => (
                <SelectItem
                  key={chaveUnidade(o.secretariaId, o.superintendenciaId)}
                  value={chaveUnidade(o.secretariaId, o.superintendenciaId)}
                >
                  {"  ".repeat(o.nivel)}
                  {o.rotulo}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      <Card className="p-0 overflow-hidden">
        {filtrados.length === 0 ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            Ninguém encontrado.
          </div>
        ) : (
          <ul className="divide-y">
            {filtrados.map((u) => {
              const funcao = buscarFuncao(u.funcaoId);
              const orgao = buscarOrgao(u.secretariaId);
              const sub = u.superintendenciaId
                ? buscarSub(u.superintendenciaId)
                : undefined;
              const bloqueado = protegido(u);
              const iniciais = u.nome
                .split(" ")
                .filter(Boolean)
                .slice(0, 2)
                .map((n) => n[0])
                .join("")
                .toUpperCase();
              return (
                <li key={u.id} className="flex items-center gap-3 p-3">
                  <Avatar className="size-10">
                    {u.fotoUrl && <AvatarImage src={u.fotoUrl} alt={u.nome} />}
                    <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                      {iniciais || "?"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium truncate">{u.nome}</span>
                      {u.perfil === "master" && (
                        <Badge variant="secondary" className="gap-1">
                          <Shield className="size-3" /> Master
                        </Badge>
                      )}
                      {acesso.dados.frotaGeral.has(u.id) && (
                        <Badge variant="secondary" className="gap-1">
                          <Truck className="size-3" /> Frota geral
                        </Badge>
                      )}
                      {funcao?.ehMotorista && (
                        <Badge variant="secondary" className="gap-1">
                          <Car className="size-3" /> Motorista
                        </Badge>
                      )}
                      {u.cnhCategoria && (
                        <Badge
                          variant="outline"
                          className={
                            temCnhValida(u)
                              ? "gap-1 border-primary/40 bg-primary/5 text-primary"
                              : "gap-1 border-destructive/40 bg-destructive/5 text-destructive"
                          }
                          title={
                            temCnhValida(u)
                              ? "Habilitado a conduzir"
                              : "CNH vencida"
                          }
                        >
                          <IdCard className="size-3" />
                          Habilitado · {u.cnhCategoria}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground truncate">
                      {funcao?.nome ?? "—"}
                      {u.cargo ? ` · ${u.cargo}` : ""}
                      {orgao ? ` · ${orgao.sigla}` : ""}
                      {sub ? ` › ${sub.sigla}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => resetarSenha(u)}
                      disabled={bloqueado || resetandoId === u.id || !u.email}
                      aria-label={`Resetar senha de ${u.nome}`}
                      title={
                        bloqueado
                          ? "Só o Master altera esta pessoa"
                          : u.email
                            ? "Resetar senha (gera uma temporária)"
                            : "Sem e-mail cadastrado — não tem login"
                      }
                    >
                      <KeyRound className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setEditando(u)}
                      disabled={bloqueado}
                      aria-label="Editar"
                      title={bloqueado ? "Só o Master altera esta pessoa" : "Editar"}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    {acesso.ehMaster && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => tentarRemover(u)}
                        disabled={u.id === USUARIO_MASTER_ID}
                        aria-label="Excluir"
                        className="text-destructive hover:text-destructive disabled:text-muted-foreground"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <UsuarioForm
        aberto={criando || editando !== null}
        usuario={editando}
        onClose={() => {
          setCriando(false);
          setEditando(null);
        }}
      />
    </div>
  );
}
