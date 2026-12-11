/**
 * O Supabase devolve no máximo 1.000 linhas por consulta (max_rows). Listas
 * que crescem sem limite (reservas, pessoas, permissões) leem página a
 * página até a última. A consulta precisa de uma ordem estável (termine
 * com uma coluna única, como o id), senão linhas pulam ou repetem.
 */
const TAMANHO = 1000;

export async function todasAsLinhas<T>(
  pagina: (de: number, ate: number) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>,
): Promise<{ data: T[] | null; error: { message: string } | null }> {
  const todas: T[] = [];
  for (let de = 0; ; de += TAMANHO) {
    const { data, error } = await pagina(de, de + TAMANHO - 1);
    if (error) return { data: null, error };
    const linhas = data ?? [];
    todas.push(...linhas);
    if (linhas.length < TAMANHO) return { data: todas, error: null };
  }
}
