/**
 * Protegen los textos que vienen de la base y se vuelven `href` (botón del hero, redes, teléfono).
 */

/** Solo rutas internas: empiezan con `/`, no con `//` ni `/\`, y no llevan caracteres de control. */
export function hrefInternoSeguro(valor: string | null | undefined, porDefecto: string): string {
  if (typeof valor !== "string") return porDefecto;
  if (!valor.startsWith("/") || valor.startsWith("//") || valor.startsWith("/\\")) return porDefecto;
  for (const caracter of valor) {
    const codigo = caracter.charCodeAt(0);
    if (codigo <= 0x1f || codigo === 0x7f) return porDefecto;
  }
  return valor;
}

/** Devuelve la URL normalizada solo si es `https:`; si no, `null`. */
export function urlHttpsSegura(valor: string | null | undefined): string | null {
  if (typeof valor !== "string" || valor.trim().length === 0) return null;
  try {
    const url = new URL(valor.trim());
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/** `tel:` con un `+` inicial opcional y solo dígitos, o `null` si no hay dígitos. */
export function hrefTelefono(telefono: string | null | undefined): string | null {
  if (typeof telefono !== "string") return null;
  const limpio = telefono.trim();
  const digitos = limpio.replace(/\D/g, "");
  if (digitos.length === 0) return null;
  return `tel:${limpio.startsWith("+") ? "+" : ""}${digitos}`;
}
