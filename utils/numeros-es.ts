/**
 * Números como los escribe Excel en español: coma decimal y punto de miles opcional (`12.500,50`, `12500`, `12,5`).
 * Lo ambiguo o inválido devuelve error en lugar de adivinar:
 *   - un solo punto sin coma (`12.500`, `12.5`) es ambiguo (¿miles o decimales?): error;
 *   - los puntos de miles solo valen en grupos de exactamente 3 dígitos (`1.234.567`), y con coma decimal (`12.500,50`);
 *   - nada de letras, símbolos de moneda ni notación científica.
 */
export type NumeroEs = { ok: true; valor: number } | { ok: false };

const SOLO_DIGITOS = /^-?\d+$/;
const CON_COMA = /^-?(\d{1,3}(\.\d{3})+|\d+),\d+$/;
const MILES_SIN_COMA = /^-?\d{1,3}(\.\d{3}){2,}$/;

export function parsearNumeroEs(entrada: unknown): NumeroEs {
  if (typeof entrada === "number") return Number.isFinite(entrada) ? { ok: true, valor: entrada } : { ok: false };
  if (typeof entrada !== "string") return { ok: false };
  const texto = entrada.trim();
  if (texto.length === 0 || texto.length > 30) return { ok: false };

  let normalizado: string;
  if (SOLO_DIGITOS.test(texto)) {
    normalizado = texto;
  } else if (CON_COMA.test(texto)) {
    normalizado = texto.replace(/\./g, "").replace(",", ".");
  } else if (MILES_SIN_COMA.test(texto)) {
    normalizado = texto.replace(/\./g, "");
  } else {
    return { ok: false };
  }

  const valor = Number(normalizado);
  return Number.isFinite(valor) ? { ok: true, valor } : { ok: false };
}
