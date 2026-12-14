import "server-only";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import type { AlicuotaIvaArca, ComprobanteArca, CondicionFiscalArca, PedidoFacturacionArca, TipoComprobanteArca } from "@/types/arca";

type FilaPedido = {
  id: string; order_number: string; total: number | string; payment_confirmed_at: string | null;
  status: "NEW" | "CONFIRMED" | "COMPLETED" | "CANCELLED";
  billing_document_type: "DNI" | "CUIT" | null; billing_document_number: string | null;
  billing_tax_condition: CondicionFiscalArca | null; billing_business_name: string | null;
};

export async function leerPedidoParaFactura(orderId: string): Promise<PedidoFacturacionArca | null> {
  const admin = crearClienteAdmin();
  const { data, error } = await admin.from("orders")
    .select("id,order_number,total,payment_confirmed_at,status,billing_document_type,billing_document_number,billing_tax_condition,billing_business_name")
    .eq("id", orderId).maybeSingle();
  if (error) throw new Error(`No se pudo leer el pedido (${error.code ?? "sin código"})`);
  if (!data) return null;
  const pedido = data as FilaPedido;
  const evento = await admin.from("order_fiscal_events").select("next_state")
    .eq("order_id", orderId).order("id", { ascending: false }).limit(1).maybeSingle();
  if (evento.error) return null;
  const { data: filas, error: errorItems } = await admin.from("order_items")
    .select("id,product_id,product_name_snapshot,quantity,subtotal,vat_rate_snapshot")
    .eq("order_id", orderId).order("id");
  if (errorItems) throw new Error(`No se pudieron leer los ítems (${errorItems.code ?? "sin código"})`);
  return {
    id: pedido.id,
    resueltoManualmente: evento.data !== null && ["counter", "unbilled", "review"].includes(evento.data.next_state),
    numero: pedido.order_number,
    totalCentavos: Math.round(Number(pedido.total) * 100),
    pagoConfirmado: pedido.payment_confirmed_at !== null,
    estadoPedido: pedido.status,
    tipoDocumento: pedido.billing_document_type,
    numeroDocumento: pedido.billing_document_number,
    condicionFiscal: pedido.billing_tax_condition,
    razonSocial: pedido.billing_business_name,
    items: (filas ?? []).map((fila) => {
      const item = fila as { id: string; product_id: string | null; product_name_snapshot: string; quantity: number; subtotal: number | string; vat_rate_snapshot: number | string | null };
      return {
        id: item.id,
        productoId: item.product_id,
        nombre: item.product_name_snapshot,
        cantidad: item.quantity,
        subtotalCentavos: Math.round(Number(item.subtotal) * 100),
        alicuotaSnapshot: item.vat_rate_snapshot === null ? null : Number(item.vat_rate_snapshot) as AlicuotaIvaArca,
      };
    }),
  };
}

export type ReservaFactura = { invoice_id: string; attempt_id: string; number: number };

export async function reservarFacturaEnBase(
  actorId: string,
  pedido: PedidoFacturacionArca,
  emisorCuit: string,
  puntoVenta: number,
  tipo: TipoComprobanteArca,
  ultimoAutorizado: number,
  payload: Record<string, unknown>,
  nuevaConfirmacion: boolean,
): Promise<ReservaFactura> {
  const admin = crearClienteAdmin();
  const { data, error } = await admin.rpc("arca_reservar_factura", {
    p_actor: actorId,
    p_order: pedido.id,
    p_issuer_cuit: emisorCuit,
    p_point_of_sale: puntoVenta,
    p_voucher_type: tipo === "A" ? 1 : tipo === "B" ? 6 : 11,
    p_last_authorized: ultimoAutorizado,
    p_payload: payload,
    p_new_confirmation: nuevaConfirmacion,
  });
  if (error || !data) {
    const motivos = ["arca_serie_ocupada", "arca_reconciliacion_pendiente", "arca_ya_autorizada",
      "arca_pedido_no_facturable", "arca_requiere_confirmacion", "fiscal_conflict", "arca_payload_invalido",
      "arca_snapshot_faltante", "arca_items_incoherentes", "arca_total_incoherente"];
    if (error && motivos.includes(error.message)) throw new Error(error.message);
    if (error?.code === "23505") throw new Error("arca_reserva_conflicto_unico");
    throw new Error(error ? "arca_reserva_error_rpc" : "arca_reserva_sin_datos");
  }
  return data as ReservaFactura;
}

export async function actualizarIntentoEnBase(actorId: string, attemptId: string, status: string, resultado?: Record<string, unknown>): Promise<void> {
  const admin = crearClienteAdmin();
  const { error } = await admin.rpc("arca_actualizar_intento", {
    p_actor: actorId, p_attempt: attemptId, p_status: status, p_result: resultado ?? null,
    ...(status === "authorized" ? { p_registrar_revision: true } : {}),
  });
  if (error) throw new Error(`No se pudo guardar el resultado de ARCA (${error.code ?? "sin código"})`);
}

export async function leerFacturaEnBase(actorId: string, orderId: string): Promise<ComprobanteArca | null> {
  const admin = crearClienteAdmin();
  const { data, error } = await admin.rpc("arca_consultar_factura", { p_actor: actorId, p_order: orderId });
  if (error) throw new Error(`No se pudo consultar la factura (${error.code ?? "sin código"})`);
  if (!data || typeof data !== "object") return null;
  const fila = data as { invoice?: Record<string, unknown>; items?: Record<string, unknown>[]; attempt?: Record<string, unknown> };
  const invoice = fila.invoice;
  if (!invoice || typeof invoice.id !== "string") return null;
  const tipo = invoice.voucher_type === 1 ? "A" : invoice.voucher_type === 6 ? "B" : "C";
  const estados = new Set(["reserved", "uncertain", "authorized", "rejected", "requires_review", "absent"]);
  const status = typeof invoice.status === "string" && estados.has(invoice.status) ? invoice.status : "requires_review";
  return {
    id: invoice.id,
    orderId: String(invoice.order_id),
    tipo,
    puntoVenta: Number(invoice.point_of_sale),
    numero: Number(invoice.voucher_number),
    cae: typeof invoice.cae === "string" ? invoice.cae : null,
    caeVencimiento: typeof invoice.cae_expires_on === "string" ? invoice.cae_expires_on : null,
    estado: status === "requires_review" ? "requiere_revision" : status === "absent" ? "ausente_confirmado"
      : status === "reserved" ? "reservado" : status === "uncertain" ? "incierto" : status === "authorized" ? "autorizado" : "rechazado",
    totalCentavos: Math.round(Number(invoice.total) * 100),
    detalles: (fila.items ?? []).map((item) => ({
      orderItemId: String(item.order_item_id), descripcion: String(item.description), cantidad: Number(item.quantity),
      alicuotaOriginal: Number(item.original_vat_rate) as AlicuotaIvaArca,
      alicuotaAplicada: Number(item.applied_vat_rate) as AlicuotaIvaArca,
      subtotalCentavos: Math.round(Number(item.subtotal) * 100),
      netoCentavos: Math.round(Number(item.taxable_base) * 100), ivaCentavos: Math.round(Number(item.vat_amount) * 100),
      exentoCentavos: Math.round(Number(item.exempt_amount) * 100),
    })),
    payload: typeof invoice.payload === "object" && invoice.payload !== null ? invoice.payload as Record<string, unknown> : undefined,
    attemptId: typeof fila.attempt === "object" && fila.attempt !== null && typeof (fila.attempt as Record<string, unknown>).id === "string"
      ? String((fila.attempt as Record<string, unknown>).id)
      : undefined,
  } as ComprobanteArca;
}
