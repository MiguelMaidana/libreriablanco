import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Categoria, ImagenProducto, ProductoDetalle, ProductoTarjeta, Variante } from "@/types/catalogo";
import { escaparLike, palabrasDeBusqueda } from "@/utils/busqueda";
import { registrarError, type Resultado } from "@/utils/errores";
import { ajustarPagina, rangoDePagina, TAMANO_PAGINA, totalPaginas } from "@/utils/paginacion";
import type { ParametrosTienda } from "@/utils/tienda-params";

// Solo las columnas necesarias: la tarjeta no pide `sku`.
const COLUMNAS_TARJETA =
  "id,slug,name,brand,image_path,price,promo_price,effective_price,national_net_price,is_offer,is_new,is_available,has_variants,category_name,category_icon";
const COLUMNAS_DETALLE = `${COLUMNAS_TARJETA},description,sku,category_slug,author,publisher,isbn`;
const PRODUCTOS_POR_BLOQUE = 4;

export type BloquesInicio = {
  destacados: ProductoTarjeta[];
  ofertas: ProductoTarjeta[];
  novedades: ProductoTarjeta[];
};

export type PaginaDeProductos = {
  productos: ProductoTarjeta[];
  total: number;
  pagina: number;
  totalPaginas: number;
};

export async function obtenerCategorias(): Promise<Resultado<Categoria[]>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("categories")
      .select("id,slug,name,icon")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    if (error) {
      registrarError("catalogo.categorias", error);
      return { ok: false };
    }
    return { ok: true, data: (data ?? []) as Categoria[] };
  } catch (error) {
    registrarError("catalogo.categorias", error);
    return { ok: false };
  }
}

/** Destacados (curación manual), Ofertas y Novedades: 4 como máximo cada uno. Todo o nada. */
export async function obtenerBloquesInicio(): Promise<Resultado<BloquesInicio>> {
  try {
    const supabase = await createClient();
    const [destacados, ofertas, novedades] = await Promise.all([
      supabase
        .from("catalog_products")
        .select(COLUMNAS_TARJETA)
        .eq("is_featured", true)
        .order("featured_order", { ascending: true, nullsFirst: false })
        .order("name_sort", { ascending: true })
        .order("slug", { ascending: true })
        .limit(PRODUCTOS_POR_BLOQUE),
      supabase
        .from("catalog_products")
        .select(COLUMNAS_TARJETA)
        .eq("is_offer", true)
        .order("created_at", { ascending: false })
        .order("slug", { ascending: true })
        .limit(PRODUCTOS_POR_BLOQUE),
      supabase
        .from("catalog_products")
        .select(COLUMNAS_TARJETA)
        .eq("is_new", true)
        .order("created_at", { ascending: false })
        .order("slug", { ascending: true })
        .limit(PRODUCTOS_POR_BLOQUE),
    ]);

    for (const respuesta of [destacados, ofertas, novedades]) {
      if (respuesta.error) {
        registrarError("catalogo.bloques-inicio", respuesta.error);
        return { ok: false };
      }
    }

    return {
      ok: true,
      data: {
        destacados: (destacados.data ?? []) as ProductoTarjeta[],
        ofertas: (ofertas.data ?? []) as ProductoTarjeta[],
        novedades: (novedades.data ?? []) as ProductoTarjeta[],
      },
    };
  } catch (error) {
    registrarError("catalogo.bloques-inicio", error);
    return { ok: false };
  }
}

type Filtro = { tipo: "eq" | "ilike"; columna: string; valor: string };

/** Filtros de la tienda: una sola definición que se aplica al conteo y a la página. */
function filtrosDeTienda(params: ParametrosTienda): Filtro[] {
  const filtros: Filtro[] = [];
  if (params.categoria) filtros.push({ tipo: "eq", columna: "category_slug", valor: params.categoria });
  for (const palabra of palabrasDeBusqueda(params.q)) {
    filtros.push({ tipo: "ilike", columna: "search_text", valor: `%${escaparLike(palabra)}%` });
  }
  return filtros;
}

