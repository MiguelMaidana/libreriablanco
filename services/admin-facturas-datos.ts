import { motivoRechazo } from "@/lib/arca/rechazo";
import "server-only";
import { exigirPermiso } from "@/lib/auth/sesion";
import { esUuid } from "@/utils/texto";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { tipoComprobanteEstimado } from "@/lib/arca/pedidos-pendientes";
import type { ComprobanteArca, PedidoFacturacionArca } from "@/types/arca";
import { leerPedidoParaFactura } from "./arca-datos";

const PAGE_SIZE = 20;

export type FacturaIndice = { orderId: string; orderNumber: string; status: ComprobanteArca["estado"]; tipo: ComprobanteArca["tipo"]; puntoVenta: number; numero: number | null; total: number; cae: string | null; caeVencimiento: string | null };
function leerCopiaFiscal(valor: unknown): import("@/types/legales").EmisorFiscal | null {
  if (valor == null) return null;
  const d = valor as Record<string, unknown>;
  if (typeof d.business_name !== "string" || typeof d.commercial_address !== "string" ||
      typeof d.gross_income_registration !== "string" || (d.activity_start !== null && typeof d.activity_start !== "string") ||
      typeof d.issuerCuit !== "string" || typeof d.issuerCondition !== "string") throw new Error("Copia fiscal incompleta");
  return { business_name:d.business_name,commercial_address:d.commercial_address,gross_income_registration:d.gross_income_registration,
    activity_start:d.activity_start,issuerCuit:d.issuerCuit,issuerCondition:d.issuerCondition };
}

export type FacturaPrivada = { emisor: import("@/types/legales").EmisorFiscal | null; numeroOcupado: boolean; factura: ComprobanteArca; orderNumber: string; receptor: { nombre: string | null; tipoDocumento: number; numeroDocumento: string; condicion: string | null } };
export type PedidoPendienteFactura = { orderId: string; orderNumber: string; paymentConfirmedAt: string; total: number; tipoComprobante: "A" | "B" | null };
export type PaginaPedidosPendientesFactura = { items: PedidoPendienteFactura[]; total: number; pagina: number; totalPaginas: number };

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
  const pagina = Number.isSafeInteger(paginaSolicitada) && paginaSolicitada > 0 && paginaSolicitada <= 2147483647 ? paginaSolicitada : 1;
  const admin = crearClienteAdmin();
  const { data, error } = await admin.rpc("fiscal_pending", { p_actor: contexto.perfil.id, p_page: pagina });
  if (error || !data || !Array.isArray(data.items) || !Number.isSafeInteger(data.total) || data.total < 0) return null;
  const items: PedidoPendienteFactura[] = [];
  for (const fila of data.items as Record<string, unknown>[]) {
    if (!fila || !esUuid(fila.id) || typeof fila.order_number !== "string" ||
        typeof fila.payment_confirmed_at !== "string" || !Number.isFinite(Date.parse(fila.payment_confirmed_at)) ||
        typeof fila.total !== "number" || !Number.isFinite(fila.total) ||
        (fila.billing_tax_condition !== null && typeof fila.billing_tax_condition !== "string")) return null;
    items.push({
      orderId: fila.id, orderNumber: fila.order_number, paymentConfirmedAt: fila.payment_confirmed_at,
      total: fila.total, tipoComprobante: tipoComprobanteEstimado(fila.billing_tax_condition),
    });
  }
  return { items, total: data.total, pagina, totalPaginas: Math.ceil(data.total / PAGE_SIZE) };
}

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
    admin.from("orders").select("order_number,order_items(id,sku_snapshot)").eq("id", orderId).maybeSingle(),
  ]);
  if (orderResult.error) throw new Error(`No se pudo leer el número fiscal (${orderResult.error.code})`);
  const codigos = new Map<string,string | null>((orderResult.data?.order_items ?? []).map((i: {id:string;sku_snapshot:string|null}) => [i.id,i.sku_snapshot]));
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
    motivoRechazo: status === "rejected" ? motivoRechazo(raw.attempt?.resolution) : undefined,
    totalCentavos: Math.round(Number(invoice.total) * 100),
    detalles: (raw.items ?? []).map((item) => ({ codigo: codigos.get(String(item.order_item_id)) ?? null, orderItemId: String(item.order_item_id), descripcion: String(item.description), cantidad: Number(item.quantity),
      alicuotaOriginal: Number(item.original_vat_rate) as 21 | 10.5 | 0, alicuotaAplicada: Number(item.applied_vat_rate) as 21 | 10.5 | 0,
      subtotalCentavos: Math.round(Number(item.subtotal) * 100), netoCentavos: Math.round(Number(item.taxable_base) * 100),
      ivaCentavos: Math.round(Number(item.vat_amount) * 100), exentoCentavos: Math.round(Number(item.exempt_amount) * 100) })),
    payload,
    attemptId: typeof raw.attempt?.id === "string" ? raw.attempt.id : undefined,
  };
  return { factura, emisor: leerCopiaFiscal(invoice.issuer_snapshot), numeroOcupado: raw.attempt?.status === "occupied", orderNumber: String(orderResult.data?.order_number ?? ""), receptor: {
    nombre: typeof payload?.businessName === "string" ? payload.businessName : null,
    condicion: typeof payload?.condition === "string" ? payload.condition : null,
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
