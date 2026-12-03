import type { OrdenTienda } from "@/types/catalogo";
import { LARGO_MAXIMO_BUSQUEDA } from "./busqueda";
import { eliminarCaracteresDeControl } from "./texto";

export const ORDENES: readonly OrdenTienda[] = ["destacados", "precio-asc", "precio-desc", "nombre", "novedades"];
export const ORDEN_POR_DEFECTO: OrdenTienda = "destacados";

export const ETIQUETAS_ORDEN: Record<OrdenTienda, string> = {
  destacados: "Destacados",
  "precio-asc": "Precio: menor a mayor",
  "precio-desc": "Precio: mayor a menor",
  nombre: "Nombre A-Z",
  novedades: "Novedades",
};

export type ParametrosTienda = {
  q: string;
  categoria: string | null;
  orden: OrdenTienda;
  pagina: number;
};

export type SearchParamsCrudos = Record<string, string | string[] | undefined>;

function primerValor(valor: string | string[] | undefined): string | undefined {
  return Array.isArray(valor) ? valor[0] : valor;
}

/**
 * Lee los parámetros de `/tienda`. Cualquier valor inválido o repetido vuelve al valor por defecto
 * (un parámetro repetido toma el primer valor); nunca lanza.
 */
export function leerParametrosTienda(
  searchParams: SearchParamsCrudos,
  categoriasValidas: readonly string[],
): ParametrosTienda {
  // Sin caracteres de control (`?q=%00` equivale a una búsqueda vacía) antes de recortar.
  const q = eliminarCaracteresDeControl(primerValor(searchParams.q) ?? "")
    .trim()
    .slice(0, LARGO_MAXIMO_BUSQUEDA)
    .trim();

  const categoriaCruda = primerValor(searchParams.categoria);
  const categoria = categoriaCruda !== undefined && categoriasValidas.includes(categoriaCruda) ? categoriaCruda : null;

  const ordenCrudo = primerValor(searchParams.orden);
  const orden = ORDENES.find((valor) => valor === ordenCrudo) ?? ORDEN_POR_DEFECTO;

  const paginaCruda = primerValor(searchParams.pagina);
  let pagina = 1;
  if (paginaCruda !== undefined && /^\d+$/.test(paginaCruda)) {
    const numero = Number(paginaCruda);
    if (Number.isSafeInteger(numero) && numero >= 1) pagina = numero;
  }

  return { q, categoria, orden, pagina };
}

/** Arma el enlace a `/tienda` omitiendo los valores por defecto. */
export function armarHrefTienda(params: Partial<ParametrosTienda> = {}): string {
  const consulta = new URLSearchParams();
  if (params.q && params.q.trim().length > 0) consulta.set("q", params.q.trim());
  if (params.categoria) consulta.set("categoria", params.categoria);
  if (params.orden && params.orden !== ORDEN_POR_DEFECTO) consulta.set("orden", params.orden);
  if (params.pagina && params.pagina > 1) consulta.set("pagina", String(params.pagina));
  const texto = consulta.toString();
  return texto ? `/tienda?${texto}` : "/tienda";
}
