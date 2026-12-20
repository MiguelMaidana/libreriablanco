import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { ConfiguracionTienda } from "@/types/catalogo";
import { registrarError, type Resultado } from "@/utils/errores";

const COLUMNAS_CONFIGURACION =
  "store_name,branch_name,address,phone,email,opening_hours,facebook_url,instagram_url,whatsapp_number,chilavert_branch_name,chilavert_address,chilavert_phone,chilavert_opening_hours,chilavert_whatsapp_number,murguiondo_maps_url,chilavert_maps_url,whatsapp_general_template,hero_title,hero_subtitle,hero_button_text,hero_button_href";

/**
 * Lee la fila única de `settings`. Con `cache` de React se hace una sola lectura por petición
 * (la comparten el layout y la página). Nunca lanza: ante variables faltantes o un error de Supabase
 * registra el detalle en el log del servidor y devuelve `{ ok: false }`.
 */
export const obtenerConfiguracion = cache(async (): Promise<Resultado<ConfiguracionTienda>> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("settings").select(COLUMNAS_CONFIGURACION).eq("id", 1).maybeSingle();
    if (error) {
      registrarError("configuracion", error);
      return { ok: false };
    }
    if (!data) {
      registrarError("configuracion", "No existe la fila de configuración (settings.id = 1)");
      return { ok: false };
    }
    return { ok: true, data: data as ConfiguracionTienda };
  } catch (error) {
    registrarError("configuracion", error);
    return { ok: false };
  }
});
