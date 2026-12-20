import "server-only";
import { CONDICIONES_FISCALES, TIPOS_DOCUMENTO } from "@/lib/content/compra";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import type { ConfiguracionAdmin, DatosFiscalesClienteAdmin, DatosVentaMetrica, FiltroArrepentimientos, FiltroPedidos, PaginaPedidosCliente, PedidoAdmin, PedidoDetalleAdmin, SolicitudAdmin, ClienteAdmin, TransicionPedido, ResumenPedidoCliente, EstadoPagoMercadoPagoAdmin, IncidenciaPagoMercadoPagoAdmin, IntentoPagoMercadoPagoAdmin, MedioPagoPedidoAdmin, DevolucionPedidoAdmin, DevolucionListaAdmin } from "@/types/admin-pedidos";
import type { CondicionFiscal, TipoDocumento } from "@/types/pedidos";

const PAGE_SIZE = 20;

// Misma prioridad que mp_estado_publico. El historial conserva su orden original.
export function intentoEfectivoMercadoPago(intentos: readonly IntentoPagoMercadoPagoAdmin[]) {
  function prioridad(intento: IntentoPagoMercadoPagoAdmin) {
    if (intento.referencia !== null && ["approved", "refunded", "charged_back"].includes(intento.estado)) return 2;
    return ["pending", "uncertain", "creating"].includes(intento.estado) ? 1 : 0;
  }
  return intentos.reduce<IntentoPagoMercadoPagoAdmin | null>((mejor, actual) => {
    if (!mejor) return actual;
    const diferencia = prioridad(actual) - prioridad(mejor);
    return diferencia > 0 || (diferencia === 0 && actual.numero > mejor.numero) ? actual : mejor;
  }, null);
}

function unico<T>(data: T | T[] | null): T | null { return Array.isArray(data) ? data[0] ?? null : data; }
function dinero(value: number | string | null): number { return value === null ? 0 : Number(value); }

type FilaOrden = {
  id: string; order_number: string; status: PedidoAdmin["estado"]; payment_method: MedioPagoPedidoAdmin; created_at: string; updated_at: string; payment_confirmed_at: string | null;
  completed_at: string | null; cancellation_reason: string | null; version: number; subtotal: number | string; total: number | string;
  contact_first_name: string; contact_last_name: string; contact_email: string; contact_phone: string;
  billing_document_type?: string | null; billing_document_number?: string | null; billing_tax_condition?: string | null; billing_business_name?: string | null;
};
type FilaItem = {
  id: string; product_id: string | null; product_name_snapshot: string; sku_snapshot: string | null;
  variant_attribute_snapshot: string | null; variant_value_snapshot: string | null; quantity: number;
  unit_price: number | string; subtotal: number | string; unit_cost_snapshot?: number | string | null;
  vat_rate_snapshot?: number | string | null;
};
type FilaClienteAdmin = {
  id: string; first_name: string; last_name: string; email: string; phone: string; created_at: string; version: number;
  document_type?: string | null; document_number?: string | null; tax_condition?: string | null; business_name?: string | null;
};

function esTipoDocumento(valor: string): valor is TipoDocumento {
  return TIPOS_DOCUMENTO.some((tipo) => tipo === valor);
}

function tipoDocumentoValido(valor: string | null | undefined): TipoDocumento | null | undefined {
  if (valor === null || valor === undefined) return valor;
  if (!esTipoDocumento(valor)) throw new Error("No se pudieron leer los datos fiscales del cliente.");
  return valor;
}

function esCondicionFiscal(valor: string): valor is CondicionFiscal {
  return CONDICIONES_FISCALES.some((condicion) => condicion === valor);
}

function condicionFiscalValida(valor: string | null | undefined): CondicionFiscal | null | undefined {
  if (valor === null || valor === undefined) return valor;
  if (!esCondicionFiscal(valor)) throw new Error("No se pudieron leer los datos fiscales del cliente.");
  return valor;
}

