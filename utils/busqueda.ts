export const LARGO_MAXIMO_BUSQUEDA = 100;
export const PALABRAS_MAXIMAS_BUSQUEDA = 6;

/** Minúsculas, sin acentos y `ñ` -> `n` (igual que `search_text` en la base). */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Neutraliza `%`, `_` y `\` para usar el texto dentro de un patrón `ilike`. */
export function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, (caracter) => `\\${caracter}`);
}

/** Palabras normalizadas de la búsqueda: `q` recortado a 100 caracteres y un máximo de 6 palabras. */
export function palabrasDeBusqueda(q: string): string[] {
  const recortado = q.trim().slice(0, LARGO_MAXIMO_BUSQUEDA);
  return normalizarTexto(recortado)
    .split(/\s+/)
    .filter((palabra) => palabra.length > 0)
    .slice(0, PALABRAS_MAXIMAS_BUSQUEDA);
}