/** Búsqueda, filtro por categoría, orden y paginación del lado del servidor (conteo + página). */
export async function buscarProductos(params: ParametrosTienda): Promise<Resultado<PaginaDeProductos>> {
  try {
    const supabase = await createClient();
    const filtros = filtrosDeTienda(params);

    let conteo = supabase.from("catalog_products").select("id", { count: "exact", head: true });
    for (const filtro of filtros) {
      conteo = filtro.tipo === "eq" ? conteo.eq(filtro.columna, filtro.valor) : conteo.ilike(filtro.columna, filtro.valor);
    }
    const respuestaConteo = await conteo;
    if (respuestaConteo.error) {
      registrarError("catalogo.buscar.conteo", respuestaConteo.error);
      return { ok: false };
    }
    const total = respuestaConteo.count ?? 0;
    const pagina = ajustarPagina(params.pagina, total);
    const { desde, hasta } = rangoDePagina(pagina, TAMANO_PAGINA);

    let lista = supabase.from("catalog_products").select(COLUMNAS_TARJETA);
    for (const filtro of filtros) {
      lista = filtro.tipo === "eq" ? lista.eq(filtro.columna, filtro.valor) : lista.ilike(filtro.columna, filtro.valor);
    }

    // El slug va siempre al final: el orden es total y estable entre páginas.
    switch (params.orden) {
      case "precio-asc":
        lista = lista.order("effective_price", { ascending: true }).order("name_sort", { ascending: true });
        break;
      case "precio-desc":
        lista = lista.order("effective_price", { ascending: false }).order("name_sort", { ascending: true });
        break;
      case "nombre":
        lista = lista.order("name_sort", { ascending: true });
        break;
      case "novedades":
        lista = lista.order("is_new", { ascending: false }).order("created_at", { ascending: false });
        break;
      default:
        lista = lista
          .order("is_featured", { ascending: false })
          .order("featured_order", { ascending: true, nullsFirst: false })
          .order("name_sort", { ascending: true });
    }
    lista = lista.order("slug", { ascending: true }).range(desde, hasta);

    const respuestaLista = await lista;
    if (respuestaLista.error) {
      registrarError("catalogo.buscar.pagina", respuestaLista.error);
      return { ok: false };
    }

    return {
      ok: true,
      data: {
        productos: (respuestaLista.data ?? []) as ProductoTarjeta[],
        total,
        pagina,
        totalPaginas: totalPaginas(total),
      },
    };
  } catch (error) {
    registrarError("catalogo.buscar", error);
    return { ok: false };
  }
}

/** Producto visible por slug (`data: null` si no existe, no está publicado o está inactivo). */
export const obtenerProductoPorSlug = cache(async (slug: string): Promise<Resultado<ProductoDetalle | null>> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("catalog_products").select(COLUMNAS_DETALLE).eq("slug", slug).maybeSingle();
    if (error) {
      registrarError("catalogo.producto", error);
      return { ok: false };
    }
    return { ok: true, data: (data as ProductoDetalle | null) ?? null };
  } catch (error) {
    registrarError("catalogo.producto", error);
    return { ok: false };
  }
});

/** Fotos de un producto visible, en orden (cliente anónimo: la RLS solo muestra las de productos publicados y activos). */
export async function obtenerImagenesProducto(productId: string): Promise<Resultado<ImagenProducto[]>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("product_images")
      .select("path,alt_text,sort_order")
      .eq("product_id", productId)
      .order("sort_order", { ascending: true });
    if (error) {
      registrarError("catalogo.imagenes", error);
      return { ok: false };
    }
    return { ok: true, data: (data ?? []) as ImagenProducto[] };
  } catch (error) {
    registrarError("catalogo.imagenes", error);
    return { ok: false };
  }
}

export async function obtenerVariantes(productId: string): Promise<Resultado<Variante[]>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("product_variants")
      .select("id,attribute_name,value,is_available,sort_order")
      .eq("product_id", productId)
      .order("sort_order", { ascending: true })
      .order("value", { ascending: true });
    if (error) {
      registrarError("catalogo.variantes", error);
      return { ok: false };
    }
    return { ok: true, data: (data ?? []) as Variante[] };
  } catch (error) {
    registrarError("catalogo.variantes", error);
    return { ok: false };
  }
}
