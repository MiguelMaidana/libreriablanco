export const CANTIDAD_MINIMA = 1;
export const CANTIDAD_MAXIMA = 99;

/**
 * Aplica un cambio (+1 / -1) a la cantidad elegida. Nunca baja de 1 ni sube de 99.
 * Un valor actual que no es entero (NaN, decimal, infinito) vuelve a 1; un entero fuera de rango
 * (0, negativo, mayor que 99) se limita al extremo más cercano de 1..99.
 */
export function ajustarCantidad(actual: number, cambio: number): number {
  if (!Number.isInteger(actual) || !Number.isInteger(cambio)) return CANTIDAD_MINIMA;
  return Math.min(CANTIDAD_MAXIMA, Math.max(CANTIDAD_MINIMA, actual + cambio));
}
