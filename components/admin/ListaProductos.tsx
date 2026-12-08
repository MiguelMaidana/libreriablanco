import Image from "next/image";
import { AccionesProducto } from "@/components/admin/AccionesProducto";
import { MENSAJE_SIN_RESULTADOS } from "@/lib/content/catalogo-admin";
import type { CodigoPermiso } from "@/types/admin";
import type { FilaProducto } from "@/types/catalogo-admin";
import { accionesSobreProducto } from "@/utils/catalogo-admin-reglas";
import { formatearPrecio } from "@/utils/formato";
import { urlImagenProducto } from "@/utils/storage";

function Marca({ children, destacada = false }: { children: React.ReactNode; destacada?: boolean }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-sm font-semibold ${destacada ? "bg-accent text-accent-foreground" : "bg-muted"}`}>{children}</span>
  );
}

function Marcas({ producto }: { producto: FilaProducto }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {!producto.activo ? <Marca destacada>Deshabilitado</Marca> : null}
      <Marca>{producto.publicado ? "Publicado" : "No publicado"}</Marca>
      <Marca destacada={!producto.disponible}>{producto.disponible ? "Disponible" : "No disponible"}</Marca>
      {producto.destacado ? <Marca>Destacado</Marca> : null}
      {producto.novedad ? <Marca>Novedad</Marca> : null}
    </div>
  );
}

function Precio({ producto }: { producto: FilaProducto }) {
  const hayOferta = producto.oferta !== null && producto.oferta < producto.precio;
  return (
    <p className="flex flex-wrap items-baseline gap-x-2">
      <span className="font-semibold" data-testid="precio-vigente">
        {formatearPrecio(hayOferta && producto.oferta !== null ? producto.oferta : producto.precio)}
      </span>
      {hayOferta ? <s className="text-sm text-muted-foreground">{formatearPrecio(producto.precio)}</s> : null}
    </p>
  );
}

function Foto({ producto }: { producto: FilaProducto }) {
  const url = urlImagenProducto(producto.rutaImagen);
  return url ? (
    <div className="relative size-14 shrink-0 overflow-hidden rounded-md bg-secondary">
      <Image src={url} alt="" fill sizes="56px" unoptimized className="object-cover" />
    </div>
  ) : (
    <div aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-md bg-accent text-2xl">
      📦
    </div>
  );
}

/** Lista de productos: tabla desde `md:` y tarjetas apiladas en celular (375 px sin desborde horizontal). */
export function ListaProductos({ productos, permisos }: { productos: FilaProducto[]; permisos: ReadonlySet<CodigoPermiso> }) {
  if (productos.length === 0) return <p className="text-muted-foreground">{MENSAJE_SIN_RESULTADOS}</p>;

  return (
    <>
      <ul className="flex flex-col gap-3 md:hidden" aria-label="Productos">
        {productos.map((producto) => (
          <li key={producto.id} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-card" data-testid="fila-producto">
            <div className="flex items-start gap-3">
              <Foto producto={producto} />
              <div className="min-w-0 flex-1">
                <p className="break-words font-heading font-bold">{producto.nombre}</p>
                <p className="text-sm text-muted-foreground">{producto.categoriaNombre}</p>
                <Precio producto={producto} />
              </div>
            </div>
            <Marcas producto={producto} />
            <AccionesProducto producto={producto} acciones={accionesSobreProducto(permisos, producto)} />
          </li>
        ))}
      </ul>

      <div className="relative hidden min-w-0 max-w-full overflow-x-auto md:block" role="region" aria-label="Tabla de productos con desplazamiento horizontal" tabIndex={0}>
        <table className="w-full min-w-[900px] border-collapse text-left">
          <caption className="sr-only">Productos</caption>
          <thead>
            <tr className="border-b border-border text-sm text-muted-foreground">
              <th scope="col" className="py-2 pr-4 font-semibold">Producto</th>
              <th scope="col" className="py-2 pr-4 font-semibold">Categoría</th>
              <th scope="col" className="py-2 pr-4 font-semibold">Precio</th>
              <th scope="col" className="py-2 pr-4 font-semibold">Estado</th>
              <th scope="col" className="py-2 font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {productos.map((producto) => (
              <tr key={producto.id} className="border-b border-border align-top" data-testid="fila-producto">
                <th scope="row" className="py-3 pr-4 font-semibold">
                  <div className="flex items-center gap-3">
                    <Foto producto={producto} />
                    <span className="break-words">{producto.nombre}</span>
                  </div>
                </th>
                <td className="py-3 pr-4">{producto.categoriaNombre}</td>
                <td className="py-3 pr-4"><Precio producto={producto} /></td>
                <td className="py-3 pr-4"><Marcas producto={producto} /></td>
                <td className="py-3">
                  <AccionesProducto producto={producto} acciones={accionesSobreProducto(permisos, producto)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
