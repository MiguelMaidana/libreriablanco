import "server-only";
import { exigirPermiso } from "@/lib/auth/sesion";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { esObjeto } from "@/lib/validations/campos";
import { type cambioFiscal, claves, esEstado, type EstadoFiscal, type Filtro } from "@/lib/validations/control-fiscal";
import { esUuid } from "@/utils/texto";

function entero(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
}
function fecha(s: unknown): s is string {
  return typeof s === "string" && Number.isFinite(Date.parse(s));
}
function uuid(s: unknown): s is string {
  return typeof s === "string" && esUuid(s);
}

export async function detalleFiscal(pedido: string) {
  const ctx = await exigirPermiso("INVOICES", "VIEW");
  if (!ctx || !uuid(pedido)) return null;
  const { data: d, error } = await crearClienteAdmin().rpc("fiscal_detail", {
    p_actor: ctx.perfil.id, p_order: pedido,
  });
  if (error || !esObjeto(d) || (!esEstado(d.state) && d.state !== "C") ||
      !entero(d.version) || typeof d.editable !== "boolean" || !Array.isArray(d.events)) return null;
  const eventos = [];
  for (const e of d.events as unknown[]) {
    if (!esObjeto(e) || !esEstado(e.state) || !esEstado(e.previous) || !uuid(e.actorId) ||
      !fecha(e.date) || typeof e.actor !== "string" || (e.note !== null && typeof e.note !== "string")) return null;
    eventos.push({ actor: e.actor, actorId: e.actorId, fecha: e.date, estado: e.state, anterior: e.previous, nota: e.note });
  }
  const estado: EstadoFiscal | "C" = d.state;
  return { estado, version: d.version, eventos, editable: d.editable && ctx.permisos.has("INVOICES:CREATE") };
}

export type DetalleFiscal = NonNullable<Awaited<ReturnType<typeof detalleFiscal>>>;

export async function guardarFiscal(actor: string, cambio: NonNullable<ReturnType<typeof cambioFiscal>>) {
  const { data, error } = await crearClienteAdmin().rpc("fiscal_change", {
    p_actor: actor, p_order: cambio.pedido, p_version: cambio.version, p_state: cambio.destino, p_note: cambio.nota,
  });
  if (error?.message === "fiscal_conflict") return "El estado cambió. Revisá el pedido antes de volver a intentar.";
  return error || !entero(data) ? "No pudimos guardar el estado fiscal." : "Estado fiscal actualizado.";
}

export async function resumenFiscal(f: Filtro) {
  const ctx = await exigirPermiso("INVOICES", "VIEW");
  if (!ctx) return null;
  const { data: r, error } = await crearClienteAdmin().rpc("fiscal_summary", {
    p_actor: ctx.perfil.id, p_from: f.desde, p_to: f.hasta, p_state: f.estadoFiscal || null, p_page: f.paginaFiscal,
  });
  if (error?.message === "unsupported_voucher") return "Hay comprobantes fuera del alcance A/B. Revisá el período.";
  if (error || !esObjeto(r) || !entero(r.total) || !entero(r.page) || !r.page || !Array.isArray(r.items)
    || !esObjeto(r.totals)) return null;
  const grupos = [];
  for (const estado of claves) {
    const t = r.totals[estado];
    if (estado === "review" && t === undefined) continue;
    if (!esObjeto(t) || !entero(t.quantity) || typeof t.amount !== "number" || !Number.isFinite(t.amount)) return null;
    grupos.push({ estado, cantidad: t.quantity, importe: t.amount });
  }
  const filas = [];
  for (const i of r.items as unknown[]) {
    if (!esObjeto(i) || !uuid(i.id) || typeof i.order_number !== "string" || !fecha(i.payment_confirmed_at)
      || !esEstado(i.state) || typeof i.total !== "number" || !Number.isFinite(i.total)) return null;
    filas.push({ id: i.id, numero: i.order_number, fecha: i.payment_confirmed_at, total: i.total, estado: i.state });
  }
  return { grupos, filas, pagina: r.page, total: r.total };
}

/** Alertas de cualquier período, incluso si el pedido fue cancelado después del cobro. */
export async function revisionesFiscales() {
  if (!(await exigirPermiso("INVOICES", "VIEW"))) return null;
  const admin = crearClienteAdmin();
  const pedidos: { id: string; numero: string }[] = [];
  for (;;) {
    const { data, error } = await admin.from("order_fiscal_status")
      .select("id,order_number").eq("state", "review").order("id").range(pedidos.length, pedidos.length + 499);
    if (error || !data) return null;
    if (!data.length) return pedidos;
    for (const fila of data) {
      if (!uuid(fila.id) || typeof fila.order_number !== "string") return null;
      pedidos.push({ id: fila.id, numero: fila.order_number });
    }
  }
}
