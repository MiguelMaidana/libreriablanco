import Link from "next/link";
import type { Categoria } from "@/types/catalogo";
import { armarHrefTienda } from "@/utils/tienda-params";

/** Tarjetas de las categorías activas (ícono emoji + nombre) que llevan a `/tienda` filtrada. */
export function GrillaCategorias({ categorias }: { categorias: Categoria[] }) {
  if (categorias.length === 0) return null;

  return (
    <section aria-labelledby="titulo-categorias" className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <h2 id="titulo-categorias" className="font-heading text-2xl font-bold">
        Categorías
      </h2>
      <ul className="mt-4 grid sm:mt-5 grid-cols-2 gap-3 md:grid-cols-4">
        {categorias.map((categoria) => (
          <li key={categoria.id}>
            <Link
              href={armarHrefTienda({ categoria: categoria.slug })}
              className="flex h-full flex-col items-center gap-2 rounded-lg border border-border bg-card p-4 text-center shadow-card hover:shadow-card-hover"
            >
              <span aria-hidden="true" className="text-3xl">
                {categoria.icon ?? "📦"}
              </span>
              <span className="font-semibold">{categoria.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
