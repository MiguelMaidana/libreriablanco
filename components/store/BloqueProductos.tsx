import Link from "next/link";
import type { ProductoTarjeta } from "@/types/catalogo";
import { TarjetaProducto } from "./TarjetaProducto";

type Props = {
  id: string;
  titulo: string;
  productos: ProductoTarjeta[];
  verTodoHref?: string;
  /** Fondo alternado (rosado suave) para separar secciones. */
  resaltado?: boolean;
};

/** Título + "Ver todo" opcional + hasta 4 tarjetas. Un bloque sin productos no se monta. */
export function BloqueProductos({ id, titulo, productos, verTodoHref, resaltado = false }: Props) {
  if (productos.length === 0) return null;

  return (
    <section aria-labelledby={id} className={resaltado ? "bg-accent/60" : undefined}>
      <div className="mx-auto max-w-7xl px-4 py-10">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id={id} className="font-heading text-2xl font-bold">
            {titulo}
          </h2>
          {verTodoHref ? (
            <Link href={verTodoHref} className="font-semibold text-primary hover:underline">
              Ver todo →
            </Link>
          ) : null}
        </div>
        <ul className="mt-5 grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-4">
          {productos.slice(0, 4).map((producto) => (
            <li key={producto.id}>
              <TarjetaProducto producto={producto} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
