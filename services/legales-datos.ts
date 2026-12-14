import "server-only";
import { cache } from "react";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { fiscalValido } from "@/lib/validations/legales";
import type { ContextoAdmin } from "@/types/admin";
import type { EmisorComercial, Identidad, Calendario, Queja, Recibo } from "@/types/legales";

export const identidadPublica = cache(async (): Promise<Identidad | null> => {
  try {
    const { data, error } = await crearClienteAdmin()
      .from("legal_settings")
      .select("business_name,tax_id,address,area,fiscal_url")
      .eq("id", 1)
      .single();
    if (error || !data) return null;
    return {
      ...data,
      fiscal_url: data.fiscal_url && fiscalValido(data.fiscal_url) ? data.fiscal_url : null,
    };
  } catch {
    return null;
  }
});

// Sólo las pantallas privadas reciben los datos adicionales del emisor.
export async function leerEmisor(ctx: ContextoAdmin): Promise<EmisorComercial | null> {
  if (!ctx.permisos.has("INVOICES:VIEW") && !ctx.permisos.has("SETTINGS:VIEW")) return null;
  try {
    const { data, error } = await crearClienteAdmin()
      .from("legal_settings")
      .select("business_name,commercial_address,gross_income_registration,activity_start")
      .eq("id", 1)
      .single();
    return error ? null : data;
  } catch {
    return null;
  }
}

export async function calendario(): Promise<Calendario> {
  const db = crearClienteAdmin();
  const cabecera = await db.from("legal_settings").select("version,reviews").eq("id", 1).single();
  if (!cabecera.data) throw new Error("calendario");
  const days: Calendario["days"] = [];
  for (;;) {
    const { data, error } = await db
      .from("non_working_days")
      .select("day,reason,source")
      .order("day")
      .range(days.length, days.length + 499);
    if (error) throw new Error("dias");
    days.push(...data);
    if (data.length < 500) break;
  }
  return { ...cabecera.data, days };
}

export async function bandeja(pagina: number) {
  const { data, count, error } = await crearClienteAdmin()
    .from("complaints")
    .select(
      "id,full_name,document,email,phone,message,created_at,replied_at,deadline,deadline_provisional,version,legal_receipts(id,state,attempt,updated_at)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .order("id")
    .range((pagina - 1) * 20, pagina * 20 - 1)
    .returns<Queja[]>();
  if (error) throw new Error("bandeja");
  return { items: data, total: count ?? 0 };
}

export async function recibosDeRetiro(ids: string[]): Promise<Record<string, Recibo>> {
  if (!ids.length) return {};
  const { data, error } = await crearClienteAdmin()
    .from("legal_receipts")
    .select("withdrawal_id,id,state,attempt,updated_at")
    .in("withdrawal_id", ids);
  if (error) throw new Error("recibos");
  return Object.fromEntries(data.map((r) => [r.withdrawal_id, r]));
}
