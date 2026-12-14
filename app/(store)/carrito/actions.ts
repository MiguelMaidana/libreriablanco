"use client";
// La vista calcula los importes en PostgreSQL. La lectura pública no envía el formulario de compra.
import { createClient } from "@/lib/supabase/client";
import { MAXIMO_LINEAS_CARRITO } from "@/lib/validations/campos";
import { esId } from "@/lib/validations/legales";

export async function preciosVigentes(
  ids: unknown,
): Promise<{ id: string; effective_price: number; national_net_price: number }[]> {
  if (!Array.isArray(ids) || !ids.length || ids.length > MAXIMO_LINEAS_CARRITO || !ids.every(esId))
    return [];
  try {
    const db = createClient();
    const { data } = await db
      .from("catalog_products")
      .select("id,effective_price,national_net_price")
      .in("id", [...new Set(ids)]);
    return data ?? [];
  } catch {
    return [];
  }
}
