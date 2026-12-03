export const TAMANO_PAGINA = 24;

export type ItemPaginacion = number | "...";

/** Cantidad de páginas para un total de resultados (siempre al menos 1). */
export function totalPaginas(total: number, tamano: number = TAMANO_PAGINA): number {
  if (!Number.isFinite(total) || total <= 0) return 1;
  return Math.max(1, Math.ceil(total / tamano));
}

/** Página inválida (no entera o menor que 1) -> 1; mayor que la última -> la última. */
export function ajustarPagina(pagina: number, total: number): number {
  const ultima = totalPaginas(total);
  if (!Number.isInteger(pagina) || pagina < 1) return 1;
  return Math.min(pagina, ultima);
}

/** Índices `desde`/`hasta` (inclusivos, base 0) de la página, como los usa `range` de Supabase. */
export function rangoDePagina(pagina: number, tamano: number = TAMANO_PAGINA): { desde: number; hasta: number } {
  const desde = (pagina - 1) * tamano;
  return { desde, hasta: desde + tamano - 1 };
}

/** Ventana de páginas con puntos suspensivos: primera, última y las vecinas de la actual. */
export function listaDePaginas(actual: number, total: number): ItemPaginacion[] {
  const conservar = new Set<number>([1, total, actual - 1, actual, actual + 1]);
  const ordenadas = Array.from(conservar)
    .filter((pagina) => pagina >= 1 && pagina <= total)
    .sort((a, b) => a - b);

  const lista: ItemPaginacion[] = [];
  let anterior = 0;
  for (const pagina of ordenadas) {
    const salto = pagina - anterior;
    if (anterior > 0 && salto === 2) lista.push(anterior + 1);
    else if (anterior > 0 && salto > 2) lista.push("...");
    lista.push(pagina);
    anterior = pagina;
  }
  return lista;
}
