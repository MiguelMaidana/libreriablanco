/**
 * Quita los caracteres de control (`\u0000` a `\u001F` y `\u007F`). Postgres rechaza `\u0000` en columnas `text`
 * y el resto de los controles no tiene lugar en un nombre, un email ni una búsqueda.
 */
export function eliminarCaracteresDeControl(valor: string): string {
  return valor.replace(/[\u0000-\u001F\u007F]/g, "");
}

/**
 * Texto de varios renglones (por ejemplo, un textarea): normaliza `\r\n` y `\r` a `\n`, quita el resto de los
 * caracteres de control (incluida la tabulación) y recorta los extremos. Conserva los saltos de línea del medio.
 */
export function limpiarTextoMultilinea(valor: string): string {
  return valor
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "")
    .trim();
}

/** Texto sin caracteres de control, sin espacios en los extremos y recortado a `maximo` caracteres. */
export function limpiarTexto(valor: string, maximo: number): string {
  return eliminarCaracteresDeControl(valor).trim().slice(0, maximo);
}

const PATRON_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `true` solo para un uuid con la forma canónica (sin espacios ni llaves). */
export function esUuid(valor: unknown): valor is string {
  return typeof valor === "string" && PATRON_UUID.test(valor);
}

/** Email normalizado: sin espacios en los extremos y en minúsculas (así se guarda y se compara). */
export function normalizarEmail(valor: string): string {
  return valor.trim().toLowerCase();
}
