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
  /** Master ou permissão "Resetar senha" (0045); não vem de "Editar". */
  podeResetar: boolean;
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
        className={`w-full data-[side=right]:w-full gap-0 bg-muted p-0 overflow-y-auto [&>[data-slot=sheet-close]]:text-primary-foreground ${
          acoes?.podeConceder ? "data-[side=right]:sm:max-w-2xl data-[side=right]:lg:max-w-5xl" : "data-[side=right]:sm:max-w-xl"
        }`}
      >
        {u && acoes && (
          <>
            <SheetHeader className="bg-primary p-5 pr-12 text-primary-foreground">
              <div className="flex items-center gap-3">
                <Avatar className="size-14 ring-2 ring-primary-foreground/70">
                  {u.fotoUrl && <AvatarImage src={u.fotoUrl} alt={u.nome} />}
                  <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                    {iniciaisDe(u.nome)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <SheetTitle className="text-lg leading-tight text-primary-foreground">
                    {u.nome}
                  </SheetTitle>
                  <SheetDescription className="mt-0.5 text-primary-foreground/80">
                    {funcao}
                    {u.cargo ? ` · ${u.cargo}` : ""}
                  </SheetDescription>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 rounded-lg bg-card/95 p-2 empty:hidden">
                {selos}
              </div>
            </SheetHeader>

            {/* Com permissões: duas colunas (dados à esquerda, permissões à
                direita) para não precisar rolar tanto. */}
            <div
              className={
                acoes.podeConceder
                  ? "grid gap-4 p-4 lg:grid-cols-2 lg:items-start"
                  : "space-y-4 p-4"
              }
            >
              <div className="min-w-0 space-y-4">
                {/* Ações com nome. Excluir fica à parte, no fim. */}
                {(acoes.podeEditar || acoes.podeResetar || acoes.podeAtivar) && (
                  <div className="flex flex-wrap gap-2 rounded-xl border bg-card p-3 shadow-xs">
                    {acoes.podeEditar && (
                      <Button size="sm" onClick={acoes.onEditar}>
                        <Pencil className="size-4" /> Editar
                      </Button>
                    )}
                    {acoes.podeResetar && (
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
                  !acoes.podeResetar &&
                  !acoes.podeAtivar &&
                  !acoes.podeConceder && (
                    <p className="rounded-xl border bg-card px-3 py-2.5 text-sm text-muted-foreground shadow-xs">
                      Só consulta: você não pode alterar esta pessoa.
                    </p>
                  )}

                <Secao titulo="Dados" icone={<IdCard className="size-4" />}>
                  <dl className="divide-y text-sm">
                    <Linha
                      icone={<Network className="size-4" />}
                      rotulo="Unidade"
                    >
                      {unidade}
                    </Linha>
                    {nivel === "completo" && (
                      <Linha
                        icone={<Mail className="size-4" />}
                        rotulo="E-mail"
                      >
                        {u.email || "Sem e-mail (não tem login)"}
                      </Linha>
                    )}
                    <Linha
                      icone={<Phone className="size-4" />}
                      rotulo="Telefone"
                    >
                      {u.telefone || "—"}
                    </Linha>
                    {nivel === "completo" && (
                      <Linha
                        icone={<IdCard className="size-4" />}
                        rotulo="MASP"
                      >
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
                </Secao>

                <Secao
                  titulo="Responsável por"
                  icone={<Crown className="size-4" />}
                >
                  {responsavelPor.length === 0 ? (
                    <p className="px-4 py-3 text-sm text-muted-foreground">
                      Não é responsável por nenhuma unidade.
                    </p>
                  ) : (
                    <ul className="divide-y">
                      {responsavelPor.map((r) => (
                        <li
                          key={r}
                          className="flex items-start gap-2 px-4 py-2.5 text-sm font-medium"
                        >
                          <Crown className="size-4 mt-0.5 shrink-0 text-primary" />
                          {r}
                        </li>
                      ))}
                    </ul>
                  )}
                </Secao>

                {acoes.podeExcluir && (
                  <>
                    <section className="space-y-2 rounded-xl border border-destructive/40 bg-card p-4 shadow-xs">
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

              {acoes.podeConceder && (
                <Secao
                  titulo="Permissões avulsas"
                  icone={<ShieldCheck className="size-4" />}
                >
                  <div className="space-y-3 p-4">
                    <p className="text-xs text-muted-foreground">
                      Valem para a unidade da pessoa e as de baixo. Se você
                      deixar de ser responsável pela unidade, as permissões que
                      você deu caem junto.
                    </p>
                    <PermissoesPainel key={u.id} pessoa={u} />
                  </div>
                </Secao>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Secao({
  titulo,
  icone,
  children,
}: {
  titulo: string;
  icone: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <h3 className="flex items-center gap-2 border-b bg-accent px-4 py-2.5 text-sm font-semibold text-foreground">
        <span className="text-primary">{icone}</span>
        {titulo}
      </h3>
      {children}
    </section>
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
    <div className="flex items-start gap-3 px-4 py-2.5">
      <span className="mt-0.5 text-muted-foreground">{icone}</span>
      <dt className="w-20 shrink-0 text-muted-foreground">{rotulo}</dt>
      <dd className="min-w-0 flex-1 break-words font-medium">{children}</dd>
    </div>
  );
}