function mapearPedido(fila: FilaOrden, items: FilaItem[], conCosto: boolean): PedidoAdmin {
  return {
    id: fila.id, numero: fila.order_number, estado: fila.status, creadoEn: fila.created_at,
    pagoConfirmadoEn: fila.payment_confirmed_at, completadoEn: fila.completed_at, canceladoEn: fila.status === "CANCELLED" ? fila.updated_at : null,
    motivoCancelacion: fila.cancellation_reason, subtotal: dinero(fila.subtotal), total: dinero(fila.total),
    nombreCliente: fila.contact_first_name, apellidoCliente: fila.contact_last_name, email: fila.contact_email, telefono: fila.contact_phone,
    costoVisible: conCosto,
    items: items.map((item) => ({ id: item.id, nombre: item.product_name_snapshot, sku: item.sku_snapshot,
      variante: item.variant_attribute_snapshot && item.variant_value_snapshot ? `${item.variant_attribute_snapshot}: ${item.variant_value_snapshot}` : null,
      cantidad: item.quantity, precioUnitario: dinero(item.unit_price), subtotal: dinero(item.subtotal),
      costoUnitario: conCosto && item.unit_cost_snapshot !== undefined && item.unit_cost_snapshot !== null ? dinero(item.unit_cost_snapshot) : null,
      alicuotaSnapshot: item.vat_rate_snapshot === undefined ? undefined : item.vat_rate_snapshot === null ? null : Number(item.vat_rate_snapshot) as 21 | 10.5 | 0 })),
  };
}

function inicioDiaSiguiente(fecha: string): string {
  const dia = new Date(`${fecha}T00:00:00.000Z`);
  dia.setUTCDate(dia.getUTCDate() + 1);
  return `${dia.toISOString().slice(0, 10)}T00:00:00-03:00`;
}

function textoBusquedaSeguro(consulta: string): string {
  return consulta.replace(/[^\p{L}\p{N}@._ -]/gu, " ").trim();
}

function normalizarTelefono(valor: string): string { return valor.replace(/\D/g, ""); }
function consultaSoloTelefono(consulta: string): string | null {
  return /^[\d\s()+.-]+$/.test(consulta) ? normalizarTelefono(consulta) : null;
}
function coincideTexto(valor: string | null | undefined, consulta: string): boolean {
  return (valor ?? "").toLocaleLowerCase("es").includes(consulta.toLocaleLowerCase("es"));
}

/** Lista paginada. No solicita snapshots de costo cuando el rol no tiene PRICES:VIEW. */
export async function listarPedidos(filtro: FiltroPedidos, conCosto: boolean): Promise<{ items: PedidoAdmin[]; total: number }> {
  const admin = crearClienteAdmin();
  const crearConsulta = () => {
    let query = admin.from("orders").select("id,order_number,status,created_at,updated_at,payment_confirmed_at,completed_at,cancellation_reason,version,subtotal,total,contact_first_name,contact_last_name,contact_email,contact_phone", { count: "exact" });
    if (filtro.estado !== "todos") query = query.eq("status", filtro.estado);
    if (filtro.desde) query = query.gte("created_at", `${filtro.desde}T00:00:00-03:00`);
    if (filtro.hasta) query = query.lt("created_at", inicioDiaSiguiente(filtro.hasta));
    return query.order("created_at", { ascending: false }).order("id", { ascending: false });
  };
  const consulta = textoBusquedaSeguro(filtro.consulta);
  let filas: FilaOrden[];
  let total: number;
  if (!consulta) {
    const offset = (filtro.pagina - 1) * PAGE_SIZE;
    const { data, error, count } = await crearConsulta().range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error(`No se pudieron leer los pedidos (${error.code})`);
    filas = (data ?? []) as FilaOrden[];
    total = count ?? 0;
  } else {
    const candidatas: FilaOrden[] = [];
    let offset = 0;
    let totalCandidatas = 0;
    const lote = 500;
    while (true) {
      const { data, error, count } = await crearConsulta().range(offset, offset + lote - 1);
      if (error) throw new Error(`No se pudieron leer los pedidos (${error.code})`);
      const filasLote = (data ?? []) as FilaOrden[];
      totalCandidatas = count ?? totalCandidatas;
      candidatas.push(...filasLote);
      if (filasLote.length < lote) break;
      offset += lote;
    }
    const needle = consulta.toLocaleLowerCase("es");
    const telefono = consultaSoloTelefono(consulta);
    const coincidentes = candidatas.filter((fila) => coincideTexto(fila.order_number, needle)
      || coincideTexto(fila.contact_email, needle) || coincideTexto(fila.contact_first_name, needle) || coincideTexto(fila.contact_last_name, needle)
      || Boolean(telefono && normalizarTelefono(fila.contact_phone).includes(telefono)));
    filas = coincidentes.slice((filtro.pagina - 1) * PAGE_SIZE, filtro.pagina * PAGE_SIZE);
    total = coincidentes.length;
    if (candidatas.length < totalCandidatas) throw new Error("No se pudo completar la búsqueda de pedidos.");
  }
  if (!filas.length) return { items: [], total };
  const pedidoIds = filas.map((fila) => fila.id);
  const seleccionItems = conCosto
    ? await admin.from("order_items").select("id,order_id,product_id,product_name_snapshot,sku_snapshot,variant_attribute_snapshot,variant_value_snapshot,quantity,unit_price,subtotal,unit_cost_snapshot").in("order_id", pedidoIds).order("id")
    : await admin.from("order_items").select("id,order_id,product_id,product_name_snapshot,sku_snapshot,variant_attribute_snapshot,variant_value_snapshot,quantity,unit_price,subtotal").in("order_id", pedidoIds).order("id");
  const { data: items, error: itemsError } = seleccionItems;
  if (itemsError) throw new Error(`No se pudieron leer los ítems (${itemsError.code})`);
  const porPedido = new Map<string, FilaItem[]>();
  for (const item of items ?? []) porPedido.set(item.order_id, [...(porPedido.get(item.order_id) ?? []), item]);
  return { items: filas.map((fila) => mapearPedido(fila, porPedido.get(fila.id) ?? [], conCosto)), total };
}

