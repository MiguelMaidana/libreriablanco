import "server-only";
import { exigirPermiso } from "@/lib/auth/sesion";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { esPedidoPendienteDeFacturar, tipoComprobanteEstimado, type EstadoFacturaPersistido, type EstadoIntentoPersistido, type EstadoPedidoParaFactura } from "@/lib/arca/pedidos-pendientes";
import type { ComprobanteArca, PedidoFacturacionArca } from "@/types/arca";
import { leerPedidoParaFactura } from "./arca-datos";

const PAGE_SIZE = 20;

export type FacturaIndice = { orderId: string; orderNumber: string; status: ComprobanteArca["estado"]; tipo: ComprobanteArca["tipo"]; puntoVenta: number; numero: number | null; total: number; cae: string | null; caeVencimiento: string | null };
export type FacturaPrivada = { factura: ComprobanteArca; orderNumber: string; receptor: { nombre: string | null; tipoDocumento: number; numeroDocumento: string } };
export type PedidoPendienteFactura = { orderId: string; orderNumber: string; paymentConfirmedAt: string; total: number; tipoComprobante: "A" | "B" | null };
export type PaginaPedidosPendientesFactura = { items: PedidoPendienteFactura[]; total: number; pagina: number; totalPaginas: number };

function estadoFacturaSeguro(value: string): EstadoFacturaPersistido {
  return value === "reserved" || value === "uncertain" || value === "authorized" || value === "rejected" || value === "absent" || value === "requires_review"
    ? value : "requires_review";
}

function estadoIntentoSeguro(value: string): EstadoIntentoPersistido {
  return value === "reserved" || value === "uncertain" || value === "authorized" || value === "rejected" || value === "absent" || value === "occupied" || value === "requires_review"
    ? value : "requires_review";
}

function estadoInterno(value: unknown): ComprobanteArca["estado"] {
  if (value === "reserved") return "reservado";
  if (value === "uncertain") return "incierto";
  if (value === "authorized") return "autorizado";
  if (value === "rejected") return "rechazado";
  if (value === "absent") return "ausente_confirmado";
  return "requiere_revision";
}

function tipoInterno(value: unknown): ComprobanteArca["tipo"] {
  return value === 1 ? "A" : value === 6 ? "B" : "C";
}

/** Índice fiscal mínimo: no selecciona contacto, costos, payload ni intentos. */
export async function listarFacturas(): Promise<FacturaIndice[] | null> {
  const contexto = await exigirPermiso("INVOICES", "VIEW");
  if (!contexto) return null;
  const admin = crearClienteAdmin();
  const resultado: FacturaIndice[] = [];
  const pagina = 500;
  const lote = 50;
  for (let offset = 0; ; ) {
    const { data: rows, error } = await admin.from("arca_invoices")
      .select("id,order_id,point_of_sale,voucher_type,voucher_number,status,cae,cae_expires_on,total,created_at")
      .order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + pagina - 1);
    if (error) throw new Error(`No se pudieron leer las facturas (${error.code})`);
    if (!rows?.length) break;
    offset += rows.length;
    const ids = [...new Set(rows.map((row) => row.order_id))];
    const numbers = new Map<string, string>();
    for (let i = 0; i < ids.length; i += lote) {
      const { data: orders, error: ordersError } = await admin.from("orders").select("id,order_number").in("id", ids.slice(i, i + lote));
      if (ordersError) throw new Error(`No se pudieron identificar los pedidos fiscales (${ordersError.code})`);
      for (const order of orders ?? []) numbers.set(order.id, order.order_number);
    }
    for (const row of rows) {
      resultado.push({
        orderId: row.order_id, orderNumber: numbers.get(row.order_id) ?? "Pedido", status: estadoInterno(row.status),
        tipo: tipoInterno(row.voucher_type), puntoVenta: row.point_of_sale, numero: row.voucher_number,
        total: Number(row.total), cae: row.cae, caeVencimiento: row.cae_expires_on,
      });
    }
  }
  return resultado;
}

