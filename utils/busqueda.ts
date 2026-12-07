import { eliminarCaracteresDeControl } from "./texto";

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

// Una palabra con forma de ISBN: dígitos y guiones, de 10 a 17 caracteres (la X final del ISBN-10 también vale).
const FORMA_DE_ISBN = /^[0-9][0-9-]{8,15}[0-9x]$/;

/** El ISBN se guarda sin guiones: una palabra con forma de ISBN se busca sin ellos para que coincida. */
function normalizarIsbn(palabra: string): string {
  return FORMA_DE_ISBN.test(palabra) ? palabra.replace(/-/g, "") : palabra;
}

/**
 * Palabras normalizadas de la búsqueda: sin caracteres de control (defensa en profundidad: Postgres rechaza `\u0000`),
 * `q` recortado a 100 caracteres, un máximo de 6 palabras y los ISBN escritos con guiones sin guiones.
 */
export function palabrasDeBusqueda(q: string): string[] {
  const recortado = eliminarCaracteresDeControl(q).trim().slice(0, LARGO_MAXIMO_BUSQUEDA);
  return normalizarTexto(recortado)
    .split(/\s+/)
    .filter((palabra) => palabra.length > 0)
    .slice(0, PALABRAS_MAXIMAS_BUSQUEDA)
    .map(normalizarIsbn);
}