export async function obtenerPedido(id: string, conCosto: boolean): Promise<PedidoDetalleAdmin | null> {
  const admin = crearClienteAdmin();
  const { data, error } = await admin.from("orders").select("id,order_number,status,payment_method,created_at,updated_at,payment_confirmed_at,completed_at,cancellation_reason,version,subtotal,total,contact_first_name,contact_last_name,contact_email,contact_phone,customer_id,billing_document_type,billing_document_number,billing_tax_condition,billing_business_name").eq("id", id).maybeSingle();
  if (error) throw new Error(`No se pudo leer el pedido (${error.code})`);
  const fila = data as (FilaOrden & { customer_id: string }) | null;
  if (!fila) return null;
  const [items, history, attemptsResult, incidentsResult, refundResult] = await Promise.all([
    conCosto
      ? admin.from("order_items").select("id,product_id,product_name_snapshot,sku_snapshot,variant_attribute_snapshot,variant_value_snapshot,quantity,unit_price,subtotal,unit_cost_snapshot,vat_rate_snapshot").eq("order_id", id).order("id")
      : admin.from("order_items").select("id,product_id,product_name_snapshot,sku_snapshot,variant_attribute_snapshot,variant_value_snapshot,quantity,unit_price,subtotal,vat_rate_snapshot").eq("order_id", id).order("id"),
    admin.from("order_status_history").select("from_status,to_status,actor_id,created_at,reason,origin,provider_reference,admin_profiles!order_status_history_actor_id_fkey(full_name)").eq("order_id", id).order("created_at"),
    fila.payment_method === "MERCADO_PAGO"
      ? admin.from("mp_payment_attempts").select("attempt_number,status,payment_id,created_at").eq("order_id", id).order("attempt_number")
      : Promise.resolve({ data: [], error: null }),
    fila.payment_method === "MERCADO_PAGO"
      ? admin.from("mp_payment_incidents").select("kind,provider_reference,status,created_at").eq("order_id", id).order("created_at")
      : Promise.resolve({ data: [], error: null }),
    admin.from("order_refunds").select("id,amount,payment_method,status,created_by,created_at,completed_by,completed_at,completion_reference,completion_origin").eq("order_id", id).maybeSingle(),
  ]);
  if (items.error || history.error || attemptsResult.error || incidentsResult.error || refundResult.error) throw new Error(`No se pudo leer el detalle (${items.error?.code ?? history.error?.code ?? attemptsResult.error?.code ?? incidentsResult.error?.code ?? refundResult.error?.code})`);
  const pedido = mapearPedido(fila, items.data ?? [], conCosto);
  const historial = ((history.data ?? []) as { from_status: TransicionPedido["desde"]; to_status: TransicionPedido["hacia"]; actor_id: string | null; created_at: string; reason: string | null; origin: "ADMIN" | "MERCADO_PAGO"; provider_reference: string | null; admin_profiles: { full_name: string } | { full_name: string }[] | null }[]).map((item) => {
    const actor = unico(item.admin_profiles);
    return { desde: item.from_status, hacia: item.to_status, actor: item.origin === "MERCADO_PAGO" ? "Mercado Pago" : actor?.full_name ?? "Usuario administrativo", fecha: item.created_at, motivo: item.reason, origen: item.origin, referencia: item.provider_reference };
  });
  const intentos = ((attemptsResult.data ?? []) as { attempt_number: number; status: EstadoPagoMercadoPagoAdmin; payment_id: string | null; created_at: string }[]).map((item): IntentoPagoMercadoPagoAdmin => ({ estado: item.status, referencia: item.payment_id, numero: item.attempt_number, creadoEn: item.created_at }));
  const incidencias = ((incidentsResult.data ?? []) as { kind: string; provider_reference: string; status: string; created_at: string }[]).map((item): IncidenciaPagoMercadoPagoAdmin => ({ tipo: item.kind, referencia: item.provider_reference, estado: item.status, creadaEn: item.created_at }));
  let devolucion: DevolucionPedidoAdmin | null = null;
  if (refundResult.data) {
    const refund = refundResult.data as { id: string; amount: number | string; payment_method: MedioPagoPedidoAdmin; status: "PENDING" | "DONE"; created_by: string; created_at: string; completed_by: string | null; completed_at: string | null; completion_reference: string | null; completion_origin: "ADMIN" | "MERCADO_PAGO" | null };
    const perfilIds = [refund.created_by, refund.completed_by].filter((item): item is string => item !== null);
    const perfiles = perfilIds.length ? await admin.from("admin_profiles").select("id,full_name").in("id", perfilIds) : { data: [], error: null };
    if (perfiles.error) throw new Error(`No se pudo leer la auditoría de devolución (${perfiles.error.code})`);
    const nombres = new Map((perfiles.data ?? []).map((perfil) => [perfil.id, perfil.full_name]));
    devolucion = { id: refund.id, importe: dinero(refund.amount), medioPago: refund.payment_method, estado: refund.status, creadaEn: refund.created_at,
      creadaPor: nombres.get(refund.created_by) ?? "Usuario administrativo", completadaEn: refund.completed_at,
      completadaPor: refund.completed_by ? nombres.get(refund.completed_by) ?? "Usuario administrativo" : null,
      referencia: refund.completion_reference, origen: refund.completion_origin };
  }
  const efectivo = intentoEfectivoMercadoPago(intentos);
  return { ...pedido, version: fila.version, customerId: fila.customer_id, historial, devolucion,
    medioPago: fila.payment_method,
    pagoMercadoPago: fila.payment_method === "MERCADO_PAGO" ? { ultimoEstado: efectivo?.estado ?? null, referencia: efectivo?.referencia ?? null, intentos, incidencias } : null,
    datosFiscales: { tipoDocumento: fila.billing_document_type ?? null, numeroDocumento: fila.billing_document_number ?? null,
      condicionFiscal: fila.billing_tax_condition ?? null, razonSocial: fila.billing_business_name ?? null } };
}

