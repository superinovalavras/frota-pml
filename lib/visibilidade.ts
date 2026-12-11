import type { Permissao, PermissaoUsuario } from "@/lib/permissoes";
import type {
  Superintendencia,
  UnidadeResponsavel,
  Usuario,
  Veiculo,
} from "@/lib/mock/types";

/**
 * Regras de acesso pela árvore de unidades — espelho, no navegador, das
 * funções do banco (migration 0020). O banco é quem decide de verdade; isto
 * só serve para mostrar/esconder botões e listas.
 *
 * - Master: tudo.
 * - "Gestão da frota geral": vê e gere TODOS os veículos (só veículos).
 * - Responsável por uma unidade: gere a unidade e tudo abaixo dela, sempre
 *   dentro da própria secretaria.
 * - Qualquer pessoa usa (vê/reserva) os veículos da própria unidade, das
 *   unidades acima dela (até a frota geral da secretaria) e os compartilhados
 *   com a secretaria dela. Compartilhamento dá uso, nunca edição.
 */
export interface DadosAcesso {
  responsaveis: UnidadeResponsavel[];
  /** Profiles com a permissão "Gestão da frota geral". */
  frotaGeral: ReadonlySet<string>;
  /** Permissões avulsas (migration 0023), todas as linhas. */
  permissoes: PermissaoUsuario[];
  superintendencias: Superintendencia[];
}

/** A subdivisão e todas as de cima dela (até a raiz da secretaria). */
export function cadeiaAcima(todas: Superintendencia[], supId: string): Set<string> {
  const cadeia = new Set<string>();
  let atual: string | null = supId;
  while (atual && !cadeia.has(atual)) {
    cadeia.add(atual);
    const id: string = atual;
    atual = todas.find((s) => s.id === id)?.parentId ?? null;
  }
  return cadeia;
}

export function ehMaster(u: Usuario): boolean {
  return u.perfil === "master";
}

export function temFrotaGeral(u: Usuario, d: DadosAcesso): boolean {
  return ehMaster(u) || d.frotaGeral.has(u.id);
}

/** É responsável por alguma unidade? */
export function ehResponsavel(u: Usuario, d: DadosAcesso): boolean {
  return ehMaster(u) || d.responsaveis.some((r) => r.profileId === u.id);
}

/** Gere esta unidade? `sup` nulo = a secretaria inteira. */
export function gereUnidade(
  u: Usuario,
  secretariaId: string,
  sup: string | null,
  d: DadosAcesso,
): boolean {
  if (ehMaster(u)) return true;
  const acima = sup ? cadeiaAcima(d.superintendencias, sup) : new Set<string>();
  return d.responsaveis.some(
    (r) =>
      r.profileId === u.id &&
      r.secretariaId === secretariaId &&
      (r.superintendenciaId === null || acima.has(r.superintendenciaId)),
  );
}

/*
 * Permissões avulsas (0023). O banco apaga as que perderam o concedente
 * (triggers), então aqui as linhas lidas valem como estão; a conferência
 * fina (concedente ainda gere a unidade) é do banco.
 */

/** Recebeu `perm` para esta unidade (ou alguma acima dela)? */
export function temPermissao(
  u: Usuario,
  perm: Permissao,
  secretariaId: string,
  sup: string | null,
  d: DadosAcesso,
): boolean {
  if (u.ativo === false) return false;
  const acima = sup ? cadeiaAcima(d.superintendencias, sup) : new Set<string>();
  return d.permissoes.some(
    (p) =>
      p.profileId === u.id &&
      p.permissao === perm &&
      p.secretariaId === secretariaId &&
      (p.superintendenciaId === null || acima.has(p.superintendenciaId)),
  );
}

/** Tem `perm` em alguma unidade? */
export function temAlgumaPermissao(
  u: Usuario,
  perm: Permissao,
  d: DadosAcesso,
): boolean {
  if (u.ativo === false) return false;
  return d.permissoes.some((p) => p.profileId === u.id && p.permissao === perm);
}

/** Responsável pela unidade, ou com a permissão avulsa para ela. */
export function pode(
  u: Usuario,
  perm: Permissao,
  secretariaId: string,
  sup: string | null,
  d: DadosAcesso,
): boolean {
  return (
    gereUnidade(u, secretariaId, sup, d) ||
    temPermissao(u, perm, secretariaId, sup, d)
  );
}

/** Pode `perm` neste veículo? (frota geral pode tudo de veículos) */
export function podeNoVeiculo(
  u: Usuario,
  perm: Permissao,
  v: Veiculo,
  d: DadosAcesso,
): boolean {
  return (
    temFrotaGeral(u, d) ||
    pode(u, perm, v.secretariaId, v.superintendenciaId, d)
  );
}

/** Comunicados: Master, responsável pela secretaria inteira ou permissão. */
export function podeComunicados(
  u: Usuario,
  d: DadosAcesso,
): boolean {
  return (
    ehMaster(u) ||
    gereUnidade(u, u.secretariaId, null, d) ||
    temPermissao(u, "nucleo.comunicados", u.secretariaId, u.superintendenciaId, d)
  );
}

/** Pode cadastrar/editar o veículo, aprovar reservas e cuidar da manutenção dele. */
export function gereVeiculo(u: Usuario, v: Veiculo, d: DadosAcesso): boolean {
  return (
    temFrotaGeral(u, d) ||
    gereUnidade(u, v.secretariaId, v.superintendenciaId, d)
  );
}

/** Pode ver e reservar o veículo? */
export function veiculoVisivelPara(
  v: Veiculo,
  u: Usuario,
  d: DadosAcesso,
): boolean {
  if (u.perfil === "portaria" || temFrotaGeral(u, d)) return true;
  if (v.secretariasVisiveis?.includes(u.secretariaId)) return true;
  if (v.secretariaId !== u.secretariaId) return false;
  if (v.superintendenciaId === null) return true;
  if (
    u.superintendenciaId &&
    cadeiaAcima(d.superintendencias, u.superintendenciaId).has(
      v.superintendenciaId,
    )
  ) {
    return true;
  }
  return gereUnidade(u, v.secretariaId, v.superintendenciaId, d);
}

export function filtrarVeiculosVisiveis(
  lista: Veiculo[],
  usuario: Usuario,
  d: DadosAcesso,
): Veiculo[] {
  return lista.filter((v) => veiculoVisivelPara(v, usuario, d));
}
