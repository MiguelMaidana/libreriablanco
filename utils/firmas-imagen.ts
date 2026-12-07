/**
 * Verificación del contenido real de una foto a partir de sus primeros bytes (firma de bytes), y normalización del etag y del
 * tamaño que informan Storage y la base. Sin dependencias.
 *
 * El bucket valida el `Content-Type` declarado en la subida, no el contenido: un archivo de texto con extensión `.png` y
 * `Content-Type: image/png` entra. Por eso el servidor lee los primeros 16 bytes y compara la firma.
 */

export type TipoImagen = "jpg" | "png" | "webp";

export const BYTES_DE_FIRMA = 16;

const FIRMA_JPEG = [0xff, 0xd8, 0xff];
const FIRMA_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];

function empieza(bytes: Uint8Array, firma: readonly number[], desde = 0): boolean {
  if (bytes.length < desde + firma.length) return false;
  return firma.every((valor, indice) => bytes[desde + indice] === valor);
}

/** Tipo real según los primeros bytes (JPEG, PNG o WebP) o `null` si no es ninguno (PDF, HTML, texto, vacío, truncado). */
export function detectarTipoImagen(bytes: Uint8Array): TipoImagen | null {
  if (empieza(bytes, FIRMA_PNG)) return "png";
  if (empieza(bytes, FIRMA_JPEG)) return "jpg";
  if (empieza(bytes, RIFF, 0) && empieza(bytes, WEBP, 8)) return "webp";
  return null;
}

export const TIPO_MIME_POR_EXTENSION: Record<TipoImagen, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/** Extensión que el servidor fija según el tipo MIME declarado; `null` si no es JPEG, PNG ni WebP. */
export function extensionDeMime(mime: unknown): TipoImagen | null {
  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return null;
}

/** Etag sin comillas ni prefijo débil (`W/`). Vacío si no hay valor. */
export function normalizarEtag(valor: unknown): string {
  if (typeof valor !== "string") return "";
  return valor.trim().replace(/^W\//, "").replace(/^"+|"+$/g, "").trim();
}

/** Tamaño como entero no negativo, desde un número o un texto de dígitos; `null` si no lo es. */
export function normalizarTamano(valor: unknown): number | null {
  if (typeof valor === "number") return Number.isSafeInteger(valor) && valor >= 0 ? valor : null;
  if (typeof valor === "string" && /^\d+$/.test(valor.trim())) {
    const numero = Number(valor.trim());
    return Number.isSafeInteger(numero) ? numero : null;
  }
  return null;
}
