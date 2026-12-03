import type { Categoria } from "@/types/catalogo";
import { ETIQUETAS_ORDEN, ORDEN_POR_DEFECTO, ORDENES, type ParametrosTienda } from "@/utils/tienda-params";

const CLASE_CAMPO = "w-full rounded-md border border-input bg-card px-3 py-2 text-sm";

/**
 * Búsqueda y filtros como un solo formulario GET (sin JavaScript): enviar siempre vuelve a la página 1
 * porque el formulario nunca envía `pagina`. Los filtros viven en un `<details>` nativo.
 */
export function FiltrosTienda({ params, categorias }: { params: ParametrosTienda; categorias: Categoria[] }) {
  const hayFiltros = params.categoria !== null || params.orden !== ORDEN_POR_DEFECTO;

  return (
    <form method="get" action="/tienda" role="search" aria-label="Buscar productos" className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="tienda-q" className="sr-only">
          Buscar productos
        </label>
        <input
          id="tienda-q"
          type="search"
          name="q"
          defaultValue={params.q}
          placeholder="Buscar productos…"
          maxLength={100}
          className={`${CLASE_CAMPO} sm:flex-1`}
        />
      </div>

      <details open={hayFiltros} className="rounded-lg border border-border bg-card">
        <summary className="cursor-pointer select-none px-4 py-2 font-semibold">Filtros</summary>
        <div className="grid gap-3 px-4 pb-4 pt-2 sm:grid-cols-2">
          <div>
            <label htmlFor="tienda-categoria" className="mb-1 block text-sm font-semibold">
              Categoría
            </label>
            <select id="tienda-categoria" name="categoria" defaultValue={params.categoria ?? ""} className={CLASE_CAMPO}>
              <option value="">Todas las categorías</option>
              {categorias.map((categoria) => (
                <option key={categoria.id} value={categoria.slug}>
                  {categoria.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="tienda-orden" className="mb-1 block text-sm font-semibold">
              Ordenar por
            </label>
            <select id="tienda-orden" name="orden" defaultValue={params.orden} className={CLASE_CAMPO}>
              {ORDENES.map((orden) => (
                <option key={orden} value={orden}>
                  {ETIQUETAS_ORDEN[orden]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </details>

      <div>
        <button type="submit" className="rounded-lg bg-primary px-5 py-2 font-semibold text-primary-foreground hover:opacity-90">
          Aplicar
        </button>
      </div>
    </form>
  );
}
