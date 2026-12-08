import "server-only";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import type {
  AlicuotaIva,
  CampoHistorial,
  CategoriaAdmin,
  EntradaHistorial,
  FiltrosProductos,
  FilaProducto,
  ListaProductosAdmin,
  OpcionCategoria,
  ProductoAdmin,
} from "@/types/catalogo-admin";
import { escaparLike, palabrasDeBusqueda } from "@/utils/busqueda";
import { registrarError, type Resultado } from "@/utils/errores";
import { ajustarPagina, rangoDePagina, TAMANO_PAGINA } from "@/utils/paginacion";
import { claveNormalizada } from "@/lib/validations/catalogo-admin";
import { llamarRpc } from "./admin-datos";
import type { DependenciasCatalogo } from "./admin-catalogo";
import { leerCabeceraPorHttp, type DependenciasFotos, type LecturaCabecera } from "./admin-fotos";
import type { DependenciasPlanilla, ProductoExistentePlanilla } from "./admin-planilla";

/**
 * Acceso real a los datos del catálogo del panel con la service role (solo servidor; nunca desde un Client Component).
 * Es el único archivo del catálogo que usa `crearClienteAdmin`. Las operaciones de Storage reciben únicamente el path
 * canónico que devolvió la base (confirmar y descartar resuelven la reserva antes). No registra datos personales ni costos.
 */

const BUCKET_FOTOS = "product-images";
const TIEMPO_MAXIMO_LECTURA_MS = 10_000;

// --- Lista de productos ----------------------------------------------------------------------------------------------------

type FilaVistaProducto = {
  id: string;
  name: string;
  brand: string | null;
  sku: string | null;
  category_id: string;
  category_name: string;
  category_is_active: boolean;
  price: number | string;
  promo_price: number | string | null;
  image_path: string | null;
  is_published: boolean;
  is_active: boolean;
  is_available_effective: boolean;
  is_featured: boolean;
  is_new: boolean;
  has_variants: boolean;
};

const COLUMNAS_LISTA =
  "id,name,brand,sku,category_id,category_name,category_is_active,price,promo_price,image_path,is_published,is_active,is_available_effective,is_featured,is_new,has_variants";

function numero(valor: number | string): number {
  return typeof valor === "number" ? valor : Number(valor);
}

function aFilaProducto(fila: FilaVistaProducto): FilaProducto {
  return {
    id: fila.id,
    nombre: fila.name,
    marca: fila.brand,
    sku: fila.sku,
    categoriaId: fila.category_id,
    categoriaNombre: fila.category_name,
    categoriaActiva: fila.category_is_active,
    precio: numero(fila.price),
    oferta: fila.promo_price === null ? null : numero(fila.promo_price),
    rutaImagen: fila.image_path,
    publicado: fila.is_published,
    activo: fila.is_active,
    disponible: fila.is_available_effective,
    destacado: fila.is_featured,
    novedad: fila.is_new,
    tieneVariantes: fila.has_variants,
  };
}

type FiltroVista = { tipo: "eq"; columna: string; valor: string | boolean } | { tipo: "ilike"; columna: string; valor: string };

/** Filtros de la lista (D-13): "Todos" y los filtros rápidos son solo de activos; "Deshabilitados" son los inactivos. */
function filtrosDeVista(filtros: FiltrosProductos, categoriaId: string | null): FiltroVista[] {
  const lista: FiltroVista[] = [];
  if (categoriaId) lista.push({ tipo: "eq", columna: "category_id", valor: categoriaId });
  lista.push({ tipo: "eq", columna: "is_active", valor: filtros.estado !== "deshabilitados" });
  if (filtros.estado === "publicados") lista.push({ tipo: "eq", columna: "is_published", valor: true });
  if (filtros.estado === "no-publicados") lista.push({ tipo: "eq", columna: "is_published", valor: false });
  if (filtros.estado === "no-disponibles") lista.push({ tipo: "eq", columna: "is_available_effective", valor: false });
  if (filtros.estado === "destacados") lista.push({ tipo: "eq", columna: "is_featured", valor: true });
  for (const palabra of palabrasDeBusqueda(filtros.q)) lista.push({ tipo: "ilike", columna: "search_text", valor: `%${escaparLike(palabra)}%` });
  return lista;
}

