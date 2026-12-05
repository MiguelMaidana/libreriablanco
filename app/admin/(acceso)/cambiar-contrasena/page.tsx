import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormularioCambioContrasena } from "@/components/admin/FormularioCambioContrasena";
import { BotonCerrarSesion } from "@/components/admin/BotonCerrarSesion";
import { exigirAdmin } from "@/lib/auth/sesion";
import { RUTAS_ADMIN } from "@/lib/auth/rutas";

export const metadata: Metadata = { title: "Elegí tu nueva contraseña" };

/** Única pantalla permitida con una contraseña temporal pendiente (junto con "Cerrar sesión"). */
export default async function PaginaCambiarContrasena() {
  const contexto = await exigirAdmin({ permitirTemporal: true });
  if (!contexto.perfil.debeCambiarContrasena) redirect(RUTAS_ADMIN.inicio);

  return (
    <section className="flex flex-col gap-6 rounded-lg border border-border bg-card p-6 shadow-card">
      <div className="flex flex-col gap-2 text-center">
        <h1 className="font-heading text-2xl font-bold">Elegí tu nueva contraseña</h1>
        <p className="text-muted-foreground">
          Hola, {contexto.perfil.nombre}. La contraseña que te dieron es temporal: antes de seguir tenés que elegir una propia.
        </p>
      </div>
      <FormularioCambioContrasena />
      <div className="flex justify-center border-t border-border pt-4">
        <BotonCerrarSesion />
      </div>
    </section>
  );
}
