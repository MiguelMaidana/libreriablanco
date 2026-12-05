"use server";

import { redirect } from "next/navigation";
import { RUTAS_ADMIN } from "@/lib/auth/rutas";
import { createClient } from "@/lib/supabase/server";

/**
 * Cierre de sesión voluntario (siempre por POST, con la protección de origen de Next). Está permitido aun con la contraseña
 * temporal pendiente (RF-07) y solo cierra la sesión de quien la invoca, por eso no necesita permisos: es la excepción
 * explícita 1 de la guarda de acciones.
 */
export async function cerrarSesionAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(RUTAS_ADMIN.login);
}
