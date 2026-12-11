"use client";

import { PageHeader } from "@/components/page-header";
import { useEffect, useMemo, useState } from "react";
import { Car, IdCard, Phone, Mail, Building2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useUsuarios } from "@/lib/store/usuarios-context";
import { useOrgaos } from "@/lib/store/orgaos-context";
import { useAcesso } from "@/lib/store/acesso-context";
import { useFuncoes } from "@/lib/store/funcoes-context";
import { listarMotoristasFrotaGeral } from "@/lib/data/frota";
import type { Usuario } from "@/lib/mock/types";
import { formatDataIsoBr, formatTelefone } from "@/lib/formatters";
import { temCnhValida } from "@/lib/agendamento-utils";
import { UsuarioForm } from "@/components/admin/usuario-form";
import { FUNCAO_MOTORISTA_ID } from "@/lib/mock/funcoes";

/** Dias até o fim da validade da CNH ("YYYY-MM-DD"), no dia local. */
function diasAteVencer(validade: string, agora: number): number | null {
  const [y, m, d] = validade.split("-").map(Number);
  if (!y || !m || !d) return null;
  const fim = new Date(y, m - 1, d, 23, 59, 59).getTime();
  return Math.floor((fim - agora) / 86_400_000);
}

export function MotoristasScreen() {
  // Hora de abertura da tela (ler o relógio durante o render não é permitido).
  const [agora] = useState(() => Date.now());
  const { motoristasDisponiveis } = useUsuarios();
  const { buscarPorId: buscarOrgao } = useOrgaos();
  const acesso = useAcesso();
  const { buscarPorId: buscarFuncao } = useFuncoes();
  const [criando, setCriando] = useState(false);
  // Frota geral (sem Master): os motoristas das outras secretarias vêm de
  // uma função à parte (0021), já que ela não enxerga a tabela de pessoas.
  const [deOutras, setDeOutras] = useState<Usuario[]>([]);
  const buscarDeOutras = acesso.frotaGeral && !acesso.ehMaster;
  useEffect(() => {
    if (!buscarDeOutras) return;
    let vivo = true;
    listarMotoristasFrotaGeral()
      .then((lista) => {
        if (vivo) setDeOutras(lista);
      })
      .catch((e) => console.warn("Falha ao carregar motoristas", e));
    return () => {
      vivo = false;
    };
  }, [buscarDeOutras]);
  // Cadastra quem é responsável por alguma unidade (no próprio galho).
  const podeCadastrar = acesso.ehMaster || acesso.ehResponsavel;

  // Master e frota geral veem todos; o gestor, os motoristas do seu galho.
  const ordenados = useMemo(() => {
    const ids = new Set(motoristasDisponiveis.map((m) => m.id));
    const extras = deOutras.filter(
      (m) =>
        !ids.has(m.id) &&
        (buscarFuncao(m.funcaoId)?.ehMotorista || temCnhValida(m)),
    );
    return [...motoristasDisponiveis, ...extras]
        .filter(
          (m) =>
            acesso.frotaGeral ||
            acesso.gereUnidade(m.secretariaId, m.superintendenciaId),
        )
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [motoristasDisponiveis, deOutras, buscarFuncao, acesso]);

  return (
    <div className="p-4 md:p-6 space-y-6">
      <PageHeader
        titulo="Motoristas"
        descricao="Quem pode dirigir: quem tem a função Motorista ou qualquer servidor com CNH válida cadastrada."
        acao={
          podeCadastrar && (
            <Button size="lg" onClick={() => setCriando(true)}>
              <Plus className="size-5" />
              Novo motorista
            </Button>
          )
        }
      />

      {ordenados.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 gap-3 text-center">
            <IdCard className="size-12 text-muted-foreground" />
            <div>
              <p className="font-medium">Nenhum motorista cadastrado</p>
              <p className="text-sm text-muted-foreground">
                Cadastre usuários com a função “Motorista” na área de
                Equipe.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ordenados.map((m) => {
            const orgao = buscarOrgao(m.secretariaId);
            const iniciais = m.nome
              .split(" ")
              .filter(Boolean)
              .slice(0, 2)
              .map((n) => n[0])
              .join("")
              .toUpperCase();
            const cnhVencida = !!m.cnhCategoria && !temCnhValida(m);
            const dias = m.cnhValidade ? diasAteVencer(m.cnhValidade, agora) : null;
            const venceLogo = !cnhVencida && dias !== null && dias <= 30;
            return (
              <Card key={m.id} className="p-0 overflow-hidden">
                <div className="bg-gradient-to-br from-primary/10 via-accent/40 to-secondary/40 p-4 flex items-center gap-3">
                  <Avatar className="size-12 ring-2 ring-background">
                    {m.fotoUrl && (
                      <AvatarImage src={m.fotoUrl} alt={m.nome} />
                    )}
                    <AvatarFallback className="bg-primary text-primary-foreground font-semibold">
                      {iniciais || "?"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold leading-tight truncate">
                      {m.nome}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {m.cargo || "Motorista"}
                    </p>
                  </div>
                </div>
                <div className="p-4 space-y-2 text-sm">
                  {m.cnhCategoria ? (
                    <div className="flex items-center gap-2">
                      <Car className="size-4 text-muted-foreground" />
                      <Badge variant="secondary" className="font-mono">
                        CNH {m.cnhCategoria}
                      </Badge>
                      {m.cnhValidade && (
                        <span
                          className={
                            cnhVencida
                              ? "text-sm text-destructive font-medium"
                              : venceLogo
                                ? "rounded-md bg-st-aguardando-bg px-1.5 text-sm font-medium text-st-aguardando"
                                : "text-sm text-muted-foreground"
                          }
                        >
                          {cnhVencida ? "vencida " : "vence "}
                          {formatDataIsoBr(m.cnhValidade)}
                          {venceLogo &&
                            (dias === 0
                              ? " (hoje)"
                              : ` (em ${dias} dia${dias === 1 ? "" : "s"})`)}
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-destructive">Sem CNH cadastrada</p>
                  )}
                  {orgao && (
                    <p className="text-xs text-muted-foreground flex items-center gap-2">
                      <Building2 className="size-3.5" />
                      {orgao.sigla}
                    </p>
                  )}
                  {m.telefone && (
                    <p className="text-xs text-muted-foreground flex items-center gap-2">
                      <Phone className="size-3.5" />
                      {formatTelefone(m.telefone)}
                    </p>
                  )}
                  {m.email && (
                    <p className="text-xs text-muted-foreground flex items-center gap-2 truncate">
                      <Mail className="size-3.5 shrink-0" />
                      <span className="truncate">{m.email}</span>
                    </p>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Cadastro de motorista = cadastro de usuário (mesma base) com a
          função Motorista pré-selecionada. */}
      <UsuarioForm
        aberto={criando}
        usuario={null}
        funcaoInicialId={FUNCAO_MOTORISTA_ID}
        onClose={() => setCriando(false)}
      />
    </div>
  );
}
