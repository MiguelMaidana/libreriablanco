"use client";

import { useRouter } from "next/navigation";
import type { Categoria } from "@/types/catalogo";
import { armarHrefTienda, ETIQUETAS_ORDEN, ORDEN_POR_DEFECTO, ORDENES, type ParametrosTienda } from "@/utils/tienda-params";

// 16 px en mobile: con menos, Safari de iPhone hace zoom al tocar el campo.
const CLASE_CAMPO = "w-full rounded-md border border-input bg-card px-3 py-2 text-base md:text-sm";
const CLASE_BOTON = "shrink-0 rounded-lg bg-primary px-5 py-2 font-semibold text-primary-foreground hover:opacity-90";

/**
 * Búsqueda y filtros como un solo formulario GET (sin JavaScript): enviar siempre vuelve a la página 1
 * porque el formulario nunca envía `pagina`. Los filtros viven en un `<details>` nativo.
 */
export function FiltrosTienda({ params, categorias, contador }: { params: ParametrosTienda; categorias: Categoria[]; contador: string }) {
  const router = useRouter();
  const hayFiltros = params.categoria !== null || params.orden !== ORDEN_POR_DEFECTO;

  return (
    <div className="flex flex-col gap-3">
      <form method="get" action="/tienda" role="search" aria-label="Buscar productos" className="flex flex-col gap-3">
        <div className="flex gap-2">
          <label htmlFor="tienda-q" className="sr-only">Buscar productos</label>
          <input
            id="tienda-q"
            type="search"
            name="q"
            defaultValue={params.q}
            placeholder="Buscar productos…"
            maxLength={100}
            enterKeyHint="search"
            className={`${CLASE_CAMPO} min-w-0 flex-1`}
          />
          <button type="submit" className={CLASE_BOTON}>Buscar</button>
        </div>

      <details open={hayFiltros} className="hidden rounded-lg border border-border bg-card md:block">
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
          <div className="sm:col-span-2">
            <button type="submit" className={CLASE_BOTON}>
              Aplicar
            </button>
          </div>
        </div>
      </details>
      </form>
      <nav aria-label="Filtrar por categoría" className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1 md:hidden">
        <a href={armarHrefTienda({ q: params.q, orden: params.orden })} aria-current={params.categoria === null ? "page" : undefined} className={`shrink-0 snap-start rounded-full border px-4 py-2 text-sm font-semibold ${params.categoria === null ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}>Todas</a>
        {categorias.map((categoria) => (
          <a key={categoria.id} href={armarHrefTienda({ q: params.q, categoria: categoria.slug, orden: params.orden })} aria-current={params.categoria === categoria.slug ? "page" : undefined} className={`shrink-0 snap-start rounded-full border px-4 py-2 text-sm font-semibold ${params.categoria === categoria.slug ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}>{categoria.name}</a>
        ))}
      </nav>
      <div className="flex min-w-0 items-center justify-between gap-3 md:mt-6">
        <p data-testid="contador" aria-live="polite" className="font-semibold text-muted-foreground">{contador}</p>
        <label htmlFor="tienda-orden-mobile" className="sr-only md:hidden">Ordenar productos</label>
        <select id="tienda-orden-mobile" aria-label="Ordenar productos" value={params.orden} onChange={(evento) => router.push(armarHrefTienda({ q: params.q, categoria: params.categoria ?? undefined, orden: evento.currentTarget.value as ParametrosTienda["orden"] }))} className="w-auto max-w-[58%] min-w-0 rounded-md border border-input bg-card px-2 py-2 text-base md:text-sm md:hidden">
          {ORDENES.map((orden) => <option key={orden} value={orden}>{ETIQUETAS_ORDEN[orden]}</option>)}
        </select>
      </div>
    </div>
  );
}
