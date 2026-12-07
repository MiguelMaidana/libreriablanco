import type { Metadata } from "next";
import Link from "next/link";
import { CLASE_ACCION } from "@/components/admin/estilos-acciones";
import { FormularioPlanilla } from "@/components/admin/FormularioPlanilla";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirAdmin } from "@/lib/auth/sesion";
import { puedeUsarPlanilla } from "@/utils/catalogo-admin-reglas";

export const metadata: Metadata = { title: "Cargar productos por planilla" };

/** Carga masiva: Productos -> Crear o Editar. Los permisos por fila los vuelve a evaluar el servidor. */
export default async function PaginaPlanilla() {
  const contexto = await exigirAdmin();
  if (!puedeUsarPlanilla(contexto.permisos)) return <SinPermiso />;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold">Cargar productos por planilla</h1>
        <Link href="/admin/productos" className={CLASE_ACCION}>
          Volver a productos
        </Link>
      </div>
      <FormularioPlanilla />
    </div>
  );
}
