import type { Metadata } from "next";
import Link from "next/link";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { CLASE_ACCION, CLASE_ACCION_PRIMARIA } from "@/components/admin/estilos-acciones";
import { FiltrosProductos } from "@/components/admin/FiltrosProductos";
import { ListaProductos } from "@/components/admin/ListaProductos";
import { PaginacionAdmin } from "@/components/admin/PaginacionAdmin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { MENSAJE_PRODUCTO_GUARDADO, MENSAJE_SIN_PRODUCTOS } from "@/lib/content/catalogo-admin";
import { listarOpcionesDeCategoria, listarProductosAdmin } from "@/services/admin-catalogo-datos";
import { puedeCrearProducto, puedeUsarPlanilla } from "@/utils/catalogo-admin-reglas";
import { totalPaginas } from "@/utils/paginacion";
import { leerParametrosProductos } from "@/utils/productos-params";

export const metadata: Metadata = { title: "Productos" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PaginaProductos({ searchParams }: Props) {
  const contexto = await exigirPermiso("PRODUCTS", "VIEW");
  if (!contexto) return <SinPermiso />;

  const parametros = await searchParams;
  const categorias = await listarOpcionesDeCategoria();
  if (!categorias.ok) return <AvisoAdmin tipo="error">{MENSAJE_ERROR_GENERICO}</AvisoAdmin>;

  const filtros = leerParametrosProductos(parametros, categorias.data.map((categoria) => categoria.slug));
  const lista = await listarProductosAdmin(filtros);
  const aviso = Array.isArray(parametros.aviso) ? parametros.aviso[0] : parametros.aviso;

  const hayFiltros = filtros.q !== "" || filtros.categoria !== null || filtros.estado !== "todos";
  const sinProductos = lista.ok && lista.data.total === 0 && !hayFiltros;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold">Productos</h1>
        <div className="flex flex-wrap items-center gap-2">
          {puedeUsarPlanilla(contexto.permisos) ? (
            <Link href="/admin/productos/planilla" className={CLASE_ACCION}>
              Cargar por planilla
            </Link>
          ) : null}
          {puedeCrearProducto(contexto.permisos) ? (
            <Link href="/admin/productos/nuevo" className={CLASE_ACCION_PRIMARIA}>
              Agregar producto
            </Link>
          ) : null}
        </div>
      </div>

      {aviso === "producto-guardado" ? <AvisoAdmin tipo="exito">{MENSAJE_PRODUCTO_GUARDADO}</AvisoAdmin> : null}

      {sinProductos ? (
        <p className="text-muted-foreground">{MENSAJE_SIN_PRODUCTOS}</p>
      ) : (
        <>
          <FiltrosProductos filtros={filtros} categorias={categorias.data.map((categoria) => ({ slug: categoria.slug, nombre: categoria.nombre }))} />
          {lista.ok ? (
            <>
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {lista.data.total === 1 ? "1 producto" : `${lista.data.total} productos`}
              </p>
              <ListaProductos productos={lista.data.filas} permisos={contexto.permisos} />
              <PaginacionAdmin paginaActual={lista.data.pagina} totalPaginas={totalPaginas(lista.data.total)} filtros={filtros} />
            </>
          ) : (
            <AvisoAdmin tipo="error">{MENSAJE_ERROR_GENERICO}</AvisoAdmin>
          )}
        </>
      )}
    </div>
  );
}
