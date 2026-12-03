import { MENSAJES_VALIDACION } from "@/lib/content/compra";
import type { LineaEnvio } from "@/types/pedidos";
import { CANTIDAD_MAXIMA, CANTIDAD_MINIMA } from "@/utils/cantidad";
import { claveLinea } from "@/utils/carrito";
import { esUuid } from "@/utils/texto";
import { esObjeto, MAXIMO_LINEAS_CARRITO } from "./campos";

export type ResultadoValidacionLineas = { ok: true; lineas: LineaEnvio[] } | { ok: false; mensaje: string };

/**
 * Valida las líneas que llegan al servidor: de 1 a 50, con producto y variante (uuid o null), cantidad entera de 1 a 99
 * (el servidor rechaza, no ajusta) y precio visto numérico mayor que 0. Rechaza líneas repetidas.
 * Solo se conservan esos campos: nombre, SKU y precio de verdad salen de la base. Nunca lanza.
 */
export function validarLineasCarrito(entrada: unknown): ResultadoValidacionLineas {
  const invalido: ResultadoValidacionLineas = { ok: false, mensaje: MENSAJES_VALIDACION.carritoInvalido };
  if (!Array.isArray(entrada)) return invalido;
  if (entrada.length === 0) return { ok: false, mensaje: MENSAJES_VALIDACION.carritoVacio };
  if (entrada.length > MAXIMO_LINEAS_CARRITO) {
    return { ok: false, mensaje: `Tu carrito tiene demasiados productos distintos (máximo ${MAXIMO_LINEAS_CARRITO}).` };
  }

  const claves = new Set<string>();
  const lineas: LineaEnvio[] = [];
  for (const elemento of entrada as unknown[]) {
    if (!esObjeto(elemento)) return invalido;
    const { productoId, varianteId, cantidad, precioVisto } = elemento;

    if (!esUuid(productoId)) return invalido;
    if (varianteId !== null && !esUuid(varianteId)) return invalido;
    if (typeof cantidad !== "number" || !Number.isInteger(cantidad)) return invalido;
    if (cantidad < CANTIDAD_MINIMA || cantidad > CANTIDAD_MAXIMA) return invalido;
    if (typeof precioVisto !== "number" || !Number.isFinite(precioVisto) || precioVisto <= 0) return invalido;

    const idProducto = productoId.toLowerCase();
    const idVariante = varianteId === null ? null : (varianteId as string).toLowerCase();
    const clave = claveLinea(idProducto, idVariante);
    if (claves.has(clave)) return invalido;
    claves.add(clave);

    lineas.push({ productoId: idProducto, varianteId: idVariante, cantidad, precioVisto });
  }
  return { ok: true, lineas };
}
