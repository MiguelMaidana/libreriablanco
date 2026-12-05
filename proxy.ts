import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { decidirRutaAdmin, RUTAS_ADMIN, tieneCookieDeSesion } from "@/lib/auth/rutas";

/**
 * Proxy del panel (`/admin/:path*`; Next 16 lo llama "proxy" y reemplaza a `middleware`).
 *
 * Hace solo dos cosas, ambas "optimistas": (1) refrescar la sesión de Supabase (único lugar donde se pueden escribir las
 * cookies nuevas al renderizar) y (2) redirigir a `/admin/login` si no hay cookie de sesión. NO consulta la base: el
 * proxy corre también en los prefetch. La autorización real (usuario válido, perfil activo, contraseña temporal y
 * permisos) vive en `lib/auth/sesion.ts` y se invoca en cada página y en cada Server Action.
 */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const claveAnonima = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // Sin configuración de Supabase se deja pasar: la página muestra el mensaje amigable.
  if (!url || !claveAnonima) return NextResponse.next();

  let respuesta = NextResponse.next({ request });
  const supabase = createServerClient(url, claveAnonima, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesNuevas) {
        cookiesNuevas.forEach(({ name, value }) => request.cookies.set(name, value));
        respuesta = NextResponse.next({ request });
        cookiesNuevas.forEach(({ name, value, options }) => respuesta.cookies.set(name, value, options));
      },
    },
  });

  try {
    // Valida y refresca el token si hace falta (escribe las cookies nuevas en la respuesta).
    await supabase.auth.getClaims();
  } catch {
    // Una falla de red al refrescar no bloquea: la página vuelve a verificar la sesión y muestra el mensaje amigable.
  }

  const decision = decidirRutaAdmin(request.nextUrl.pathname, tieneCookieDeSesion(request.cookies.getAll().map((cookie) => cookie.name)));
  if (decision === "ir-a-login") {
    const redireccion = NextResponse.redirect(new URL(RUTAS_ADMIN.login, request.url));
    respuesta.cookies.getAll().forEach((cookie) => redireccion.cookies.set(cookie));
    return redireccion;
  }
  return respuesta;
}

export const config = { matcher: ["/admin/:path*"] };
