import Link from "next/link";
import type { FiltrosProductos } from "@/types/catalogo-admin";
import { armarHrefProductos } from "@/utils/productos-params";
import { listaDePaginas } from "@/utils/paginacion";

type Props = {
  paginaActual: number;
  totalPaginas: number;
  /** Filtros vigentes: `q`, `categoria` y `estado` se conservan en cada enlace. */
  filtros: Pick<FiltrosProductos, "q" | "categoria" | "estado">;
};

const CLASE_ENLACE =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border bg-card px-3 font-semibold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** Paginación de la lista del panel (la de la tienda está atada a sus propios parámetros). No se muestra con una sola página. */
export function PaginacionAdmin({ paginaActual, totalPaginas, filtros }: Props) {
  if (totalPaginas <= 1) return null;
  const hrefDe = (pagina: number) => armarHrefProductos({ ...filtros, pagina });

  return (
    <nav aria-label="Paginación" className="flex flex-wrap items-center gap-2">
      {paginaActual > 1 ? (
        <Link href={hrefDe(paginaActual - 1)} rel="prev" className={CLASE_ENLACE}>
          Anterior
        </Link>
      ) : null}
      {listaDePaginas(paginaActual, totalPaginas).map((item, indice) =>
        item === "..." ? (
          <span key={`puntos-${indice}`} aria-hidden="true" className="px-1">
            …
          </span>
        ) : (
          <Link
            key={item}
            href={hrefDe(item)}
            aria-label={`Página ${item}`}
            aria-current={item === paginaActual ? "page" : undefined}
            className={`${CLASE_ENLACE} ${item === paginaActual ? "bg-primary text-primary-foreground hover:bg-primary" : ""}`}
          >
            {item}
          </Link>
        ),
      )}
      {paginaActual < totalPaginas ? (
        <Link href={hrefDe(paginaActual + 1)} rel="next" className={CLASE_ENLACE}>
          Siguiente
        </Link>
      ) : null}
    </nav>
  );
}
