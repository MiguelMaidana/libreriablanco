import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseUrl, requireEnv } from "./env";

/**
 * Cliente de Supabase con la service role (se salta la RLS). ÚNICO archivo del proyecto que nombra
 * `SUPABASE_SERVICE_ROLE_KEY`; solo corre en el servidor y solo lo importa `services/compra-datos.ts`
 * (crear pedidos y guardar solicitudes de arrepentimiento). Nunca se devuelve al navegador.
 */
export function crearClienteAdmin() {
  const url = getSupabaseUrl();
  const claveServicio = requireEnv("SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY);
  return createClient(url, claveServicio, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