export async function listarDevoluciones(estado: DevolucionPedidoAdmin["estado"], pagina = 1): Promise<{ items: DevolucionListaAdmin[]; total: number; pagina: number; totalPaginas: number }> {
  const admin = crearClienteAdmin();
  const offset = (Math.max(1, pagina) - 1) * PAGE_SIZE;
  const { data, error, count } = await admin.from("order_refunds").select("id,order_id,amount,payment_method,created_at,completed_by,completed_at,completion_reference,completion_origin,orders!inner(order_number,contact_first_name,contact_last_name)", { count: "exact" })
    .eq("status", estado)
    .order(estado === "DONE" ? "completed_at" : "created_at", { ascending: estado === "PENDING" })
    .order("id", { ascending: true }).range(offset, offset + PAGE_SIZE - 1);
  if (error) throw new Error(`No se pudieron leer las devoluciones (${error.code})`);
  const rows = (data ?? []) as unknown as { id: string; order_id: string; amount: number | string; payment_method: MedioPagoPedidoAdmin; created_at: string; completed_by: string | null; completed_at: string | null; completion_reference: string | null; completion_origin: DevolucionListaAdmin["origen"]; orders: { order_number: string; contact_first_name: string; contact_last_name: string } | { order_number: string; contact_first_name: string; contact_last_name: string }[] }[];
  const ids = [...new Set(rows.flatMap(row => row.completed_by ? [row.completed_by] : []))];
  const perfiles = ids.length ? await admin.from("admin_profiles").select("id,full_name").in("id", ids) : { data: [], error: null };
  if (perfiles.error) throw new Error("No se pudo leer el responsable de la devolución");
  const nombres = new Map((perfiles.data ?? []).map(perfil => [perfil.id, perfil.full_name]));
  const items = rows.map((row) => {
    const order = unico(row.orders);
    return {
      id: row.id, pedidoId: row.order_id, numero: order?.order_number ?? "Pedido",
      cliente: order ? order.contact_first_name + " " + order.contact_last_name : "Cliente",
      importe: dinero(row.amount), medioPago: row.payment_method, creadaEn: row.created_at,
      completadaEn: row.completed_at, origen: row.completion_origin, referencia: row.completion_reference,
      completadaPor: row.completed_by ? nombres.get(row.completed_by) ?? "Usuario administrativo" : null,
    };
  });
  const total = count ?? 0;
  return { items, total, pagina: Math.max(1, pagina), totalPaginas: Math.ceil(total / PAGE_SIZE) };
}