/** Lista paginada y filtrada (D-13: "Todos" son los activos; "Deshabilitados" son los inactivos). Nunca trae costos. */
export async function listarProductosAdmin(filtros: FiltrosProductos): Promise<Resultado<ListaProductosAdmin>> {
  try {
    const admin = crearClienteAdmin();

    let categoriaId: string | null = null;
    if (filtros.categoria) {
      const { data, error } = await admin.from("categories").select("id").eq("slug", filtros.categoria).maybeSingle();
      if (error) throw new Error(`No se pudo leer la categoría (${error.code ?? "sin código"})`);
      if (!data) return { ok: true, data: { filas: [], total: 0, pagina: 1 } };
      categoriaId = (data as { id: string }).id;
    }

    const filtrosVista = filtrosDeVista(filtros, categoriaId);

    let conteo = admin.from("admin_products_view").select("id", { count: "exact", head: true });
    for (const filtro of filtrosVista) conteo = filtro.tipo === "eq" ? conteo.eq(filtro.columna, filtro.valor) : conteo.ilike(filtro.columna, String(filtro.valor));
    const respuestaConteo = await conteo;
    if (respuestaConteo.error) throw new Error(`No se pudieron contar los productos (${respuestaConteo.error.code ?? "sin código"})`);
    const total = respuestaConteo.count ?? 0;
    const pagina = ajustarPagina(filtros.pagina, total);
    const { desde, hasta } = rangoDePagina(pagina);

    let consulta = admin.from("admin_products_view").select(COLUMNAS_LISTA);
    for (const filtro of filtrosVista) consulta = filtro.tipo === "eq" ? consulta.eq(filtro.columna, filtro.valor) : consulta.ilike(filtro.columna, String(filtro.valor));
    const lista = await consulta.order("name_sort", { ascending: true }).order("id", { ascending: true }).range(desde, hasta);
    if (lista.error) throw new Error(`No se pudieron leer los productos (${lista.error.code ?? "sin código"})`);

    return { ok: true, data: { filas: ((lista.data ?? []) as unknown as FilaVistaProducto[]).map(aFilaProducto), total, pagina } };
  } catch (falla) {
    registrarError("admin-catalogo-datos.listarProductos", falla);
    return { ok: false };
  }
}

// --- Un producto -----------------------------------------------------------------------------------------------------------

type FilaProductoCompleto = {
  id: string;
  slug: string;
  name: string;
  category_id: string;
  description: string | null;
  brand: string | null;
  sku: string | null;
  isbn: string | null;
  barcode: string | null;
  author: string | null;
  publisher: string | null;
  price: number | string;
  promo_price: number | string | null;
  vat_rate: number | string;
  is_published: boolean;
  is_active: boolean;
  is_available: boolean;
  is_featured: boolean;
  featured_order: number | null;
  is_new: boolean;
};

const COLUMNAS_PRODUCTO =
  "id,slug,name,category_id,description,brand,sku,isbn,barcode,author,publisher,price,promo_price,vat_rate,is_published,is_active,is_available,is_featured,featured_order,is_new";

function aAlicuota(valor: number | string): AlicuotaIva {
  const n = numero(valor);
  return n === 10.5 ? 10.5 : n === 0 ? 0 : 21;
}

