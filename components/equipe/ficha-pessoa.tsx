"use client";

import type { ReactNode } from "react";
import {
  Crown,
  IdCard,
  KeyRound,
  Loader2,
  Mail,
  Network,
  Pencil,
  Phone,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { temCnhValida } from "@/lib/agendamento-utils";
import { PermissoesPainel } from "@/components/equipe/permissoes-pessoa";
import type { Usuario } from "@/lib/mock/types";

export function iniciaisDe(nome: string): string {
  return (
    nome
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0])
      .join("")
      .toUpperCase() || "?"
  );
}

function fmtDia(iso?: string): string {
  if (!iso) return "—";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return a && m && d ? `${d}/${m}/${a}` : iso;
}

/**
 * Quanto da pessoa quem está logado vê: tudo (gere a pessoa), o da frota
 * geral (contato e CNH) ou o básico (nome, função, unidade e telefone).
 */
export type NivelDados = "completo" | "frota" | "basico";

/** Ações da ficha já resolvidas pela tela (quem pode o quê). */
export interface AcoesFicha {
  podeEditar: boolean;
  podeAtivar: boolean;
  podeConceder: boolean;
  podeExcluir: boolean;
  /** O Master principal não pode ser excluído. */
  exclusaoBloqueada: boolean;
  resetando: boolean;
  mudandoAtivo: boolean;
  onEditar: () => void;
  onResetarSenha: () => void;
  onAlternarAtivo: () => void;
  onExcluir: () => void;
}

export function FichaPessoa({
  pessoa,
  onClose,
  funcao,
  unidade,
  responsavelPor,
  selos,
  acoes,
  nivel,
}: {
  nivel: NivelDados;
  pessoa: Usuario | null;
  onClose: () => void;
  funcao: string;
  /** "Secretaria › Sub › Sub" */
  unidade: string;
  /** Caminhos das unidades pelas quais a pessoa é responsável. */
  responsavelPor: string[];
  selos: ReactNode;
  acoes: AcoesFicha | null;
}) {
  const u = pessoa;
  return (
    <Sheet open={u !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-lg gap-0 p-0 overflow-y-auto"
      >
        {u && acoes && (
          <>
            <SheetHeader className="border-b p-5 pr-12">
              <div className="flex items-center gap-3">
                <Avatar className="size-14">
                  {u.fotoUrl && <AvatarImage src={u.fotoUrl} alt={u.nome} />}
                  <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                    {iniciaisDe(u.nome)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <SheetTitle className="text-lg leading-tight">
                    {u.nome}
                  </SheetTitle>
                  <SheetDescription className="mt-0.5">
                    {funcao}
                    {u.cargo ? ` · ${u.cargo}` : ""}
                  </SheetDescription>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">{selos}</div>
            </SheetHeader>

            <div className="space-y-6 p-5">
              {/* Ações com nome. Excluir fica à parte, no fim. */}
              {(acoes.podeEditar || acoes.podeAtivar) && (
                <div className="flex flex-wrap gap-2">
                  {acoes.podeEditar && (
                    <Button size="sm" onClick={acoes.onEditar}>
                      <Pencil className="size-4" /> Editar
                    </Button>
                  )}
                  {acoes.podeEditar && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={acoes.onResetarSenha}
                      disabled={acoes.resetando || !u.email}
                      title={
                        u.email
                          ? "Gera uma senha temporária"
                          : "Sem e-mail cadastrado: não tem login"
                      }
                    >
                      {acoes.resetando ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <KeyRound className="size-4" />
                      )}
                      Resetar senha
                    </Button>
                  )}
                  {acoes.podeAtivar && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={acoes.onAlternarAtivo}
                      disabled={acoes.mudandoAtivo}
                    >
                      {acoes.mudandoAtivo ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : u.ativo === false ? (
                        <UserCheck className="size-4" />
                      ) : (
                        <UserX className="size-4" />
                      )}
                      {u.ativo === false ? "Reativar" : "Desativar"}
                    </Button>
                  )}
                </div>
              )}
              {!acoes.podeEditar &&
                !acoes.podeAtivar &&
                !acoes.podeConceder && (
                  <p className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                    Só consulta: você não pode alterar esta pessoa.
                  </p>
                )}

              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Dados
                </h3>
                <dl className="divide-y rounded-lg border text-sm">
                  <Linha
                    icone={<Network className="size-4" />}
                    rotulo="Unidade"
                  >
                    {unidade}
                  </Linha>
                  {nivel === "completo" && (
                    <Linha icone={<Mail className="size-4" />} rotulo="E-mail">
                      {u.email || "Sem e-mail (não tem login)"}
                    </Linha>
                  )}
                  <Linha icone={<Phone className="size-4" />} rotulo="Telefone">
                    {u.telefone || "—"}
                  </Linha>
                  {nivel === "completo" && (
                    <Linha icone={<IdCard className="size-4" />} rotulo="MASP">
                      {u.masp || "—"}
                    </Linha>
                  )}
                  {nivel !== "basico" && (
                    <Linha icone={<IdCard className="size-4" />} rotulo="CNH">
                      {u.cnhCategoria ? (
                        <span
                          className={
                            temCnhValida(u) ? undefined : "text-destructive"
                          }
                        >
                          Categoria {u.cnhCategoria} · validade{" "}
                          {fmtDia(u.cnhValidade)}
                          {temCnhValida(u) ? "" : " (vencida)"}
                        </span>
                      ) : (
                        "Não habilitado"
                      )}
                    </Linha>
                  )}
                </dl>
              </section>

              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Responsável por
                </h3>
                {responsavelPor.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Não é responsável por nenhuma unidade.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {responsavelPor.map((r) => (
                      <li
                        key={r}
                        className="flex items-start gap-2 rounded-md border px-3 py-2 text-sm"
                      >
                        <Crown className="size-4 mt-0.5 shrink-0 text-primary" />
                        {r}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {acoes.podeConceder && (
                <section className="space-y-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <ShieldCheck className="size-3.5" /> Permissões avulsas
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Valem para a unidade da pessoa e as de baixo. Se você deixar
                    de ser responsável pela unidade, as permissões que você deu
                    caem junto.
                  </p>
                  <PermissoesPainel key={u.id} pessoa={u} />
                </section>
              )}

              {acoes.podeExcluir && (
                <>
                  <Separator />
                  <section className="space-y-2 rounded-lg border border-destructive/30 p-3">
                    <p className="text-sm font-medium text-destructive">
                      Excluir cadastro
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Remove a pessoa de vez. Prefira desativar: mantém o
                      histórico e dá para voltar atrás.
                    </p>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={acoes.onExcluir}
                      disabled={acoes.exclusaoBloqueada}
                      title={
                        acoes.exclusaoBloqueada
                          ? "O usuário Master não pode ser removido"
                          : undefined
                      }
                    >
                      <Trash2 className="size-4" /> Excluir
                    </Button>
                  </section>
                </>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Linha({
  icone,
  rotulo,
  children,
}: {
  icone: ReactNode;
  rotulo: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 px-3 py-2.5">
      <span className="mt-0.5 text-muted-foreground">{icone}</span>
      <dt className="w-20 shrink-0 text-muted-foreground">{rotulo}</dt>
      <dd className="min-w-0 flex-1 break-words">{children}</dd>
    </div>
  );
}
