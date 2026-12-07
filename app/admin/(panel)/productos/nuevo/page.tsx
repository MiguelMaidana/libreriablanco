import type { Metadata } from "next";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { FormularioProducto } from "@/components/admin/FormularioProducto";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { listarOpcionesDeCategoria } from "@/services/admin-catalogo-datos";
import { puedeCrearProducto } from "@/utils/catalogo-admin-reglas";

export const metadata: Metadata = { title: "Agregar producto" };

/** El alta exige Productos -> Crear y Precios -> Crear (D-07). */
export default async function PaginaNuevoProducto() {
  const contexto = await exigirPermiso("PRODUCTS", "CREATE");
  if (!contexto || !puedeCrearProducto(contexto.permisos)) return <SinPermiso />;

  const categorias = await listarOpcionesDeCategoria();
  if (!categorias.ok) return <AvisoAdmin tipo="error">{MENSAJE_ERROR_GENERICO}</AvisoAdmin>;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-heading text-2xl font-bold">Agregar producto</h1>
      <FormularioProducto
        modo="crear"
        categorias={categorias.data.map(({ id, nombre, activa }) => ({ id, nombre, activa }))}
        permisos={{ guardar: true, editarPrecios: true, verCostos: true, subirFotos: true }}
      />
    </div>
  );
}
