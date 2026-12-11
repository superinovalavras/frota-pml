/**
 * Como esta TV foi montada (docs/modulos/tv.md §3). Fica só no navegador
 * da TV: cada TV tem a sua, sem tabela no banco.
 */
export type ConfigTv = {
  sprints: boolean;
  /** Sprints escolhidas (ids). */
  sprintIds: string[];
  frota: boolean;
  /** Carros de qual unidade: a secretaria inteira ou uma subdivisão. */
  frotaSecretariaId: string | null;
  frotaSuperintendenciaId: string | null;
  /** Segundos de cada tela. */
  segundos: 15 | 25 | 40;
  /** Primeiro nome nas entregas e na frota, ou nenhum nome. */
  nomes: "primeiro" | "nenhum";
  /** Texto do topo (ex.: "Superintendência de Inovação · Recepção"). */
  titulo: string;
};

const CHAVE = "cga.tv.v1";

export const CONFIG_PADRAO: ConfigTv = {
  sprints: true,
  sprintIds: [],
  frota: false,
  frotaSecretariaId: null,
  frotaSuperintendenciaId: null,
  segundos: 25,
  nomes: "primeiro",
  titulo: "",
};

export function lerConfigTv(): ConfigTv | null {
  try {
    const bruto = localStorage.getItem(CHAVE);
    if (!bruto) return null;
    const c = { ...CONFIG_PADRAO, ...(JSON.parse(bruto) as Partial<ConfigTv>) };
    if (![15, 25, 40].includes(c.segundos)) c.segundos = 25;
    if (!Array.isArray(c.sprintIds)) c.sprintIds = [];
    return c;
  } catch {
    return null;
  }
}

export function salvarConfigTv(c: ConfigTv): void {
  localStorage.setItem(CHAVE, JSON.stringify(c));
}

/** Pronta para ligar: pelo menos uma coisa para ver, com equipe escolhida. */
export function configValida(c: ConfigTv): boolean {
  const sprintsOk = c.sprints && c.sprintIds.length > 0;
  const frotaOk = c.frota && !!c.frotaSecretariaId;
  return (sprintsOk || !c.sprints) && (frotaOk || !c.frota) && (c.sprints || c.frota);
}