export async function listarArrepentimientos(filtro: FiltroArrepentimientos): Promise<{ items: SolicitudAdmin[]; total: number; pagina: number; totalPaginas: number }> {
  const admin = crearClienteAdmin();
  let query = admin.from("withdrawal_requests").select("id,confirmation_code,order_number_entered,email,reason,internal_note,status,created_at,handled_at,handled_by,order_id", { count: "exact" });
  if (filtro.estado !== "todos") query = query.eq("status", filtro.estado);
  const consulta = textoBusquedaSeguro(filtro.consulta);
  if (consulta) query = query.or(`confirmation_code.ilike.%${consulta}%,order_number_entered.ilike.%${consulta}%,email.ilike.%${consulta}%`);
  const offset = (filtro.pagina - 1) * PAGE_SIZE;
  const { data, error, count } = await query.order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + PAGE_SIZE - 1);
  if (error) throw new Error(`No se pudieron leer las solicitudes (${error.code})`);
  const filas = (data ?? []) as { id: string; confirmation_code: string; order_number_entered: string; email: string; reason: string | null; internal_note: string | null; status: SolicitudAdmin["estado"]; created_at: string; handled_at: string | null; handled_by: string | null; order_id: string | null }[];
  const perfilesIds = [...new Set(filas.map((fila) => fila.handled_by).filter((id): id is string => id !== null))];
  const perfilesResultado = perfilesIds.length ? await admin.from("admin_profiles").select("id,full_name").in("id", perfilesIds) : { data: [], error: null };
  if (perfilesResultado.error) throw new Error(`No se pudieron leer los responsables (${perfilesResultado.error.code})`);
  const nombresPerfiles = new Map((perfilesResultado.data ?? []).map((perfil) => [perfil.id, perfil.full_name]));
  const resultado: SolicitudAdmin[] = [];
  for (const fila of filas) {
    const numero = fila.order_number_entered.trim();
    const { data: candidatas, error: errorPedido } = await admin.from("orders").select("id,order_number,contact_email").ilike("order_number", numero);
    if (errorPedido) throw new Error(`No se pudo cotejar la solicitud (${errorPedido.code})`);
    const pedido = (candidatas ?? []).find((item) => item.order_number.trim().toLocaleLowerCase("es") === numero.toLocaleLowerCase("es")) ?? null;
    const coincide = pedido && pedido.contact_email.trim().toLocaleLowerCase("es") === fila.email.trim().toLocaleLowerCase("es");
    resultado.push({ id: fila.id, codigo: fila.confirmation_code, numeroPedidoIngresado: fila.order_number_entered, email: fila.email,
      motivo: fila.reason, notaInterna: fila.internal_note, estado: fila.status, creadoEn: fila.created_at,
      atendidoPor: fila.handled_by ? nombresPerfiles.get(fila.handled_by) ?? "Usuario administrativo" : null, atendidoEn: fila.handled_at,
      cotejo: !pedido ? "sin_pedido" : coincide ? "coincide" : "discrepante",
      ...(pedido ? { pedidoRevisionId: String(pedido.id) } : {}), ...(coincide && pedido ? { pedidoId: String(pedido.id) } : {}) });
  }
  const total = count ?? 0;
  return { items: resultado, total, pagina: filtro.pagina, totalPaginas: Math.ceil(total / PAGE_SIZE) };
}

