import { FILTROS_PRODUCTOS } from "@/lib/content/catalogo-admin";
import type { EstadoFiltroProductos, FiltrosProductos } from "@/types/catalogo-admin";
import { LARGO_MAXIMO_BUSQUEDA } from "./busqueda";
import { eliminarCaracteresDeControl } from "./texto";

/** Parámetros de la URL de la lista de productos del panel (`q`, `categoria`, `estado`, `pagina`) y armado de enlaces. */

export const ESTADO_POR_DEFECTO: EstadoFiltroProductos = "todos";

type SearchParamsCrudos = Record<string, string | string[] | undefined>;

function primerValor(valor: string | string[] | undefined): string | undefined {
  return Array.isArray(valor) ? valor[0] : valor;
}

/**
 * Lee los parámetros de `/admin/productos`. Un valor inválido o repetido vuelve al valor por defecto (un parámetro repetido
 * toma el primero); nunca lanza. `categoriasValidas` son los slugs que existen.
 */
export function leerParametrosProductos(searchParams: SearchParamsCrudos, categoriasValidas: readonly string[]): FiltrosProductos {
  const q = eliminarCaracteresDeControl(primerValor(searchParams.q) ?? "")
    .trim()
    .slice(0, LARGO_MAXIMO_BUSQUEDA)
    .trim();

  const categoriaCruda = primerValor(searchParams.categoria);
  const categoria = categoriaCruda !== undefined && categoriasValidas.includes(categoriaCruda) ? categoriaCruda : null;

  const estadoCrudo = primerValor(searchParams.estado);
  const estado = FILTROS_PRODUCTOS.find((filtro) => filtro.valor === estadoCrudo)?.valor ?? ESTADO_POR_DEFECTO;

  const paginaCruda = primerValor(searchParams.pagina);
  let pagina = 1;
  if (paginaCruda !== undefined && /^\d+$/.test(paginaCruda)) {
    const numero = Number(paginaCruda);
    if (Number.isSafeInteger(numero) && numero >= 1) pagina = numero;
  }
  return { q, categoria, estado, pagina };
}

/** Arma el enlace a `/admin/productos` omitiendo los valores por defecto. Conserva `q`, `categoria` y `estado`. */
export function armarHrefProductos(params: Partial<FiltrosProductos> = {}): string {
  const consulta = new URLSearchParams();
  if (params.q && params.q.trim().length > 0) consulta.set("q", params.q.trim());
  if (params.categoria) consulta.set("categoria", params.categoria);
  if (params.estado && params.estado !== ESTADO_POR_DEFECTO) consulta.set("estado", params.estado);
  if (params.pagina && params.pagina > 1) consulta.set("pagina", String(params.pagina));
  const texto = consulta.toString();
  return texto ? `/admin/productos?${texto}` : "/admin/productos";
}
