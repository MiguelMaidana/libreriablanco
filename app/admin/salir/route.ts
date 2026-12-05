import { NextResponse } from "next/server";
import { obtenerContextoAdmin } from "@/lib/auth/sesion";
import { RUTAS_ADMIN } from "@/lib/auth/rutas";
import { createClient } from "@/lib/supabase/server";
import { decidirSalida } from "@/services/admin-acceso";

/**
 * `/admin/salir`: lo usan las páginas cuando el perfil falta o está deshabilitado (RF-04). IGNORA cualquier parámetro de
 * la URL y decide con el contexto verificado en el servidor, así un sitio externo no puede forzar el cierre de sesión de un
 * administrador (logout CSRF):
 *  - perfil ausente o deshabilitado: cierra la sesión y va al login con el aviso;
 *  - sesión activa (con o sin contraseña temporal): va al inicio SIN cerrar la sesión;
 *  - sin sesión: va al login;
 *  - falla transitoria al leer el perfil: va al inicio SIN cerrar la sesión (ahí se muestra el mensaje amigable).
 * El cierre voluntario es solo por Server Action (POST).
 */
export async function GET(request: Request) {
  const decision = decidirSalida(await obtenerContextoAdmin());

  if (decision === "cerrar-sesion") {
    const supabase = await createClient();
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/admin/login?aviso=sin-acceso", request.url));
  }
  if (decision === "ir-a-login") return NextResponse.redirect(new URL(RUTAS_ADMIN.login, request.url));
  // "ir-a-inicio" y "error": nunca se cierra la sesión.
  return NextResponse.redirect(new URL(RUTAS_ADMIN.inicio, request.url));
}