export async function listarClientes(consulta = "", pagina = 1): Promise<{ items: ClienteAdmin[]; total: number }> {
  const admin = crearClienteAdmin();
  const busqueda = textoBusquedaSeguro(consulta);
  const crearConsulta = () => admin.from("customers").select("id,first_name,last_name,email,phone,created_at", { count: "exact" })
    .order("last_name").order("first_name").order("id");
  let filas: { id: string; first_name: string; last_name: string; email: string; phone: string; created_at: string }[];
  let total: number;
  if (!busqueda) {
    const { data, error, count } = await crearConsulta().range((pagina - 1) * PAGE_SIZE, pagina * PAGE_SIZE - 1);
    if (error) throw new Error(`No se pudieron leer los clientes (${error.code})`);
    filas = (data ?? []) as typeof filas;
    total = count ?? 0;
  } else {
    const candidatas: typeof filas = [];
    let offset = 0;
    let totalCandidatas = 0;
    const lote = 500;
    while (true) {
      const { data, error, count } = await crearConsulta().range(offset, offset + lote - 1);
      if (error) throw new Error(`No se pudieron leer los clientes (${error.code})`);
      const filasLote = (data ?? []) as typeof filas;
      totalCandidatas = count ?? totalCandidatas;
      candidatas.push(...filasLote);
      if (filasLote.length < lote) break;
      offset += lote;
    }
    const needle = busqueda.toLocaleLowerCase("es");
    const telefono = consultaSoloTelefono(busqueda);
    filas = candidatas.filter((fila) => coincideTexto(fila.first_name, needle) || coincideTexto(fila.last_name, needle)
      || coincideTexto(fila.email, needle) || Boolean(telefono && normalizarTelefono(fila.phone).includes(telefono)))
      .slice((pagina - 1) * PAGE_SIZE, pagina * PAGE_SIZE);
    total = candidatas.filter((fila) => coincideTexto(fila.first_name, needle) || coincideTexto(fila.last_name, needle)
      || coincideTexto(fila.email, needle) || Boolean(telefono && normalizarTelefono(fila.phone).includes(telefono))).length;
    if (candidatas.length < totalCandidatas) throw new Error("No se pudo completar la búsqueda de clientes.");
  }
  const items: ClienteAdmin[] = [];
  for (const cliente of filas) {
    const { data: orders, error: ordersError } = await admin.from("orders").select("total,payment_confirmed_at").eq("customer_id", cliente.id).in("status", ["CONFIRMED", "COMPLETED"]);
    if (ordersError) throw new Error(`No se pudo resumir el cliente (${ordersError.code})`);
    const pedidos = (orders ?? []) as { total: number | string; payment_confirmed_at: string | null }[];
    items.push({ id: cliente.id, nombre: cliente.first_name, apellido: cliente.last_name, email: cliente.email, telefono: cliente.phone, creadoEn: cliente.created_at,
      cantidadPedidos: pedidos.length, totalHistorico: pedidos.reduce((total, p) => total + dinero(p.total), 0),
      ultimaCompra: pedidos.map((p) => p.payment_confirmed_at).filter((v): v is string => Boolean(v)).sort().at(-1) ?? null,
      historicoSinFecha: pedidos.some((p) => p.payment_confirmed_at === null) });
  }
  return { items, total };
}

export async function obtenerCliente(id: string, incluirFiscal: boolean): Promise<(ClienteAdmin & { version: number } & Partial<DatosFiscalesClienteAdmin>) | null> {
  const admin = crearClienteAdmin();
  const resultadoCliente = incluirFiscal
    ? await admin.from("customers").select("id,first_name,last_name,email,phone,created_at,version,document_type,document_number,tax_condition,business_name").eq("id", id).maybeSingle()
    : await admin.from("customers").select("id,first_name,last_name,email,phone,created_at,version").eq("id", id).maybeSingle();
  const { data, error } = resultadoCliente;
  if (error) throw new Error(`No se pudo leer el cliente (${error.code})`);
  if (!data) return null;
  const fila = data as FilaClienteAdmin;
  const { data: pedidos, error: errorPedidos } = await admin.from("orders").select("status,total,payment_confirmed_at").eq("customer_id", fila.id).in("status", ["CONFIRMED", "COMPLETED"]);
  if (errorPedidos) throw new Error(`No se pudo resumir el cliente (${errorPedidos.code})`);
  const historico = pedidos ?? [];
  const cliente: ClienteAdmin = { id: fila.id, nombre: fila.first_name, apellido: fila.last_name, email: fila.email, telefono: fila.phone,
    creadoEn: fila.created_at, cantidadPedidos: historico.length, totalHistorico: historico.reduce((total, pedido) => total + dinero(pedido.total), 0),
    ultimaCompra: historico.map((pedido) => pedido.payment_confirmed_at).filter((fecha): fecha is string => Boolean(fecha)).sort().at(-1) ?? null,
    historicoSinFecha: historico.some((pedido) => pedido.payment_confirmed_at === null) };
  return { ...cliente, version: fila.version, ...(incluirFiscal ? {
    documentType: tipoDocumentoValido(fila.document_type), documentNumber: fila.document_number,
    taxCondition: condicionFiscalValida(fila.tax_condition), businessName: fila.business_name,
  } : {}) };
}

