import "server-only";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export type IdentidadTicketArca = { cuit: string; servicio: "wsfe"; huellaCertificado: string };
export type TicketGuardadoArca = { token: string | null; sign: string | null; venceEn: number | null; obtenidoEn: number | null };
export type ReservaTicketArca = TicketGuardadoArca & { propietario: string | null; version: number; reservaHasta: number | null };

type FilaTicket = {
  token: string | null; sign: string | null; expires_at: string | null; obtained_at: string | null;
  reservation_owner: string | null; reservation_version: number; reservation_expires_at: string | null;
};

function desdeFila(fila: FilaTicket) {
  return {
    token: fila.token,
    sign: fila.sign,
    venceEn: fila.expires_at === null ? null : Date.parse(fila.expires_at),
    obtenidoEn: fila.obtained_at === null ? null : Date.parse(fila.obtained_at),
  };
}

export async function leerTicketArca(identidad: IdentidadTicketArca): Promise<TicketGuardadoArca | null> {
  const admin = crearClienteAdmin();
  const { data, error } = await admin.from("arca_access_tickets").select("token,sign,expires_at,obtained_at")
    .eq("issuer_cuit", identidad.cuit).eq("service", identidad.servicio).eq("certificate_fingerprint", identidad.huellaCertificado).maybeSingle();
  if (error) throw new Error("arca_ticket_lectura_fallida");
  if (!data) return null;
  return desdeFila(data as FilaTicket);
}

export async function reservarTicketArca(identidad: IdentidadTicketArca, propietario: string, ahora: number): Promise<ReservaTicketArca> {
  const admin = crearClienteAdmin();
  const { data, error } = await admin.rpc("arca_ticket_reservar", {
    p_issuer_cuit: identidad.cuit, p_service: identidad.servicio, p_fingerprint: identidad.huellaCertificado,
    p_owner: propietario, p_now: new Date(ahora).toISOString(),
  });
  if (error || !data) throw new Error("arca_ticket_reserva_fallida");
  const fila = data as FilaTicket;
  return { ...desdeFila(fila), propietario: fila.reservation_owner, version: fila.reservation_version,
    reservaHasta: fila.reservation_expires_at === null ? null : Date.parse(fila.reservation_expires_at) };
}

export async function guardarTicketArca(
  identidad: IdentidadTicketArca, propietario: string, version: number, ticket: { token: string; sign: string; venceEn: number }, obtenidoEn: number,
): Promise<boolean> {
  const admin = crearClienteAdmin();
  const { data, error } = await admin.rpc("arca_ticket_guardar", {
    p_issuer_cuit: identidad.cuit, p_service: identidad.servicio, p_fingerprint: identidad.huellaCertificado,
    p_owner: propietario, p_version: version, p_token: ticket.token, p_sign: ticket.sign,
    p_expires_at: new Date(ticket.venceEn).toISOString(), p_obtained_at: new Date(obtenidoEn).toISOString(),
  });
  if (error) throw new Error("arca_ticket_guardado_fallido");
  return data === true;
}

export async function liberarReservaTicketArca(identidad: IdentidadTicketArca, propietario: string, version: number): Promise<void> {
  const admin = crearClienteAdmin();
  const { error } = await admin.rpc("arca_ticket_liberar", {
    p_issuer_cuit: identidad.cuit, p_service: identidad.servicio, p_fingerprint: identidad.huellaCertificado,
    p_owner: propietario, p_version: version,
  });
  if (error) throw new Error("arca_ticket_liberacion_fallida");
}
