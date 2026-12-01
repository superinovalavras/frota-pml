import type { Secretaria, Superintendencia, TipoSubdivisao } from "@/lib/mock/types";

export const ROTULO_TIPO_SUBDIVISAO: Record<TipoSubdivisao, string> = {
  subsecretaria: "Subsecretaria",
  superintendencia: "Superintendência",
  diretoria: "Diretoria",
  setor: "Setor",
  outro: "Outro",
};

/** Subdivisões logo abaixo de `parentId` (null = direto abaixo da secretaria). */
export function filhas(
  todas: Superintendencia[],
  secretariaId: string,
  parentId: string | null,
): Superintendencia[] {
  return todas
    .filter((s) => s.secretariaId === secretariaId && (s.parentId ?? null) === parentId)
    .sort((a, b) => a.nome.localeCompare(b.nome));
}

/** Ids da subdivisão e de todas abaixo dela. */
export function idsDoGalho(todas: Superintendencia[], id: string): Set<string> {
  const galho = new Set([id]);
  let cresceu = true;
  while (cresceu) {
    cresceu = false;
    for (const s of todas) {
      if (s.parentId && galho.has(s.parentId) && !galho.has(s.id)) {
        galho.add(s.id);
        cresceu = true;
      }
    }
  }
  return galho;
}

/** Lista da secretaria em ordem de árvore, com a profundidade de cada uma. */
export function emOrdemDeArvore(
  todas: Superintendencia[],
  secretariaId: string,
): { s: Superintendencia; nivel: number }[] {
  const saida: { s: Superintendencia; nivel: number }[] = [];
  const visitar = (parentId: string | null, nivel: number) => {
    for (const s of filhas(todas, secretariaId, parentId)) {
      saida.push({ s, nivel });
      visitar(s.id, nivel + 1);
    }
  };
  visitar(null, 0);
  return saida;
}

export interface OpcaoUnidade {
  secretariaId: string;
  /** null = a secretaria inteira (raiz / frota geral da secretaria). */
  superintendenciaId: string | null;
  rotulo: string;
  nivel: number;
}

/** Chave estável para usar em <Select>: "sec|sup" (sup vazio = raiz). */
export function chaveUnidade(sec: string, sup: string | null): string {
  return `${sec}|${sup ?? ""}`;
}

export function lerChaveUnidade(chave: string): {
  secretariaId: string;
  superintendenciaId: string | null;
} {
  const [secretariaId, sup] = chave.split("|");
  return { secretariaId, superintendenciaId: sup || null };
}

/**
 * Unidades (raiz da secretaria + subdivisões) que passam no filtro `pode`,
 * em ordem de árvore, secretaria por secretaria.
 */
export function opcoesDeUnidade(
  orgaos: Secretaria[],
  todas: Superintendencia[],
  pode: (secretariaId: string, sup: string | null) => boolean,
): OpcaoUnidade[] {
  const saida: OpcaoUnidade[] = [];
  for (const o of orgaos) {
    if (pode(o.id, null)) {
      saida.push({
        secretariaId: o.id,
        superintendenciaId: null,
        rotulo: `${o.sigla} — secretaria (sem subdivisão)`,
        nivel: 0,
      });
    }
    for (const { s, nivel } of emOrdemDeArvore(todas, o.id)) {
      if (pode(o.id, s.id)) {
        saida.push({
          secretariaId: o.id,
          superintendenciaId: s.id,
          rotulo: `${s.sigla} — ${s.nome}`,
          nivel: nivel + 1,
        });
      }
    }
  }
  return saida;
}