export async function listarPedidosCliente(customerId: string, pagina = 1): Promise<PaginaPedidosCliente> {
  const admin = crearClienteAdmin();
  const { data, error, count } = await admin.from("orders").select("id,order_number,status,created_at,total", { count: "exact" }).eq("customer_id", customerId)
    .order("created_at", { ascending: false }).order("id", { ascending: false }).range((pagina - 1) * PAGE_SIZE, pagina * PAGE_SIZE - 1);
  if (error) throw new Error(`No se pudieron leer los pedidos del cliente (${error.code})`);
  const total = count ?? 0;
  const items: ResumenPedidoCliente[] = (data ?? []).map((pedido) => ({ id: pedido.id, numero: pedido.order_number, estado: pedido.status, creadoEn: pedido.created_at, importe: dinero(pedido.total) }));
  return { items, total, pagina, totalPaginas: Math.ceil(total / PAGE_SIZE) };
}

export async function leerConfiguracionAdmin(): Promise<ConfiguracionAdmin> {
  const admin = crearClienteAdmin();
  const { data, error } = await admin.from("settings").select("version,store_name,branch_name,address,phone,email,opening_hours,facebook_url,instagram_url,whatsapp_number,chilavert_branch_name,chilavert_address,chilavert_phone,chilavert_opening_hours,chilavert_whatsapp_number,murguiondo_maps_url,chilavert_maps_url,whatsapp_general_template,pickup_text,whatsapp_proof_template,whatsapp_shipping_template,transfer_alias,transfer_cbu,transfer_holder,transfer_bank,transfer_instructions,purchase_enabled,hero_title,hero_subtitle,hero_button_text,hero_button_href").eq("id", 1).single();
  if (error || !data) throw new Error(`No se pudo leer la configuración (${error?.code ?? "sin fila"})`);
  const d = data as Record<string, unknown>;
  return { version: Number(d.version), storeName: String(d.store_name), branchName: d.branch_name as string | null, address: d.address as string | null,
    phone: d.phone as string | null, email: d.email as string | null, openingHours: d.opening_hours as string | null, facebookUrl: d.facebook_url as string | null,
    instagramUrl: d.instagram_url as string | null, whatsappNumber: d.whatsapp_number as string | null,
    chilavertBranchName: d.chilavert_branch_name as string | null, chilavertAddress: d.chilavert_address as string | null,
    chilavertPhone: d.chilavert_phone as string | null, chilavertOpeningHours: d.chilavert_opening_hours as string | null,
    chilavertWhatsappNumber: d.chilavert_whatsapp_number as string | null, murguiondoMapsUrl: d.murguiondo_maps_url as string | null,
    chilavertMapsUrl: d.chilavert_maps_url as string | null, whatsappGeneralTemplate: String(d.whatsapp_general_template), pickupText: String(d.pickup_text),
    whatsappProofTemplate: String(d.whatsapp_proof_template), whatsappShippingTemplate: String(d.whatsapp_shipping_template), transferAlias: d.transfer_alias as string | null,
    transferCbu: d.transfer_cbu as string | null, transferHolder: d.transfer_holder as string | null, transferBank: d.transfer_bank as string | null,
    transferInstructions: d.transfer_instructions as string | null, purchaseEnabled: Boolean(d.purchase_enabled), heroTitle: d.hero_title as string | null,
    heroSubtitle: d.hero_subtitle as string | null, heroButtonText: d.hero_button_text as string | null, heroButtonHref: d.hero_button_href as string | null };
}

