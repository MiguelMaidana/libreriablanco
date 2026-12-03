import type { LineaCarrito } from "@/types/pedidos";
import { CANTIDAD_MAXIMA, CANTIDAD_MINIMA } from "./cantidad";
import { esUuid } from "./texto";

/** Identifica una línea: el mismo producto con otra variante es otra línea. */
export function claveLinea(productoId: string, varianteId: string | null): string {
  return `${productoId}:${varianteId ?? ""}`;
}

export function claveDe(linea: Pick<LineaCarrito, "productoId" | "varianteId">): string {
  return claveLinea(linea.productoId, linea.varianteId);
}

function limitarCantidad(cantidad: number): number {
  return Math.min(CANTIDAD_MAXIMA, Math.max(CANTIDAD_MINIMA, cantidad));
}

/** Agrega una línea. Si ya existe la misma (producto + variante), suma las unidades con tope en 99. */
export function agregarLinea(lineas: readonly LineaCarrito[], nueva: LineaCarrito): LineaCarrito[] {
  const clave = claveDe(nueva);
  const existe = lineas.some((linea) => claveDe(linea) === clave);
  if (!existe) return [...lineas, { ...nueva, cantidad: limitarCantidad(nueva.cantidad) }];
  return lineas.map((linea) =>
    claveDe(linea) === clave ? { ...linea, cantidad: limitarCantidad(linea.cantidad + nueva.cantidad) } : linea,
  );
}

/** Cambia la cantidad de una línea (se ajusta al rango 1-99; un valor no entero no la modifica). */
export function cambiarCantidad(lineas: readonly LineaCarrito[], clave: string, cantidad: number): LineaCarrito[] {
  if (!Number.isInteger(cantidad)) return [...lineas];
  return lineas.map((linea) => (claveDe(linea) === clave ? { ...linea, cantidad: limitarCantidad(cantidad) } : linea));
}

export function quitarLinea(lineas: readonly LineaCarrito[], clave: string): LineaCarrito[] {
  return lineas.filter((linea) => claveDe(linea) !== clave);
}

/** Suma de unidades (lo que cuenta el contador del encabezado). */
export function unidadesCarrito(lineas: readonly LineaCarrito[]): number {
  return lineas.reduce((suma, linea) => suma + linea.cantidad, 0);
}

function aCentavos(precio: number): number {
  return Math.round(precio * 100);
}

/** Subtotal de una línea, sin errores de coma flotante (se calcula en centavos enteros). */
export function subtotalLinea(linea: Pick<LineaCarrito, "precio" | "cantidad">): number {
  return (aCentavos(linea.precio) * linea.cantidad) / 100;
}

export function totalCarrito(lineas: readonly LineaCarrito[]): number {
  const centavos = lineas.reduce((suma, linea) => suma + aCentavos(linea.precio) * linea.cantidad, 0);
  return centavos / 100;
}

function esTextoNoVacio(valor: unknown, maximo: number): valor is string {
  return typeof valor === "string" && valor.trim().length > 0 && valor.length <= maximo;
}

/** Valida una línea guardada. Devuelve `null` si está corrupta (se descarta sin romper la página). */
function leerLinea(crudo: unknown): LineaCarrito | null {
  if (typeof crudo !== "object" || crudo === null) return null;
  const dato = crudo as Record<string, unknown>;

  if (!esUuid(dato.productoId)) return null;
  const varianteId = dato.varianteId ?? null;
  if (varianteId !== null && !esUuid(varianteId)) return null;
  if (!esTextoNoVacio(dato.slug, 200) || !esTextoNoVacio(dato.nombre, 200)) return null;
  const variante = dato.variante ?? null;
  if (variante !== null && !esTextoNoVacio(variante, 200)) return null;
  if (typeof dato.precio !== "number" || !Number.isFinite(dato.precio) || dato.precio <= 0) return null;
  // Cantidad: un entero fuera de 1-99 se ajusta al rango; no numérica o no entera se descarta.
  if (typeof dato.cantidad !== "number" || !Number.isInteger(dato.cantidad)) return null;

  return {
    productoId: dato.productoId,
    varianteId,
    slug: dato.slug,
    nombre: dato.nombre,
    variante,
    precio: dato.precio,
    cantidad: limitarCantidad(dato.cantidad),
  };
}

/**
 * Lee el carrito guardado en el navegador. Nunca lanza: un texto ausente o JSON roto da un carrito vacío,
 * las líneas corruptas se descartan y las repetidas se unen (cantidad con tope en 99).
 */
export function leerCarritoGuardado(crudo: string | null | undefined): LineaCarrito[] {
  if (!crudo) return [];
  let datos: unknown;
  try {
    datos = JSON.parse(crudo);
  } catch {
    return [];
  }
  if (!Array.isArray(datos)) return [];

  let lineas: LineaCarrito[] = [];
  for (const elemento of datos) {
    const linea = leerLinea(elemento);
    if (linea) lineas = agregarLinea(lineas, linea);
  }
  return lineas;
}

export function serializarCarrito(lineas: readonly LineaCarrito[]): string {
  return JSON.stringify(lineas);
}