/** Lista pedidos aún facturables con una proyección fiscal informativa y mínima. */
export async function listarPedidosPendientesFacturacion(paginaSolicitada = 1): Promise<PaginaPedidosPendientesFactura | null> {
  const contexto = await exigirPermiso("INVOICES", "VIEW");
  if (!contexto) return null;
  const pagina = Number.isSafeInteger(paginaSolicitada) && paginaSolicitada > 0 ? paginaSolicitada : 1;
  const admin = crearClienteAdmin();
  const crearConsulta = () => admin.from("orders")
    .select("id,order_number,status,payment_confirmed_at,total,billing_tax_condition")
    .in("status", ["CONFIRMED", "COMPLETED"])
    .not("payment_confirmed_at", "is", null)
    .order("payment_confirmed_at", { ascending: false })
    .order("id", { ascending: false });

  const elegibles: PedidoPendienteFactura[] = [];
  let offset = 0;
  const lote = 500;
  while (true) {
    const { data, error } = await crearConsulta().range(offset, offset + lote - 1);
    if (error) throw new Error(`No se pudieron leer los pedidos pendientes (${error.code})`);
    const pedidos = (data ?? []) as {
      id: string; order_number: string; status: string; payment_confirmed_at: string | null; total: string | number; billing_tax_condition: string | null;
    }[];
    const idsPedidos = pedidos.map((pedido) => pedido.id);
    const resultadoFacturas = idsPedidos.length
      ? await admin.from("arca_invoices").select("id,order_id,status").in("order_id", idsPedidos)
      : { data: [], error: null };
    if (resultadoFacturas.error) throw new Error(`No se pudieron comprobar los estados fiscales (${resultadoFacturas.error.code})`);
    const facturas = (resultadoFacturas.data ?? []) as { id: string; order_id: string; status: string }[];
    const ordenPorFactura = new Map(facturas.map((factura) => [factura.id, factura.order_id]));
    const facturasPorPedido = new Map<string, EstadoFacturaPersistido[]>();
    for (const factura of facturas) {
      facturasPorPedido.set(factura.order_id, [...(facturasPorPedido.get(factura.order_id) ?? []), estadoFacturaSeguro(factura.status)]);
    }
    const idsFacturas = facturas.map((factura) => factura.id);
    const resultadoIntentos = idsFacturas.length
      ? await admin.from("arca_invoice_attempts").select("invoice_id,status").in("invoice_id", idsFacturas)
      : { data: [], error: null };
    if (resultadoIntentos.error) throw new Error(`No se pudieron comprobar los intentos fiscales (${resultadoIntentos.error.code})`);
    const intentosPorPedido = new Map<string, EstadoIntentoPersistido[]>();
    for (const intento of (resultadoIntentos.data ?? []) as { invoice_id: string; status: string }[]) {
      const orderId = ordenPorFactura.get(intento.invoice_id);
      if (!orderId) continue;
      intentosPorPedido.set(orderId, [...(intentosPorPedido.get(orderId) ?? []), estadoIntentoSeguro(intento.status)]);
    }
    for (const pedido of pedidos) {
      if (pedido.payment_confirmed_at === null || (pedido.status !== "CONFIRMED" && pedido.status !== "COMPLETED")) continue;
      const estadoPedido = pedido.status as EstadoPedidoParaFactura;
      const estadosFactura = facturasPorPedido.get(pedido.id) ?? [];
      const estadosIntento = intentosPorPedido.get(pedido.id) ?? [];
      if (!esPedidoPendienteDeFacturar({ estadoPedido, pagoConfirmadoEn: pedido.payment_confirmed_at, estadosFactura, estadosIntento })) continue;
      elegibles.push({
        orderId: pedido.id,
        orderNumber: pedido.order_number,
        paymentConfirmedAt: pedido.payment_confirmed_at,
        total: Number(pedido.total),
        tipoComprobante: tipoComprobanteEstimado(pedido.billing_tax_condition),
      });
    }
    if (pedidos.length < lote) break;
    offset += lote;
  }
  return {
    items: elegibles.slice((pagina - 1) * PAGE_SIZE, pagina * PAGE_SIZE),
    total: elegibles.length,
    pagina,
    totalPaginas: Math.ceil(elegibles.length / PAGE_SIZE),
  };
}

