/**
 * Segunda línea de defensa para los specs que usan la service role: la guarda principal está en
 * `playwright.config.ts`. No imprime valores.
 */
export function exigirSupabaseLocal(): string {
  let url: URL;
  try {
    url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  } catch {
    throw new Error("Los e2e solo corren contra Supabase local: NEXT_PUBLIC_SUPABASE_URL no es válida.");
  }
  if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
    throw new Error("Los e2e solo corren contra Supabase local: NEXT_PUBLIC_SUPABASE_URL no apunta a una base local.");
  }
  return url.origin;
}

// Nombre de la cabecera de PostgREST que lleva la clave del rol (el valor sale de variables de entorno).
const NOMBRE_CABECERA_CLAVE = "apikey";

export type RolRest ="anon" | "servicio";

export type RespuestaRest = { status: number; json: unknown };

function claveDe(rol: RolRest): string {
  const nombre = rol === "anon" ? "NEXT_PUBLIC_SUPABASE_ANON_KEY" : "SUPABASE_SERVICE_ROLE_KEY";
  const clave = process.env[nombre];
  if (!clave) throw new Error(`Falta la variable de entorno ${nombre} para los e2e.`);
  return clave;
}

/** Cliente REST mínimo contra PostgREST local. El rol `servicio` exige que la base sea local. */
export async function rest(
  rol: RolRest,
  metodo: "GET" | "POST" | "PATCH" | "DELETE",
  ruta: string,
  cuerpo?: unknown,
): Promise<RespuestaRest> {
  const origen = exigirSupabaseLocal();
  const credencial = claveDe(rol);
  const cabeceras: Record<string, string> = {
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };
  // Las claves con formato JWT también viajan como Authorization; las nuevas (sb_...) solo como apikey.
  cabeceras[NOMBRE_CABECERA_CLAVE] = credencial;
  if (credencial.startsWith("eyJ")) cabeceras.Authorization = `Bearer ${credencial}`;

  const respuesta = await fetch(`${origen}/rest/v1/${ruta}`, {
    method: metodo,
    headers: cabeceras,
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const texto = await respuesta.text();
  let json: unknown = null;
  try {
    json = texto ? JSON.parse(texto) : null;
  } catch {
    json = texto;
  }
  return { status: respuesta.status, json };
}
