import Link from "next/link";
import { listaDePaginas } from "@/utils/paginacion";
import { armarHrefTienda, type ParametrosTienda } from "@/utils/tienda-params";

type Props = {
  actual: number;
  total: number;
  /** Búsqueda, categoría y orden vigentes (se conservan en cada enlace). */
  params: Pick<ParametrosTienda, "q" | "categoria" | "orden">;
};

const CLASE_ITEM = "flex h-10 min-w-10 items-center justify-center rounded-md border px-3 text-sm font-semibold";

/** Paginación del lado del servidor. Con una sola página no se muestra. */
export function Paginacion({ actual, total, params }: Props) {
  if (total <= 1) return null;

  const hrefDe = (pagina: number) => armarHrefTienda({ ...params, pagina });

  return (
    <nav aria-label="Paginación" className="mt-8">
      <ul className="flex flex-wrap items-center justify-center gap-2">
        <li>
          {actual > 1 ? (
            <Link href={hrefDe(actual - 1)} className={`${CLASE_ITEM} border-border bg-card hover:bg-secondary`}>
              Anterior
            </Link>
          ) : (
            <span className={`${CLASE_ITEM} border-border text-muted-foreground`}>Anterior</span>
          )}
        </li>
        {listaDePaginas(actual, total).map((item, indice) => (
          <li key={`${item}-${indice}`}>
            {item === "..." ? (
              <span aria-hidden="true" className="px-1 text-muted-foreground">
                …
              </span>
            ) : item === actual ? (
              <span aria-current="page" className={`${CLASE_ITEM} border-primary bg-primary text-primary-foreground`}>
                {item}
              </span>
            ) : (
              <Link
                href={hrefDe(item)}
                aria-label={`Ir a la página ${item}`}
                className={`${CLASE_ITEM} border-border bg-card hover:bg-secondary`}
              >
                {item}
              </Link>
            )}
          </li>
        ))}
        <li>
          {actual < total ? (
            <Link href={hrefDe(actual + 1)} className={`${CLASE_ITEM} border-border bg-card hover:bg-secondary`}>
              Siguiente
            </Link>
          ) : (
            <span className={`${CLASE_ITEM} border-border text-muted-foreground`}>Siguiente</span>
          )}
        </li>
      </ul>
    </nav>
  );
}
