/** Alfabeto sin caracteres ambiguos (sin 0, O, 1, I ni L). Es un subconjunto de `[A-Z2-9]`, que exige la base. */
export const ALFABETO_CONSTANCIA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const LARGO_CODIGO_CONSTANCIA = 8;

/**
 * Código de constancia del botón de arrepentimiento: `ARR-` + 8 caracteres.
 * `aleatorio` devuelve un número en [0, 1): se inyecta para poder probarlo (en el servidor usa un generador seguro).
 */
export function generarCodigoConstancia(aleatorio: () => number): string {
  let sufijo = "";
  for (let posicion = 0; posicion < LARGO_CODIGO_CONSTANCIA; posicion += 1) {
    const indice = Math.min(ALFABETO_CONSTANCIA.length - 1, Math.floor(aleatorio() * ALFABETO_CONSTANCIA.length));
    sufijo += ALFABETO_CONSTANCIA[indice];
  }
  return `ARR-${sufijo}`;
}
