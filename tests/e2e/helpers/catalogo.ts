import { randomBytes, randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { registrarAuditoriaE2e } from "./admin";
import { exigirSupabaseLocal, rest } from "./supabase-local";

/** Todo lo que crean estos specs lleva este prefijo en el nombre: la limpieza borra solo lo propio. */
export const PREFIJO_E2E = `E2E-CAT-${randomBytes(3).toString("hex")}`;
const BUCKET = "product-images";

type Fila = Record<string, unknown>;

const rutasSubidas = new Set<string>();

function filas(json: unknown): Fila[] {
  return Array.isArray(json) ? json.filter((fila): fila is Fila => typeof fila === "object" && fila !== null) : [];
}

function texto(valor: unknown, campo: string): string {
  if (typeof valor !== "string" || !valor) throw new Error(`La respuesta local no contiene ${campo}.`);
  return valor;
}

export function nombreE2e(sufijo: string): string {
  return `${PREFIJO_E2E} ${sufijo}`;
}

export function slugE2e(sufijo: string): string {
  return `${PREFIJO_E2E} ${sufijo}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export type CategoriaE2e = { id: string; nombre: string; slug: string };

export async function crearCategoriaE2e(sufijo: string, opciones: { activa?: boolean; orden?: number } = {}): Promise<CategoriaE2e> {
  exigirSupabaseLocal();
  const nombre = nombreE2e(sufijo);
  const slug = slugE2e(sufijo);
  const creada = await rest("servicio", "POST", "categories?select=id", {
    slug,
    name: nombre,
    sort_order: opciones.orden ?? 900,
    is_active: opciones.activa ?? true,
  });
  if (creada.status >= 300) throw new Error(`No se pudo crear la categoría de prueba (${creada.status}).`);
  return { id: texto(filas(creada.json)[0]?.id, "category id"), nombre, slug };
}

export type ProductoE2e = { id: string; nombre: string; slug: string };

export async function crearProductoE2e(
  sufijo: string,
  categoriaId: string,
  datos: { precio?: number; publicado?: boolean; sku?: string; costo?: number; extra?: Record<string, unknown> } = {},
): Promise<ProductoE2e> {
  exigirSupabaseLocal();
  const nombre = nombreE2e(sufijo);
  const slug = slugE2e(sufijo);
  const creado = await rest("servicio", "POST", "products?select=id", {
    slug,
    name: nombre,
    category_id: categoriaId,
    price: datos.precio ?? 1000,
    sku: datos.sku ?? null,
    is_published: datos.publicado ?? true,
    ...datos.extra,
  });
  if (creado.status >= 300) throw new Error(`No se pudo crear el producto de prueba (${creado.status}).`);
  const id = texto(filas(creado.json)[0]?.id, "product id");
  if (datos.costo !== undefined) {
    const costo = await rest("servicio", "POST", "product_costs", { product_id: id, cost: datos.costo });
    if (costo.status >= 300) throw new Error(`No se pudo crear el costo del producto de prueba (${costo.status}).`);
  }
  return { id, nombre, slug };
}

/** Fila de un producto por nombre, leída con la clave de servicio (null si no existe). */
export async function productoPorNombreE2e(nombre: string): Promise<Fila | null> {
  const respuesta = await rest("servicio", "GET", `products?select=*&name=eq.${encodeURIComponent(nombre)}`);
  if (respuesta.status !== 200) throw new Error(`No se pudo leer el producto de prueba (${respuesta.status}).`);
  return filas(respuesta.json)[0] ?? null;
}

export async function costoDeProductoE2e(productoId: string): Promise<number | null> {
  const respuesta = await rest("servicio", "GET", `product_costs?select=cost&product_id=eq.${productoId}`);
  if (respuesta.status !== 200) throw new Error(`No se pudo leer el costo de prueba (${respuesta.status}).`);
  const fila = filas(respuesta.json)[0];
  return fila ? Number(fila.cost) : null;
}

export async function historialDePreciosE2e(productoId: string): Promise<Fila[]> {
  const respuesta = await rest("servicio", "GET", `product_price_history?select=field,old_value,new_value&product_id=eq.${productoId}&order=id.asc`);
  if (respuesta.status !== 200) throw new Error(`No se pudo leer el historial de prueba (${respuesta.status}).`);
  return filas(respuesta.json);
}

export async function fotosDeProductoE2e(productoId: string): Promise<Fila[]> {
  const respuesta = await rest("servicio", "GET", `product_images?select=path,alt_text,sort_order&product_id=eq.${productoId}&order=sort_order.asc`);
  if (respuesta.status !== 200) throw new Error(`No se pudieron leer las fotos de prueba (${respuesta.status}).`);
  return filas(respuesta.json);
}

/** Agrega una fila de foto (sin archivo real) a un producto de prueba. */
export async function agregarFotoE2e(productoId: string, orden: number, alt: string | null): Promise<string> {
  const ruta = `productos/${randomUUID()}.png`;
  const creada = await rest("servicio", "POST", "product_images", { product_id: productoId, path: ruta, alt_text: alt, sort_order: orden });
  if (creada.status >= 300) throw new Error(`No se pudo crear la foto de prueba (${creada.status}).`);
  return ruta;
}

export function registrarRutaSubidaE2e(ruta: string): void {
  rutasSubidas.add(ruta);
}

/** PNG válido de 1x1 píxel. */
export const PNG_MINIMO = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function borrarObjetoE2e(ruta: string): Promise<void> {
  const origen = exigirSupabaseLocal();
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!clave) throw new Error("Falta la variable de entorno SUPABASE_SERVICE_ROLE_KEY para los e2e.");
  const cabeceras: Record<string, string> = { apikey: clave };
  if (clave.startsWith("eyJ")) cabeceras.Authorization = `Bearer ${clave}`;
  const respuesta = await fetch(`${origen}/storage/v1/object/${BUCKET}/${ruta}`, { method: "DELETE", headers: cabeceras });
  if (respuesta.status < 300 || respuesta.status === 404) return;
  // Storage informa "no existe" con HTTP 400 y `{"statusCode":"404","error":"not_found"}`: un archivo que ya no está no es un error.
  const cuerpo: unknown = await respuesta.json().catch(() => null);
  const yaNoEstaba = typeof cuerpo === "object" && cuerpo !== null && ("error" in cuerpo ? cuerpo.error === "not_found" : false);
  if (!yaNoEstaba) throw new Error(`No se pudo borrar el archivo de prueba (${respuesta.status}).`);
}

/**
 * Borra lo que crearon los specs: reservas de subida de los administradores de prueba, archivos de Storage, productos
 * (con costo, historial, fotos y variantes en cascada) y categorías con el prefijo de esta corrida. Anota la auditoría
 * propia para que `limpiarAdminsE2e` la borre. Debe correr ANTES de `limpiarAdminsE2e`.
 */
export async function limpiarCatalogoE2e(adminIds: readonly string[] = []): Promise<void> {
  exigirSupabaseLocal();
  const patron = `${encodeURIComponent(PREFIJO_E2E)}*`;

  const productos = await rest("servicio", "GET", `products?select=id&name=like.${patron}`);
  const categorias = await rest("servicio", "GET", `categories?select=id&name=like.${patron}`);
  if (productos.status !== 200 || categorias.status !== 200) throw new Error("No se pudieron listar los datos de prueba del catálogo.");
  const idsProductos = filas(productos.json).map((fila) => texto(fila.id, "product id"));
  const idsCategorias = filas(categorias.json).map((fila) => texto(fila.id, "category id"));

  await registrarAuditoriaE2e(adminIds, [...idsProductos, ...idsCategorias]);

  const rutas = new Set(rutasSubidas);
  if (idsProductos.length) {
    const fotos = await rest("servicio", "GET", `product_images?select=path&product_id=in.(${idsProductos.join(",")})`);
    for (const fila of filas(fotos.json)) rutas.add(texto(fila.path, "path"));
  }
  if (adminIds.length) {
    const reservas = await rest("servicio", "GET", `product_image_uploads?select=path&admin_user_id=in.(${adminIds.join(",")})`);
    for (const fila of filas(reservas.json)) rutas.add(texto(fila.path, "path"));
    const borradoReservas = await rest("servicio", "DELETE", `product_image_uploads?admin_user_id=in.(${adminIds.join(",")})`);
    if (borradoReservas.status >= 300) throw new Error(`No se pudieron borrar las reservas de prueba (${borradoReservas.status}).`);
  }

  if (idsProductos.length) {
    const borrado = await rest("servicio", "DELETE", `products?id=in.(${idsProductos.join(",")})`);
    if (borrado.status >= 300) throw new Error(`No se pudieron borrar los productos de prueba (${borrado.status}).`);
  }
  if (idsCategorias.length) {
    const borrado = await rest("servicio", "DELETE", `categories?id=in.(${idsCategorias.join(",")})`);
    if (borrado.status >= 300) throw new Error(`No se pudieron borrar las categorías de prueba (${borrado.status}).`);
  }
  for (const ruta of rutas) await borrarObjetoE2e(ruta);
  rutasSubidas.clear();

  const restantes = await rest("servicio", "GET", `products?select=id&name=like.${patron}`);
  if (restantes.status !== 200 || filas(restantes.json).length) throw new Error("Quedaron productos propios después de la limpieza.");
}

/** Llena el formulario de producto con los datos mínimos (categoría por nombre visible). */
export async function completarProductoMinimoE2e(
  page: Page,
  datos: { nombre: string; categoria: string; precio: string; costo?: string },
): Promise<void> {
  await page.locator("#nombre").fill(datos.nombre);
  await page.locator("#categoriaId").selectOption({ label: datos.categoria });
  if (datos.costo !== undefined) await page.locator("#costo").fill(datos.costo);
  await page.locator("#precio").fill(datos.precio);
}

/** Abre la sección plegable "Más datos" del formulario de producto (SKU, marca, ISBN, autor, editorial) si está cerrada. */
export async function abrirMasDatosE2e(page: Page): Promise<void> {
  const seccion = page.locator("details#mas-datos");
  if ((await seccion.getAttribute("open")) === null) await seccion.locator("summary").click();
  await expect(page.locator("#sku")).toBeVisible();
}
