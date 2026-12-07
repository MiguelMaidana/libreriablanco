import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormularioLogin } from "@/components/admin/FormularioLogin";
import { MarcaAdmin } from "@/components/admin/MarcaAdmin";
import { obtenerContextoAdmin } from "@/lib/auth/sesion";
import { RUTAS_ADMIN } from "@/lib/auth/rutas";
import { AVISO_LOGIN_SIN_ACCESO, MENSAJE_ERROR_TRANSITORIO, MENSAJE_SIN_ACCESO, TITULO_LOGIN } from "@/lib/content/admin";

export const metadata: Metadata = { title: "Ingresar" };

/**
 * Login. Con sesión válida y perfil activo lleva al inicio (o al cambio de contraseña); con una falla transitoria al
 * verificar la sesión muestra el formulario con el mensaje amigable (no rompe, aunque falte la configuración).
 */
export default async function PaginaLogin({ searchParams }: { searchParams: Promise<{ aviso?: string | string[] }> }) {
  const estado = await obtenerContextoAdmin();
  if (estado.tipo === "ok") redirect(RUTAS_ADMIN.inicio);
  if (estado.tipo === "cambio-pendiente") redirect(RUTAS_ADMIN.cambiarContrasena);
  // Perfil ausente o deshabilitado: /admin/salir lo vuelve a verificar y recién ahí cierra la sesión.
  if (estado.tipo === "sin-acceso") redirect(RUTAS_ADMIN.salir);

  const { aviso } = await searchParams;
  let mensajeInicial: string | null = null;
  if (estado.tipo === "error") mensajeInicial = MENSAJE_ERROR_TRANSITORIO;
  else if (aviso === AVISO_LOGIN_SIN_ACCESO) mensajeInicial = MENSAJE_SIN_ACCESO;

  return (
    <section className="flex flex-col gap-6 rounded-lg border border-border bg-card p-6 shadow-card">
      <MarcaAdmin subtitulo={TITULO_LOGIN} />
      <FormularioLogin mensajeInicial={mensajeInicial} />
    </section>
  );
}
