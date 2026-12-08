import Link from "next/link";
import { AccionesCategoria } from "@/components/admin/AccionesCategoria";
import { CLASE_ACCION, CLASE_ACCIONES_FILA } from "@/components/admin/estilos-acciones";
import { MENSAJE_SIN_CATEGORIAS } from "@/lib/content/catalogo-admin";
import type { CodigoPermiso } from "@/types/admin";
import type { CategoriaAdmin } from "@/types/catalogo-admin";
import { accionesSobreCategoria } from "@/utils/catalogo-admin-reglas";

function Estado({ activa }: { activa: boolean }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-sm font-semibold ${activa ? "bg-muted" : "bg-accent text-accent-foreground"}`}>
      {activa ? "Activa" : "Deshabilitada"}
    </span>
  );
}

function textoProductos(cantidad: number): string {
  return cantidad === 1 ? "1 producto" : `${cantidad} productos`;
}

/** Lista de categorías: tabla desde `md:` y tarjetas apiladas en celular. Las acciones se ofrecen según los permisos. */
export function ListaCategorias({ categorias, permisos }: { categorias: CategoriaAdmin[]; permisos: ReadonlySet<CodigoPermiso> }) {
  if (categorias.length === 0) return <p className="text-muted-foreground">{MENSAJE_SIN_CATEGORIAS}</p>;

  const filas = categorias.map((categoria, indice) => ({
    categoria,
    acciones: accionesSobreCategoria(permisos, categoria),
    primera: indice === 0,
    ultima: indice === categorias.length - 1,
  }));

  const enlace = (categoria: CategoriaAdmin, puedeEditar: boolean) => (
    <Link href={`/admin/categorias/${categoria.id}`} className={CLASE_ACCION}>
      {puedeEditar ? "Editar" : "Ver"}
      <span className="sr-only"> la categoría {categoria.nombre}</span>
    </Link>
  );

  return (
    <>
      <ul className="flex flex-col gap-3 md:hidden" aria-label="Categorías">
        {filas.map(({ categoria, acciones, primera, ultima }) => (
          <li key={categoria.id} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-card" data-testid="fila-categoria">
            <div className="flex items-start justify-between gap-3">
              <p className="font-heading font-bold">
                {categoria.icono ? <span aria-hidden="true">{categoria.icono} </span> : null}
                {categoria.nombre}
              </p>
              <Estado activa={categoria.activa} />
            </div>
            <p className="text-sm text-muted-foreground">
              Orden {categoria.orden} · {textoProductos(categoria.productos)}
            </p>
            <div className={CLASE_ACCIONES_FILA}>
              {enlace(categoria, acciones.editar)}
              <AccionesCategoria
                categoriaId={categoria.id}
                nombre={categoria.nombre}
                productos={categoria.productos}
                productosVisibles={categoria.productosVisibles}
                acciones={acciones}
                primera={primera}
                ultima={ultima}
              />
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">Categorías</caption>
          <thead>
            <tr className="border-b border-border text-sm text-muted-foreground">
              <th scope="col" className="py-2 pr-4 font-semibold">Orden</th>
              <th scope="col" className="py-2 pr-4 font-semibold">Nombre</th>
              <th scope="col" className="py-2 pr-4 font-semibold">Productos</th>
              <th scope="col" className="py-2 pr-4 font-semibold">Estado</th>
              <th scope="col" className="py-2 font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filas.map(({ categoria, acciones, primera, ultima }) => (
              <tr key={categoria.id} className="border-b border-border align-top" data-testid="fila-categoria">
                <td className="py-3 pr-4">{categoria.orden}</td>
                <th scope="row" className="py-3 pr-4 font-semibold">
                  {categoria.icono ? <span aria-hidden="true">{categoria.icono} </span> : null}
                  {categoria.nombre}
                </th>
                <td className="py-3 pr-4">{categoria.productos}</td>
                <td className="py-3 pr-4"><Estado activa={categoria.activa} /></td>
                <td className="py-3">
                  <div className={CLASE_ACCIONES_FILA}>
                    {enlace(categoria, acciones.editar)}
                    <AccionesCategoria
                      categoriaId={categoria.id}
                      nombre={categoria.nombre}
                      productos={categoria.productos}
                      productosVisibles={categoria.productosVisibles}
                      acciones={acciones}
                      primera={primera}
                      ultima={ultima}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
