/**
 * Lee y valida las variables de Supabase para el navegador y el servidor.
 *
 * El acceso a `process.env.NEXT_PUBLIC_*` es literal a propósito: Next.js solo las inyecta en el
 * bundle del navegador cuando se las accede de forma estática (no con `process.env[nombre]`).
 * Los errores nombran la variable faltante y nunca imprimen valores.
 */
export function requireEnv(nombre: string, valor: string | undefined): string {
  if (!valor) {
    throw new Error(
      `Falta la variable de entorno ${nombre}. Copiá .env.ejemplo a .env.local y completala (ver docs/desarrollo.md).`,
    );
  }
  return valor;
}

export function getSupabaseUrl(): string {
  return requireEnv("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
}

export function getSupabaseAnonKey(): string {
  return requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}
