import "server-only";
import { Resend } from "resend";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { validarEmailPersistido } from "@/lib/validations/notificaciones-mail";
import { leerConfiguracionNotificacionesMail } from "./notificaciones-mail-datos";
import type { Recibo } from "@/types/legales";

type Origen =
  | { queja: string }
  | { codigo: string }
  | { id: string; actor: string; attempt: number; checked: boolean };

export async function despachar(origen: Origen): Promise<boolean> {
  try {
    const db = crearClienteAdmin();
    const manual = "actor" in origen;
    const query = db.from("legal_receipts").select("id,complaint_id,withdrawal_id");
    let id: string;
    if ("codigo" in origen) {
      const { data } = await db
        .from("withdrawal_requests")
        .select("id")
        .eq("confirmation_code", origen.codigo)
        .single();
      if (!data) return false;
      id = data.id;
    } else id = manual ? origen.id : origen.queja;
    const { data: r } = await query
      .eq(manual ? "id" : "codigo" in origen ? "withdrawal_id" : "complaint_id", id)
      .single();
    if (!r) return false;
    const { data: attempt, error } = await db.rpc("legal_claim", {
      p_id: r.id,
      p_actor: manual ? origen.actor : null,
      p_attempt: manual ? origen.attempt : 0,
      p_checked: manual && origen.checked,
    });
    if (error || !attempt) return false;
    let state: Recibo["state"] = "failed";
    try {
      const config = await leerConfiguracionNotificacionesMail();
      const from = validarEmailPersistido(config.senderEmail);
      const key = process.env.RESEND_API_KEY;
      const { data } = r.complaint_id
        ? await db.from("complaints").select("email,message").eq("id", r.complaint_id).single()
        : await db
            .from("withdrawal_requests")
            .select("email,confirmation_code")
            .eq("id", r.withdrawal_id)
            .single();
      const to = validarEmailPersistido(data?.email ?? null);
      if (from && key && to && data) {
        const text =
          "message" in data
            ? "Recibimos tu presentación. Copia textual:\n\n" + data.message
            : "Recibimos tu solicitud de arrepentimiento. Tu código de constancia es " +
              data.confirmation_code;
        state = "uncertain";
        const resend = new Resend(key);
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          const result = await Promise.race([
            resend.emails.send(
              { from, to, subject: "Constancia de recepción", text },
              { idempotencyKey: r.id + "-" + attempt },
            ),
            new Promise<null>((resolve) => {
              timer = setTimeout(() => resolve(null), 5000);
            }),
          ]);
          if (result?.data?.id) state = "accepted";
          else if (result?.error && result.error.statusCode && result.error.statusCode < 500)
            state = "failed";
        } finally {
          clearTimeout(timer);
        }
      }
    } catch {
      /* Nunca registrar respuestas del proveedor ni datos del titular. */
    }
    const fin = await db
      .from("legal_receipts")
      .update({ state, updated_at: new Date().toISOString() })
      .eq("id", r.id)
      .eq("attempt", attempt)
      .eq("state", "sending")
      .select("id")
      .single();
    return !fin.error && state === "accepted";
  } catch {
    return false;
  }
}
