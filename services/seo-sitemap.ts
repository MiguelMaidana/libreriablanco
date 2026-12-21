import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/supabase/env";
import type { EntornoSeo } from "@/lib/seo/site-url";
import { siteUrlSeo } from "@/lib/seo/site-url";

const TAMANO_BLOQUE = 500;
const RUTAS_INFORMATIVAS = ["/contacto", "/faq", "/privacidad", "/terminos-y-condiciones", "/arrepentimiento", "/libro-de-quejas"] as const;

export type SitemapReaders = {
  categorias: () => Promise<string[]>;
  productos: () => Promise<string[]>;
};

export type ResultadoSitemap =
  | { status: 404; urls: [] }
  | { status: 500; urls: []; error: Error }
  | { status: 200; urls: string[] };

export async function componerSitemap(entorno: EntornoSeo, lectores: SitemapReaders): Promise<ResultadoSitemap> {
  if (entorno.vercelEnv !== "production") return { status: 404, urls: [] };
  const base = siteUrlSeo(entorno);
  if (!base) return { status: 500, urls: [], error: new Error("SITE_URL inválida para sitemap") };
  try {
    const [categorias, productos] = await Promise.all([lectores.categorias(), lectores.productos()]);
    const rutas = ["/", "/tienda", ...categorias.map((slug) => `/tienda?categoria=${encodeURIComponent(slug)}`), ...productos.map((slug) => `/producto/${encodeURIComponent(slug)}`), ...RUTAS_INFORMATIVAS];
    return { status: 200, urls: rutas.map((ruta) => ruta === "/" ? base.origin : new URL(ruta, base).toString()) };
  } catch (error) {
    return { status: 500, urls: [], error: error instanceof Error ? error : new Error("No se pudo leer el sitemap") };
  }
}

export async function leerTodasLasPaginas(
  pagina: (desde: number, hasta: number) => Promise<{ slugs: string[]; cantidad: number }>,
): Promise<string[]> {
  const slugs: string[] = [];
  for (let desde = 0; ; desde += TAMANO_BLOQUE) {
    const resultado = await pagina(desde, desde + TAMANO_BLOQUE - 1);
    slugs.push(...resultado.slugs);
    if (resultado.cantidad < TAMANO_BLOQUE) return slugs;
  }
}

async function leerPaginas(tabla: "categories" | "catalog_products"): Promise<string[]> {
  const supabase = createSupabaseClient(getSupabaseUrl(), getSupabaseAnonKey(), { auth: { persistSession: false, autoRefreshToken: false } });
  return leerTodasLasPaginas(async (desde, hasta) => {
    const { data, error } = await supabase.from(tabla).select("slug").order("id", { ascending: true }).range(desde, hasta);
    if (error) throw error;
    const slugs = (data ?? []).map((fila) => fila.slug);
    return { slugs, cantidad: slugs.length };
  });
}

export const lectoresSitemap: SitemapReaders = {
  categorias: () => leerPaginas("categories"),
  productos: () => leerPaginas("catalog_products"),
};

export function xmlSitemap(urls: readonly string[]): string {
  const escapar = (valor: string) => valor.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((url) => `<url><loc>${escapar(url)}</loc></url>`).join("")}</urlset>`;
}
