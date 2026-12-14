import "server-only";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import type { ContextoAdmin } from "@/types/admin";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { diaValido, esId, cambioLegal, validarQueja } from "@/lib/validations/legales";
import { vencimiento } from "@/utils/dias-habiles";
import { calendario } from "./legales-datos";
import { despachar } from "./constancias";

export class LimitePresentaciones extends Error {}

export async function registrarQueja(f: FormData, origen: string | null = null) {
  if (!(f instanceof FormData)) return false;
  const datos = validarQueja(f),
    submission_id = f.get("submission_id");
  if (!datos || !esId(submission_id)) return false;
  try {
    const { data, error } = await crearClienteAdmin()
      .from("complaints")
      .upsert({ ...datos, submission_id, origin_hash: origen }, { onConflict: "submission_id", ignoreDuplicates: true })
      .select("id")
      .maybeSingle();
    if (error?.message === "legal_intake_limit") throw new LimitePresentaciones();
    if (error) return false;
    if (data)
      after(async () => {
        await despachar({ queja: data.id });
      });
    return true;
  } catch (error) {
    if (error instanceof LimitePresentaciones) throw error;
    return false;
  }
}

export async function administrar(tipo: "config" | "respuesta" | "queja" | "retiro", f: FormData, ctx: ContextoAdmin) {
  const permiso = tipo === "config" ? "SETTINGS:EDIT" : tipo === "retiro" ? "ORDERS:EDIT" : "COMPLAINTS:EDIT";
  if (!ctx.permisos.has(permiso)) return "No tenés autorización.";
  const actor = ctx.perfil.id;
  const invalido = "Revisá los datos ingresados.";
  try {
    const db = crearClienteAdmin();
    if (!(f instanceof FormData)) return invalido;
    const version = Number(f.get("version")),
      id = f.get("id");
    if (tipo === "config") {
      const cambio = cambioLegal(f);
      if (!cambio || !Number.isSafeInteger(version)) return invalido;
      const { error } = await db.rpc(cambio.op === "identity" ? "legal_update_issuer" : "legal_update", {
        p_actor: actor,
        p_version: version,
        p_data: cambio,
      });
      if (error) throw new Error();
      revalidatePath("/", "layout");
    } else {
      if (!esId(id) || !Number.isSafeInteger(version) || version < 0) return invalido;
      if (tipo === "respuesta") {
        const fecha = String(f.get("at"));
        if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/.test(fecha)) return invalido;
        const at = new Date(fecha + "-03:00");
        const { data } = await db.from("complaints").select("created_at").eq("id", id).single();
        if (
          !data ||
          !diaValido(fecha.slice(0, 10)) ||
          !Number.isFinite(at.getTime()) ||
          at.getTime() > Date.now() ||
          at < new Date(data.created_at)
        )
          return invalido;
        const cal = await calendario();
        const plazo = vencimiento(data.created_at, cal);
        const { error } = await db.rpc("legal_reply", {
          p_actor: actor,
          p_version: version,
          p_id: id,
          p_at: at.toISOString(),
          p_deadline: plazo.fecha,
          p_provisional: plazo.provisional,
          p_calendar: cal.version,
        });
        if (error) throw new Error();
      } else {
        const ok = await despachar({
          id,
          actor,
          attempt: version,
          checked: f.get("checked") === "on",
        });
        revalidatePath(tipo === "retiro" ? "/admin/arrepentimientos" : "/admin/quejas");
        return ok
          ? "Envío aceptado por el proveedor."
          : "No se pudo confirmar el envío. Revisá el estado antes de reintentar.";
      }
      revalidatePath("/admin/quejas");
    }
    return "Cambios guardados.";
  } catch {
    return "No pudimos guardar. Actualizá la página y revisá los datos.";
  }
}