/** Producto completo para el formulario. `conCosto` solo con Precios -> Ver: sin él `costo` queda `undefined`. */
export async function obtenerProductoAdmin(id: string, conCosto: boolean): Promise<Resultado<ProductoAdmin | null>> {
  try {
    const admin = crearClienteAdmin();
    const { data, error } = await admin.from("products").select(COLUMNAS_PRODUCTO).eq("id", id).maybeSingle();
    if (error) throw new Error(`No se pudo leer el producto (${error.code ?? "sin código"})`);
    if (!data) return { ok: true, data: null };
    const fila = data as unknown as FilaProductoCompleto;

    const [variantes, fotos, costo] = await Promise.all([
      admin.from("product_variants").select("id,attribute_name,value,is_available,sort_order").eq("product_id", id).order("sort_order").order("value"),
      admin.from("product_images").select("path,alt_text,sort_order").eq("product_id", id).order("sort_order"),
      conCosto ? admin.from("product_costs").select("cost").eq("product_id", id).maybeSingle() : Promise.resolve(null),
    ]);
    if (variantes.error) throw new Error(`No se pudieron leer las variantes (${variantes.error.code ?? "sin código"})`);
    if (fotos.error) throw new Error(`No se pudieron leer las fotos (${fotos.error.code ?? "sin código"})`);
    if (costo && costo.error) throw new Error(`No se pudo leer el costo (${costo.error.code ?? "sin código"})`);

    const filaCosto = costo && costo.data ? (costo.data as { cost: number | string }) : null;
    const filasVariante = (variantes.data ?? []) as { id: string; attribute_name: string; value: string; is_available: boolean }[];
    return {
      ok: true,
      data: {
        id: fila.id,
        slug: fila.slug,
        nombre: fila.name,
        categoriaId: fila.category_id,
        descripcion: fila.description ?? "",
        marca: fila.brand ?? "",
        sku: fila.sku ?? "",
        isbn: fila.isbn ?? "",
        codigoBarras: fila.barcode ?? "",
        autor: fila.author ?? "",
        editorial: fila.publisher ?? "",
        precio: numero(fila.price),
        oferta: fila.promo_price === null ? null : numero(fila.promo_price),
        costo: conCosto ? (filaCosto ? numero(filaCosto.cost) : null) : undefined,
        alicuota: aAlicuota(fila.vat_rate),
        publicado: fila.is_published,
        activo: fila.is_active,
        disponible: fila.is_available,
        destacado: fila.is_featured,
        prioridad: fila.featured_order,
        novedad: fila.is_new,
        atributo: filasVariante[0]?.attribute_name ?? "",
        variantes: filasVariante.map((variante) => ({ id: variante.id, valor: variante.value, disponible: variante.is_available })),
        fotos: ((fotos.data ?? []) as { path: string; alt_text: string | null }[]).map((foto) => ({ path: foto.path, alt: foto.alt_text ?? "" })),
      },
    };
  } catch (falla) {
    registrarError("admin-catalogo-datos.obtenerProducto", falla);
    return { ok: false };
  }
}

type FilaHistorial = {
  id: number;
  field: CampoHistorial;
  old_value: number | string | null;
  new_value: number | string | null;
  changed_at: string;
  admin_profiles: { full_name: string } | { full_name: string }[] | null;
};

