/** Rutas del panel y decisión optimista del proxy (sin Next ni Supabase: se prueba con Vitest). */

export const RUTAS_ADMIN = {
  inicio: "/admin",
  login: "/admin/login",
  cambiarContrasena: "/admin/cambiar-contrasena",
  salir: "/admin/salir",
} as const;

const PATRON_COOKIE_SESION = /^sb-.+-auth-token(\.\d+)?$/;

/** ¿Alguna de las cookies es la de sesión de Supabase (`sb-<ref>-auth-token`, también fragmentada `.0`, `.1`...)? */
export function tieneCookieDeSesion(nombresCookies: readonly string[]): boolean {
  return nombresCookies.some((nombre) => PATRON_COOKIE_SESION.test(nombre));
}

export type DecisionRutaAdmin = "continuar" | "ir-a-login";

/**
 * Chequeo optimista del proxy: solo mira si hay cookie de sesión (nunca la base). Sin cookie, toda ruta de `/admin`
 * redirige al login, salvo el propio login y `/admin/salir` (que decide en el servidor y sin sesión redirige al login).
 * La autorización real (perfil, estado, contraseña temporal, permisos) se verifica en cada página y cada acción.
 */
export function decidirRutaAdmin(pathname: string, tieneCookie: boolean): DecisionRutaAdmin {
  const ruta = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (ruta === RUTAS_ADMIN.login || ruta === RUTAS_ADMIN.salir) return "continuar";
  return tieneCookie ? "continuar" : "ir-a-login";
}
