import type { Metadata } from "next";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { FormularioProducto } from "@/components/admin/FormularioProducto";
import { HistorialPrecios } from "@/components/admin/HistorialPrecios";
import { MensajePagina, SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { MENSAJE_PRODUCTO_GUARDADO } from "@/lib/content/catalogo-admin";
import { listarOpcionesDeCategoria, obtenerHistorialPrecios, obtenerProductoAdmin } from "@/services/admin-catalogo-datos";
import { permisosDePrecio, puedeSubirFotos } from "@/utils/catalogo-admin-reglas";
import { esUuid } from "@/utils/texto";

export const metadata: Metadata = { title: "Producto" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ aviso?: string | string[] }>;
};

/** Edición de un producto. El costo y el historial solo se leen y se muestran con Precios -> Ver. */
export default async function PaginaProducto({ params, searchParams }: Props) {
  const contexto = await exigirPermiso("PRODUCTS", "VIEW");
  if (!contexto) return <SinPermiso />;

  const { id } = await params;
  const { aviso } = await searchParams;
  const { verCostos, editarPrecios } = permisosDePrecio(contexto.permisos);

  const [resultado, categorias, historial] = await Promise.all([
    esUuid(id) ? obtenerProductoAdmin(id, verCostos) : Promise.resolve({ ok: true as const, data: null }),
    listarOpcionesDeCategoria(),
    verCostos && esUuid(id) ? obtenerHistorialPrecios(id) : Promise.resolve(null),
  ]);
  if (!resultado.ok || !categorias.ok || (historial !== null && !historial.ok)) return <AvisoAdmin tipo="error">{MENSAJE_ERROR_GENERICO}</AvisoAdmin>;
  if (!resultado.data) return <MensajePagina titulo="No encontramos ese producto" detalle="Puede que ya no exista." />;

  const producto = resultado.data;
  const puedeEditar = contexto.permisos.has("PRODUCTS:EDIT");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold">{producto.nombre}</h1>
        <p className="font-semibold">{producto.activo ? (producto.publicado ? "Publicado" : "No publicado") : "Deshabilitado"}</p>
      </div>
      {aviso === "producto-guardado" ? <AvisoAdmin tipo="exito">{MENSAJE_PRODUCTO_GUARDADO}</AvisoAdmin> : null}
      <FormularioProducto
        key={JSON.stringify(producto)}
        modo="editar"
        producto={producto}
        categorias={categorias.data.map(({ id: categoriaId, nombre, activa }) => ({ id: categoriaId, nombre, activa }))}
        permisos={{ guardar: puedeEditar, editarPrecios: puedeEditar && editarPrecios, verCostos, subirFotos: puedeSubirFotos(contexto.permisos) }}
      />
      {historial?.ok ? <HistorialPrecios entradas={historial.data} /> : null}
    </div>
  );
}