/** Proyección privada mínima para la vista fiscal independiente. No retorna contacto ni payload/intentos crudos. */
export async function obtenerFacturaPrivada(orderId: string): Promise<FacturaPrivada | null> {
  const contexto = await exigirPermiso("INVOICES", "VIEW");
  if (!contexto) return null;
  const admin = crearClienteAdmin();
  const { data, error } = await admin.rpc("arca_consultar_factura", { p_actor: contexto.perfil.id, p_order: orderId });
  if (error) throw new Error(`No se pudo consultar la factura (${error.code})`);
  if (!data || typeof data !== "object") return null;
  const raw = data as { invoice?: Record<string, unknown>; items?: Record<string, unknown>[]; attempt?: Record<string, unknown> };
  const invoice = raw.invoice;
  if (!invoice || typeof invoice.id !== "string") return null;
  const [orderResult] = await Promise.all([
    admin.from("orders").select("order_number").eq("id", orderId).maybeSingle(),
  ]);
  if (orderResult.error) throw new Error(`No se pudo leer el número fiscal (${orderResult.error.code})`);
  const payload = typeof invoice.payload === "object" && invoice.payload !== null ? invoice.payload as Record<string, unknown> : undefined;
  const estados = new Set(["reserved", "uncertain", "authorized", "rejected", "requires_review", "absent"]);
  const status = typeof invoice.status === "string" && estados.has(invoice.status) ? invoice.status : "requires_review";
  const factura: ComprobanteArca = {
    id: invoice.id,
    orderId: String(invoice.order_id),
    tipo: tipoInterno(invoice.voucher_type),
    puntoVenta: Number(invoice.point_of_sale),
    numero: Number(invoice.voucher_number),
    cae: typeof invoice.cae === "string" ? invoice.cae : null,
    caeVencimiento: typeof invoice.cae_expires_on === "string" ? invoice.cae_expires_on : null,
    estado: estadoInterno(status),
    totalCentavos: Math.round(Number(invoice.total) * 100),
    detalles: (raw.items ?? []).map((item) => ({ orderItemId: String(item.order_item_id), descripcion: String(item.description), cantidad: Number(item.quantity),
      alicuotaOriginal: Number(item.original_vat_rate) as 21 | 10.5 | 0, alicuotaAplicada: Number(item.applied_vat_rate) as 21 | 10.5 | 0,
      subtotalCentavos: Math.round(Number(item.subtotal) * 100), netoCentavos: Math.round(Number(item.taxable_base) * 100),
      ivaCentavos: Math.round(Number(item.vat_amount) * 100), exentoCentavos: Math.round(Number(item.exempt_amount) * 100) })),
    payload,
    attemptId: typeof raw.attempt?.id === "string" ? raw.attempt.id : undefined,
  };
  return { factura, orderNumber: String(orderResult.data?.order_number ?? ""), receptor: {
    nombre: typeof payload?.businessName === "string" ? payload.businessName : null,
    tipoDocumento: typeof payload?.documentType === "number" ? payload.documentType : 99,
    numeroDocumento: typeof payload?.documentNumber === "string" ? payload.documentNumber : "0",
  } };
}

/** Proyección de pedido fiscal para IVA/emisión, accesible con permiso fiscal sin abrir el detalle administrativo. */
export async function obtenerPedidoFiscal(orderId: string): Promise<PedidoFacturacionArca | null> {
  const contexto = await exigirPermiso("INVOICES", "VIEW");
  if (!contexto) return null;
  return leerPedidoParaFactura(orderId);
}