/** Historial de precio, oferta y costo. Solo se llama con Precios -> Ver. */
export async function obtenerHistorialPrecios(productoId: string): Promise<Resultado<EntradaHistorial[]>> {
  try {
    const admin = crearClienteAdmin();
    const { data, error } = await admin
      .from("product_price_history")
      .select("id,field,old_value,new_value,changed_at,admin_profiles(full_name)")
      .eq("product_id", productoId)
      .order("changed_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(100);
    if (error) throw new Error(`No se pudo leer el historial (${error.code ?? "sin código"})`);
    return {
      ok: true,
      data: ((data ?? []) as unknown as FilaHistorial[]).map((fila) => {
        const persona = Array.isArray(fila.admin_profiles) ? fila.admin_profiles[0] : fila.admin_profiles;
        return {
          id: fila.id,
          fecha: fila.changed_at,
          persona: persona?.full_name ?? "—",
          campo: fila.field,
          antes: fila.old_value === null ? null : numero(fila.old_value),
          despues: fila.new_value === null ? null : numero(fila.new_value),
        };
      }),
    };
  } catch (falla) {
    registrarError("admin-catalogo-datos.historial", falla);
    return { ok: false };
  }
}

// --- Categorías ------------------------------------------------------------------------------------------------------------

type FilaCategoria = { id: string; slug: string; name: string; icon: string | null; sort_order: number; is_active: boolean };

async function contarProductosDeCategoria(categoriaId: string): Promise<number> {
  const admin = crearClienteAdmin();
  const { count, error } = await admin.from("products").select("id", { count: "exact", head: true }).eq("category_id", categoriaId);
  if (error) throw new Error(`No se pudieron contar los productos (${error.code ?? "sin código"})`);
  return count ?? 0;
}

async function contarProductosVisiblesDeCategoria(categoriaId: string): Promise<number> {
  const admin = crearClienteAdmin();
  const { count, error } = await admin
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("category_id", categoriaId)
    .eq("is_published", true)
    .eq("is_active", true);
  if (error) throw new Error(`No se pudieron contar los productos visibles (${error.code ?? "sin código"})`);
  return count ?? 0;
}

function aCategoria(fila: FilaCategoria, productos: number, productosVisibles?: number): CategoriaAdmin {
  return {
    id: fila.id,
    slug: fila.slug,
    nombre: fila.name,
    icono: fila.icon,
    orden: fila.sort_order,
    activa: fila.is_active,
    productos,
    ...(productosVisibles === undefined ? {} : { productosVisibles }),
  };
}

export async function listarCategoriasAdmin(): Promise<Resultado<CategoriaAdmin[]>> {
  try {
    const admin = crearClienteAdmin();
    const { data, error } = await admin.from("categories").select("id,slug,name,icon,sort_order,is_active").order("sort_order").order("name");
    if (error) throw new Error(`No se pudieron leer las categorías (${error.code ?? "sin código"})`);
    const filas = (data ?? []) as FilaCategoria[];
    const conteos = await Promise.all(
      filas.map(async (fila) => Promise.all([contarProductosDeCategoria(fila.id), contarProductosVisiblesDeCategoria(fila.id)])),
    );
    return {
      ok: true,
      data: filas.map((fila, indice) => aCategoria(fila, conteos[indice]?.[0] ?? 0, conteos[indice]?.[1] ?? 0)),
    };
  } catch (falla) {
    registrarError("admin-catalogo-datos.listarCategorias", falla);
    return { ok: false };
  }
}

export async function obtenerCategoriaAdmin(id: string): Promise<Resultado<CategoriaAdmin | null>> {
  try {
    const admin = crearClienteAdmin();
    const { data, error } = await admin.from("categories").select("id,slug,name,icon,sort_order,is_active").eq("id", id).maybeSingle();
    if (error) throw new Error(`No se pudo leer la categoría (${error.code ?? "sin código"})`);
    if (!data) return { ok: true, data: null };
    const [productos, productosVisibles] = await Promise.all([contarProductosDeCategoria(id), contarProductosVisiblesDeCategoria(id)]);
    return { ok: true, data: aCategoria(data as FilaCategoria, productos, productosVisibles) };
  } catch (falla) {
    registrarError("admin-catalogo-datos.obtenerCategoria", falla);
    return { ok: false };
  }
}

/** Categorías para el selector del formulario y los filtros (activas e inactivas, con su estado). */
export async function listarOpcionesDeCategoria(): Promise<Resultado<(OpcionCategoria & { slug: string })[]>> {
  try {
    const admin = crearClienteAdmin();
    const { data, error } = await admin.from("categories").select("id,slug,name,is_active").order("sort_order").order("name");
    if (error) throw new Error(`No se pudieron leer las categorías (${error.code ?? "sin código"})`);
    return {
      ok: true,
      data: ((data ?? []) as { id: string; slug: string; name: string; is_active: boolean }[]).map((fila) => ({
        id: fila.id,
        slug: fila.slug,
        nombre: fila.name,
        activa: fila.is_active,
      })),
    };
  } catch (falla) {
    registrarError("admin-catalogo-datos.opcionesCategoria", falla);
    return { ok: false };
  }
}

// --- Conteos del inicio (RF-43) -------------------------------------------------------------------------------------------

async function contar(tabla: "products" | "categories", activos: boolean): Promise<number | null> {
  try {
    const admin = crearClienteAdmin();
    let consulta = admin.from(tabla).select("id", { count: "exact", head: true });
    if (activos) consulta = consulta.eq("is_active", true);
    const { count, error } = await consulta;
    if (error) throw new Error(`No se pudo contar (${error.code ?? "sin código"})`);
    return count ?? 0;
  } catch (falla) {
    registrarError(`admin-catalogo-datos.contar.${tabla}`, falla);
    return null;
  }
}

/** Productos activos (los deshabilitados no cuentan). `null` si la consulta falla. */
export function contarProductosActivos(): Promise<number | null> {
  return contar("products", true);
}

/** RF-43: productos publicados, activos y bajo una categoría activa; cada producto cuenta una sola vez. */
export async function contarProductosPublicadosVisibles(): Promise<number | null> {
  try {
    const admin = crearClienteAdmin();
    const { count, error } = await admin.from("admin_products_view").select("id", { count: "exact", head: true })
      .eq("is_published", true).eq("is_active", true).eq("category_is_active", true);
    if (error) throw error;
    return count ?? 0;
  } catch (falla) {
    registrarError("admin-catalogo-datos.contar.publicados", falla);
    return null;
  }
}

/** RF-43: productos publicados pero no disponibles en la tienda, según la disponibilidad efectiva del view. */
export async function contarProductosPublicadosNoDisponibles(): Promise<number | null> {
  try {
    const admin = crearClienteAdmin();
    const { count, error } = await admin.from("admin_products_view").select("id", { count: "exact", head: true })
      .eq("is_published", true).eq("is_active", true).eq("category_is_active", true).eq("is_available_effective", false);
    if (error) throw error;
    return count ?? 0;
  } catch (falla) {
    registrarError("admin-catalogo-datos.contar.no-disponibles", falla);
    return null;
  }
}

/** Categorías activas. `null` si la consulta falla. */
export function contarCategoriasActivas(): Promise<number | null> {
  return contar("categories", true);
}

// --- Dependencias reales de los servicios --------------------------------------------------------------------------------

export const depsCatalogo: DependenciasCatalogo = { rpc: llamarRpc, registrarError };

// Storage -------------------------------------------------------------------------------------------------------------------

async function firmarSubida(path: string): Promise<{ ok: true; token: string } | { ok: false }> {
  const admin = crearClienteAdmin();
  const { data, error } = await admin.storage.from(BUCKET_FOTOS).createSignedUploadUrl(path, { upsert: false });
  if (error || !data) {
    registrarError("admin-catalogo-datos.firmarSubida", error ?? "sin datos");
    return { ok: false };
  }
  return { ok: true, token: data.token };
}

/**
 * Lee SOLO los primeros 16 bytes del objeto sobre la URL pública (el bucket es público y la ruta es un uuid que no se puede
 * sobrescribir con `upsert: false`). Recibe únicamente un path canónico.
 */
async function leerCabecera(path: string): Promise<LecturaCabecera> {
  const admin = crearClienteAdmin();
  const { data } = admin.storage.from(BUCKET_FOTOS).getPublicUrl(path);
  return leerCabeceraPorHttp(data.publicUrl, fetch, TIEMPO_MAXIMO_LECTURA_MS);
}

async function borrarObjetos(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const admin = crearClienteAdmin();
  const { error } = await admin.storage.from(BUCKET_FOTOS).remove(paths);
  if (error) throw new Error(`No se pudieron borrar los archivos (${error.message})`);
}

async function pendientesDeBorrado(): Promise<string[]> {
  const admin = crearClienteAdmin();
  const { data, error } = await admin.from("product_image_uploads").select("path").eq("status", "DELETE").limit(100);
  if (error) throw new Error(`No se pudo leer la cola de borrado (${error.code ?? "sin código"})`);
  return ((data ?? []) as { path: string }[]).map((fila) => fila.path);
}

export const depsFotos: DependenciasFotos = {
  rpc: llamarRpc,
  firmarSubida,
  leerCabecera,
  borrarObjetos,
  pendientesDeBorrado,
  registrarError,
};

// Planilla ------------------------------------------------------------------------------------------------------------------

async function nombresCategoriasActivas(): Promise<string[]> {
  const admin = crearClienteAdmin();
  const { data, error } = await admin.from("categories").select("name").eq("is_active", true);
  if (error) throw new Error(`No se pudieron leer las categorías (${error.code ?? "sin código"})`);
  return ((data ?? []) as { name: string }[]).map((fila) => fila.name);
}

type FilaExistente = {
  id: string;
  sku: string | null;
  name: string;
  description: string | null;
  brand: string | null;
  isbn: string | null;
  barcode: string | null;
  author: string | null;
  publisher: string | null;
  price: number | string;
  promo_price: number | string | null;
  vat_rate: number | string;
  is_published: boolean;
  is_available: boolean;
  is_featured: boolean;
  is_new: boolean;
  categories: { name: string } | { name: string }[] | null;
};

const TAMANO_PAGINA_LECTURA = 1000;
const TAMANO_LOTE_IDS = 100;

/**
 * Productos cuyo SKU (sin distinguir mayúsculas ni espacios) está en la lista. Se lee por páginas y se filtra acá porque el
 * índice único se define sobre `lower(btrim(sku))`. El costo solo se pide con `conCostos` (Precios -> Ver).
 */
async function productosPorSku(skus: string[], conCostos: boolean): Promise<ProductoExistentePlanilla[]> {
  const admin = crearClienteAdmin();
  const buscados = new Set(skus.map(claveNormalizada));
  const encontrados: { id: string; fila: FilaExistente }[] = [];

  for (let desde = 0; ; desde += TAMANO_PAGINA_LECTURA) {
    const { data, error } = await admin
      .from("products")
      .select("id,sku,name,description,brand,isbn,barcode,author,publisher,price,promo_price,vat_rate,is_published,is_available,is_featured,is_new,categories(name)")
      .not("sku", "is", null)
      .order("id")
      .range(desde, desde + TAMANO_PAGINA_LECTURA - 1);
    if (error) throw new Error(`No se pudieron leer los productos (${error.code ?? "sin código"})`);
    const filas = (data ?? []) as unknown as FilaExistente[];
    for (const fila of filas) if (fila.sku !== null && buscados.has(claveNormalizada(fila.sku))) encontrados.push({ id: fila.id, fila });
    if (filas.length < TAMANO_PAGINA_LECTURA) break;
  }

  const costos = new Map<string, number>();
  if (conCostos) {
    for (let inicio = 0; inicio < encontrados.length; inicio += TAMANO_LOTE_IDS) {
      const ids = encontrados.slice(inicio, inicio + TAMANO_LOTE_IDS).map((item) => item.id);
      const { data, error } = await admin.from("product_costs").select("product_id,cost").in("product_id", ids);
      if (error) throw new Error(`No se pudieron leer los costos (${error.code ?? "sin código"})`);
      for (const fila of (data ?? []) as { product_id: string; cost: number | string }[]) costos.set(fila.product_id, numero(fila.cost));
    }
  }

  return encontrados.map(({ id, fila }) => {
    const categoria = Array.isArray(fila.categories) ? fila.categories[0] : fila.categories;
    return {
      sku: fila.sku ?? "",
      name: fila.name,
      category: categoria?.name ?? "",
      price: numero(fila.price),
      promo_price: fila.promo_price === null ? null : numero(fila.promo_price),
      cost: conCostos ? (costos.get(id) ?? null) : undefined,
      is_available: fila.is_available,
      is_published: fila.is_published,
      is_featured: fila.is_featured,
      is_new: fila.is_new,
      brand: fila.brand,
      description: fila.description,
      isbn: fila.isbn,
      barcode: fila.barcode,
      author: fila.author,
      publisher: fila.publisher,
      vat_rate: numero(fila.vat_rate),
    };
  });
}

export const depsPlanilla: DependenciasPlanilla = {
  rpc: llamarRpc,
  nombresCategoriasActivas,
  productosPorSku,
  nuevoId: () => crypto.randomUUID(),
  registrarError,
};