export async function obtenerMetricasPedidos(desde: string | null, hasta: string | null, conCosto: boolean): Promise<DatosVentaMetrica[]> {
  const admin = crearClienteAdmin();
  const result: DatosVentaMetrica[] = [];
  const pagina = 500;
  const lote = 50;
  for (let offset = 0; ; ) {
    let query = admin.from("orders").select("id,order_number,status,payment_confirmed_at,total").in("status", ["CONFIRMED", "COMPLETED"]);
    if (desde) query = query.gte("payment_confirmed_at", `${desde}T00:00:00-03:00`);
    if (hasta) query = query.lt("payment_confirmed_at", inicioDiaSiguiente(hasta));
    const { data, error } = await query.order("id").range(offset, offset + pagina - 1);
    if (error) throw new Error(`No se pudieron leer las métricas (${error.code})`);
    if (!data?.length) break;
    offset += data.length;
    const ventas = new Map<string, DatosVentaMetrica>();
    for (const order of data) {
      ventas.set(order.id, {
        id: order.id, orderNumber: order.order_number, status: order.status,
        paymentConfirmedAt: order.payment_confirmed_at, total: dinero(order.total), items: [],
      });
    }
    const ids = [...ventas.keys()];
    for (let i = 0; i < ids.length; i += lote) {
      const pedidos = ids.slice(i, i + lote);
      for (let inicio = 0; ; ) {
        const columnas = "order_id,product_id,sku_snapshot,product_name_snapshot,quantity,subtotal";
        const consulta = conCosto
          ? admin.from("order_items").select(`${columnas},unit_cost_snapshot`)
          : admin.from("order_items").select(columnas);
        const { data: filas, error: errorItems } = await consulta.in("order_id", pedidos).order("id").range(inicio, inicio + pagina - 1);
        if (errorItems) throw new Error(`No se pudieron leer las líneas de métricas (${errorItems.code})`);
        if (!filas?.length) break;
        inicio += filas.length;
        for (const item of filas) {
          const costo = conCosto && "unit_cost_snapshot" in item ? item.unit_cost_snapshot : null;
          ventas.get(item.order_id)?.items.push({
            productId: item.product_id, sku: item.sku_snapshot, name: item.product_name_snapshot,
            quantity: item.quantity, subtotal: dinero(item.subtotal),
            unitCostSnapshot: costo == null ? null : Number(costo),
          });
        }
      }
    }
    result.push(...ventas.values());
  }
  return result;
}

export async function obtenerVersionPedido(id: string): Promise<{ version: number; estado: PedidoAdmin["estado"] } | null> {
  const admin = crearClienteAdmin();
  const { data, error } = await admin.from("orders").select("version,status").eq("id", id).maybeSingle();
  if (error) throw new Error(`No se pudo leer la versión (${error.code})`);
  return data ? { version: Number(data.version), estado: data.status as PedidoAdmin["estado"] } : null;
}

async function contarPedidosEstado(estado: "NEW" | "CONFIRMED"): Promise<number | null> {
  const admin = crearClienteAdmin();
  const { count, error } = await admin.from("orders").select("id", { count: "exact", head: true }).eq("status", estado);
  if (error) return null;
  return count ?? 0;
}

export async function contarPedidosNuevos(): Promise<number | null> { return contarPedidosEstado("NEW"); }
export async function contarPedidosConfirmados(): Promise<number | null> { return contarPedidosEstado("CONFIRMED"); }

export async function contarPedidosSinFechaDePago(): Promise<number | null> {
  const admin = crearClienteAdmin();
  const { count, error } = await admin.from("orders").select("id", { count: "exact", head: true })
    .in("status", ["CONFIRMED", "COMPLETED"]).is("payment_confirmed_at", null);
  if (error) return null;
  return count ?? 0;
}

export async function contarSolicitudesPendientes(): Promise<number | null> {
  const admin = crearClienteAdmin();
  const { count, error } = await admin.from("withdrawal_requests").select("id", { count: "exact", head: true }).eq("status", "PENDING");
  if (error) return null;
  return count ?? 0;
}

export async function contarClientes(): Promise<number | null> {
  const admin = crearClienteAdmin();
  const { count, error } = await admin.from("customers").select("id", { count: "exact", head: true });
  if (error) return null;
  return count ?? 0;
}

export async function contarFacturas(): Promise<number | null> {
  const admin = crearClienteAdmin();
  const { count, error } = await admin.from("arca_invoices").select("id", { count: "exact", head: true });
  if (error) return null;
  return count ?? 0;
}
