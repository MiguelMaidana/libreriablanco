import type { Metadata } from "next";
import { FormularioCategoria } from "@/components/admin/FormularioCategoria";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";

export const metadata: Metadata = { title: "Agregar categoría" };

export default async function PaginaNuevaCategoria() {
  const contexto = await exigirPermiso("CATEGORIES", "CREATE");
  if (!contexto) return <SinPermiso />;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-heading text-2xl font-bold">Agregar categoría</h1>
      <FormularioCategoria modo="crear" valorInicial={{ nombre: "", icono: "" }} />
    </div>
  );
}
