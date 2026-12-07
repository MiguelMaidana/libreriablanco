import Link from "next/link";
import { CLASE_ACCION, CLASE_ACCION_PRIMARIA } from "@/components/admin/estilos-acciones";
import { FILTROS_PRODUCTOS } from "@/lib/content/catalogo-admin";
import type { FiltrosProductos as Filtros } from "@/types/catalogo-admin";
import { armarHrefProductos } from "@/utils/productos-params";

type Props = {
  filtros: Filtros;
  categorias: { slug: string; nombre: string }[];
};

const CLASE_CONTROL =
  "min-h-11 w-full rounded-md border border-input bg-card px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring";

/**
 * Buscador, categoría y filtros rápidos. Es un formulario GET: el estado vive en la URL (se puede compartir y funciona con el
 * botón Atrás). Los filtros rápidos son enlaces que conservan la búsqueda y la categoría.
 */
export function FiltrosProductos({ filtros, categorias }: Props) {
  const hayFiltros = filtros.q !== "" || filtros.categoria !== null || filtros.estado !== "todos";

  return (
    <div className="flex flex-col gap-4">
      <form method="get" action="/admin/productos" role="search" aria-label="Buscar productos" className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <label htmlFor="buscador-productos" className="text-sm font-semibold">
              Buscar
            </label>
            <input
              id="buscador-productos"
              name="q"
              type="search"
              defaultValue={filtros.q}
              maxLength={100}
              placeholder="Nombre, marca, SKU, autor o ISBN"
              autoComplete="off"
              className={CLASE_CONTROL}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="filtro-categoria" className="text-sm font-semibold">
              Categoría
            </label>
            <select id="filtro-categoria" name="categoria" defaultValue={filtros.categoria ?? ""} className={CLASE_CONTROL}>
              <option value="">Todas</option>
              {categorias.map((categoria) => (
                <option key={categoria.slug} value={categoria.slug}>
                  {categoria.nombre}
                </option>
              ))}
            </select>
          </div>
        </div>
        {filtros.estado !== "todos" ? <input type="hidden" name="estado" value={filtros.estado} /> : null}
        <div className="flex items-end gap-2">
          <button type="submit" className={CLASE_ACCION_PRIMARIA}>
            Buscar
          </button>
          {hayFiltros ? (
            <Link href="/admin/productos" className={CLASE_ACCION}>
              Limpiar
            </Link>
          ) : null}
        </div>
      </form>

      <nav aria-label="Filtros rápidos" className="flex flex-wrap gap-2">
        {FILTROS_PRODUCTOS.map((filtro) => {
          const activo = filtro.valor === filtros.estado;
          return (
            <Link
              key={filtro.valor}
              href={armarHrefProductos({ q: filtros.q, categoria: filtros.categoria, estado: filtro.valor })}
              aria-current={activo ? "true" : undefined}
              className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                activo ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-secondary"
              }`}
            >
              {filtro.etiqueta}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
