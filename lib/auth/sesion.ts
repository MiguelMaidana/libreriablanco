import "server-only";
import { redirect, unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { leerContextoAdmin } from "@/services/admin-datos";
import { evaluarGuardaAccion, resolverContexto, type OpcionesGuarda, type ResultadoGuardaAccion } from "@/services/admin-acceso";
import { createClient } from "@/lib/supabase/server";
import type { AccionPermiso, ContextoAdmin, EstadoContexto, ModuloPermiso } from "@/types/admin";
import { registrarError } from "@/utils/errores";
import { RUTAS_ADMIN } from "./rutas";

/**
 * Capa de acceso a datos de la autorización del panel. Se invoca en CADA página y en CADA Server Action: los layouts no se
 * re-renderizan al navegar, así que no se confía en ellos. Verifica el usuario contra Auth (`getUser()` valida el JWT, no
 * confía en la cookie) y relee en la base el perfil, su estado, la contraseña temporal y los permisos.
 *
 * Si la lectura falla por un error transitorio de base o de red, el resultado es `error`: NO se trata como "sin acceso" ni
 * se cierra la sesión.
 */

/** Error controlado que muestra `app/admin/error.tsx` (mensaje amigable con "Reintentar"). */
export class ErrorVerificacionAcceso extends Error {
  constructor() {
    super("No se pudo verificar el acceso al panel");
    this.name = "ErrorVerificacionAcceso";
  }
}

type ErrorDeAuth = { name?: string; status?: number } | null;

/** Una falla de red o del servidor de Auth es transitoria; una sesión ausente o inválida (4xx) es "sin sesión". */
function esFallaTransitoria(error: ErrorDeAuth): boolean {
  if (!error) return false;
  if (error.name === "AuthSessionMissingError") return false;
  if (error.name === "AuthRetryableFetchError") return true;
  return typeof error.status === "number" && (error.status === 0 || error.status >= 500);
}

/** Estado de la sesión del request actual (una sola verificación por request gracias a `cache` de React). */
export const obtenerContextoAdmin = cache(async (): Promise<EstadoContexto> => {
  let usuario: { id: string } | null = null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      if (esFallaTransitoria(error)) {
        registrarError("auth.sesion", error?.message ?? "falla transitoria");
        return { tipo: "error" };
      }
      return { tipo: "sin-sesion" };
    }
    usuario = { id: data.user.id };
  } catch (falla) {
    // Next 16 usa esta excepción interna para indicar que cookies() requiere render por request.
    // No debe transformarse en un error de acceso transitorio durante el prerender.
    unstable_rethrow(falla);
    registrarError("auth.sesion", falla);
    return { tipo: "error" };
  }
  return resolverContexto(usuario, { leerContexto: leerContextoAdmin, registrarError });
});

/**
 * Guarda de páginas. Redirige a `/admin/login` (sin sesión), a `/admin/salir` (solo si el perfil falta o está deshabilitado;
 * esa ruta lo vuelve a verificar antes de cerrar la sesión) o a `/admin/cambiar-contrasena` (contraseña temporal pendiente,
 * salvo `permitirTemporal`). Con `error` lanza un error controlado: no redirige ni cierra la sesión.
 */
export async function exigirAdmin(opciones: OpcionesGuarda = {}): Promise<ContextoAdmin> {
  const estado = await obtenerContextoAdmin();
  switch (estado.tipo) {
    case "sin-sesion":
      return redirect(RUTAS_ADMIN.login);
    case "sin-acceso":
      return redirect(RUTAS_ADMIN.salir);
    case "error":
      throw new ErrorVerificacionAcceso();
    case "cambio-pendiente":
      if (opciones.permitirTemporal) return estado.contexto;
      return redirect(RUTAS_ADMIN.cambiarContrasena);
    case "ok":
      return estado.contexto;
  }
}

/** Guarda de una sección: devuelve el contexto o `null` si no tiene el permiso (la página muestra `SinPermiso`). */
export async function exigirPermiso(modulo: ModuloPermiso, accion: AccionPermiso): Promise<ContextoAdmin | null> {
  const contexto = await exigirAdmin();
  return contexto.permisos.has(`${modulo}:${accion}`) ? contexto : null;
}

/**
 * Guarda de Server Actions (alcanzables por POST directo): misma verificación completa que las páginas; nunca confía en
 * lo que mostró la página. Con `error` devuelve un resultado amigable y no cierra la sesión ni cambia nada.
 */
export async function exigirAdminAccion(opciones: OpcionesGuarda = {}): Promise<ResultadoGuardaAccion> {
  return evaluarGuardaAccion(await obtenerContextoAdmin(), opciones);
}
