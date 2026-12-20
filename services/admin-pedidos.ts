import "server-only";
import { revalidatePath } from "next/cache";
import { exigirPermiso } from "@/lib/auth/sesion";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { calcularMetricasPedidos, filtrarVentasPeriodo, rangoPeriodo } from "@/services/admin-pedidos-metricas";
import type { ClienteAdmin, ConfiguracionAdmin, DatosFiscalesClienteAdmin, MetricaPedidos, PaginaPedidosCliente, PedidoAdmin, PedidoDetalleAdmin, PeriodoPedidos, SolicitudAdmin, TransicionPedido } from "@/types/admin-pedidos";
import { validarAtenderArrepentimiento, validarCancelacionPedido, validarEdicionCliente, validarFiltrosArrepentimientos, validarFiltrosPedidos, validarSeccionConfiguracion, validarTransicionPedido } from "@/lib/validations/admin-pedidos";
import { listarPedidos, listarArrepentimientos, listarClientes, listarPedidosCliente, obtenerCliente, obtenerMetricasPedidos, obtenerPedido, leerConfiguracionAdmin, listarDevoluciones } from "./admin-pedidos-datos";
import { conciliarPedidoParaCancelacion } from "@/services/mercado-pago";

type ErrorOperacion = { ok: false; codigo: string; mensaje?: string; errores?: Record<string, string> };
export type ResultadoOperacion = { ok: true; mensaje?: string } | { ok: false; codigo: string; mensaje: string };
export type ResultadoOperacionConVersion = { ok: true; version: number; mensaje: string } | { ok: false; codigo: string; mensaje: string };
type ResultadoConDatos<T, E extends object = object> = ({ ok: true; data: T } & E) | ErrorOperacion;
type ClienteDetalle = ClienteAdmin & { version: number } & Partial<DatosFiscalesClienteAdmin>;
type PedidoPagina = { items: PedidoAdmin[]; total: number };
type ClientePagina = { items: ClienteAdmin[]; total: number };

/** Los errores de Supabase (PostgrestError) son objetos planos, no instancias de Error: se lee `message` igual. */
function mensajeDe(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && typeof (error as { message?: unknown }).message === "string") return (error as { message: string }).message;
  return "";
}

function errorAmigable(error: unknown): string {
  const mensaje = mensajeDe(error);
  if (mensaje.includes("admin_conflicto")) return "La información cambió mientras la editabas. Actualizá la página e intentá nuevamente.";
  if (mensaje.includes("pedido_bloqueado_por_factura")) return "No se puede cancelar: la factura está reservada, en conciliación o autorizada. Si ya tiene CAE, necesitás una nota de crédito.";
  if (mensaje.includes("pedido_transicion_invalida")) return "El estado del pedido cambió y esta acción ya no está disponible.";
  if (mensaje.includes("pedido_motivo_requerido")) return "Contanos el motivo de la cancelación.";
  if (mensaje.includes("pedido_confirmacion_requerida")) return "Confirmá la cancelación del pedido.";
  if (mensaje.includes("pedido_requiere_devolucion")) return "Este pedido está pagado. Usá la acción de cancelación con devolución.";
  if (mensaje.includes("mp_conciliacion")) return "No pudimos confirmar el estado de Mercado Pago. Reintentá la conciliación antes de cancelar.";
  if (mensaje.includes("mp_referencia_principal_incierta")) return "No pudimos identificar el pago principal. El pedido requiere revisión antes de cancelarlo.";
  if (mensaje.includes("pedido_bloqueado_por_factura")) return "No se puede cancelar porque la factura está reservada, en revisión o autorizada.";
  if (mensaje.includes("devolucion_referencia_requerida")) return "Ingresá la referencia de la devolución realizada.";
  if (mensaje.includes("compra_pausada")) return "La compra está pausada por el comercio. Tu carrito sigue guardado.";
  if (mensaje.includes("admin_sin_permiso")) return "No tenés permiso para hacer esto.";
  if (mensaje.includes("admin_no_encontrado")) return "No encontramos el registro. Puede que ya no exista.";
  return "No pudimos completar la operación. Intentá nuevamente.";
}

function capturar(error: unknown): Extract<ResultadoOperacion, { ok: false }> {
  return { ok: false, codigo: mensajeDe(error).split(":")[0] || "error", mensaje: errorAmigable(error) };
}

export async function cargarListaPedidos(entrada: unknown): Promise<ResultadoConDatos<PedidoPagina, { conCosto: boolean }>> {
  const contexto = await exigirPermiso("ORDERS", "VIEW");
  if (!contexto) return { ok: false as const, codigo: "sin_permiso" };
  const filtros = validarFiltrosPedidos(entrada);
  if (!filtros.ok) return { ok: false as const, codigo: "campos", errores: filtros.errores };
  try {
    const conCosto = contexto.permisos.has("PRICES:VIEW");
    return { ok: true as const, data: await listarPedidos(filtros.datos, conCosto), conCosto };
  } catch (error) { return capturar(error); }
}

export async function cargarPedido(id: string): Promise<ResultadoConDatos<PedidoDetalleAdmin>> {
  const contexto = await exigirPermiso("ORDERS", "VIEW");
  if (!contexto) return { ok: false as const, codigo: "sin_permiso" };
  try {
    const data = await obtenerPedido(id, contexto.permisos.has("PRICES:VIEW"));
    return data ? { ok: true as const, data } : { ok: false as const, codigo: "no_encontrado" };
  } catch (error) { return capturar(error); }
}

export async function cambiarEstadoPedido(entrada: unknown): Promise<ResultadoOperacion> {
  const validacion = validarTransicionPedido(entrada);
  if (!validacion.ok) return { ok: false, codigo: "campos", mensaje: Object.values(validacion.errores)[0] ?? "Revisá los datos." };
  const accion = validacion.datos.hacia === "CANCELLED" ? "DELETE" : "EDIT";
  const contexto = await exigirPermiso("ORDERS", accion);
  if (!contexto) return { ok: false, codigo: "sin_permiso", mensaje: "No tenés permiso para hacer esto." };
  try {
    const admin = crearClienteAdmin();
    if (validacion.datos.hacia === "CONFIRMED") {
      const { data: pedido, error: errorPedido } = await admin.from("orders").select("payment_method").eq("id", validacion.datos.pedidoId).maybeSingle();
      if (errorPedido) throw errorPedido;
      if (pedido?.payment_method === "MERCADO_PAGO") {
        return { ok: false, codigo: "pedido_confirmacion_manual_no_permitida", mensaje: "Los pagos de Mercado Pago se confirman automáticamente al validar la notificación." };
      }
    }
    const { error } = await admin.rpc("admin_order_transition", { p_actor: contexto.perfil.id, p_order: validacion.datos.pedidoId,
      p_version: validacion.datos.version, p_to: validacion.datos.hacia, p_reason: validacion.datos.motivo });
    if (error) throw error;
    revalidatePath("/admin"); revalidatePath("/admin/pedidos"); revalidatePath(`/admin/pedidos/${validacion.datos.pedidoId}`);
    return { ok: true, mensaje: "El pedido quedó actualizado." };
  } catch (error) { return capturar(error); }
}

export async function cancelarPedido(entrada: unknown): Promise<ResultadoOperacion> {
  const validacion = validarCancelacionPedido(entrada);
  if (!validacion.ok) return { ok: false, codigo: "campos", mensaje: Object.values(validacion.errores)[0] ?? "Revisá los datos." };
  try {
    const admin = crearClienteAdmin();
    const { data: pedido, error: pedidoError } = await admin.from("orders").select("payment_method,status,payment_confirmed_at").eq("id", validacion.datos.pedidoId).maybeSingle();
    if (pedidoError) throw pedidoError;
    if (!pedido) return { ok: false, codigo: "no_encontrado", mensaje: "No encontramos el pedido." };
    const contexto = await exigirPermiso("ORDERS", pedido.payment_method === "MERCADO_PAGO" && pedido.status === "CONFIRMED" || pedido.payment_confirmed_at ? "REFUND" : "DELETE");
    if (!contexto) return { ok: false, codigo: "sin_permiso", mensaje: "No tenés permiso para hacer esto." };
    const snapshot = pedido.payment_method === "MERCADO_PAGO" ? await conciliarPedidoParaCancelacion(validacion.datos.pedidoId) : [];
    const { error } = await admin.rpc("admin_cancel_order", {
      p_actor: contexto.perfil.id,
      p_order: validacion.datos.pedidoId,
      p_version: validacion.datos.version,
      p_reason_code: validacion.datos.motivoCodigo,
      p_reason: validacion.datos.motivo,
      p_confirm: validacion.datos.confirmar,
      p_request: validacion.datos.solicitudId,
      p_mp_snapshot: snapshot,
    });
    if (error) throw error;
    revalidatePath("/admin"); revalidatePath("/admin/pedidos"); revalidatePath("/admin/devoluciones"); revalidatePath(`/admin/pedidos/${validacion.datos.pedidoId}`); revalidatePath("/admin/arrepentimientos");
    return { ok: true, mensaje: "El pedido quedó cancelado. Si tenía un pago, la devolución quedó registrada para seguimiento." };
  } catch (error) { return capturar(error); }
}

export async function marcarDevolucionHecha(entrada: unknown): Promise<ResultadoOperacion> {
  if (!entrada || typeof entrada !== "object") return { ok: false, codigo: "campos", mensaje: "La devolución no es válida." };
  const valor = entrada as Record<string, unknown>;
  if (typeof valor.id !== "string" || !/^[0-9a-f-]{36}$/i.test(valor.id) || typeof valor.referencia !== "string" || valor.referencia.trim().length < 1 || valor.referencia.length > 200) return { ok: false, codigo: "campos", mensaje: "Ingresá una referencia válida." };
  const contexto = await exigirPermiso("ORDERS", "REFUND");
  if (!contexto) return { ok: false, codigo: "sin_permiso", mensaje: "No tenés permiso para registrar devoluciones." };
  try {
    const { error } = await crearClienteAdmin().rpc("admin_refund_complete", { p_actor: contexto.perfil.id, p_refund: valor.id, p_reference: valor.referencia.trim() });
    if (error) throw error;
    revalidatePath("/admin/devoluciones"); revalidatePath("/admin/pedidos");
    return { ok: true, mensaje: "La devolución quedó registrada como hecha." };
  } catch (error) { return capturar(error); }
}

export async function cargarDevoluciones(estado: "PENDING" | "DONE", pagina: number) {
  const contexto = await exigirPermiso("ORDERS", "VIEW");
  if (!contexto) return { ok: false as const, codigo: "sin_permiso" };
  try { return { ok: true as const, data: await listarDevoluciones(estado, pagina) }; }
  catch (error) { return capturar(error); }
}

export async function cargarArrepentimientos(entrada: unknown = {}): Promise<ResultadoConDatos<{ items: SolicitudAdmin[]; total: number; pagina: number; totalPaginas: number }>> {
  const contexto = await exigirPermiso("ORDERS", "VIEW");
  if (!contexto) return { ok: false as const, codigo: "sin_permiso" };
  const filtro = validarFiltrosArrepentimientos(entrada);
  if (!filtro.ok) return { ok: false as const, codigo: "campos", errores: filtro.errores };
  try { return { ok: true as const, data: await listarArrepentimientos(filtro.datos) }; }
  catch (error) { return capturar(error); }
}

export async function atenderArrepentimiento(entrada: unknown): Promise<ResultadoOperacion> {
  const contexto = await exigirPermiso("ORDERS", "EDIT");
  if (!contexto) return { ok: false, codigo: "sin_permiso", mensaje: "No tenés permiso para hacer esto." };
  const validacion = validarAtenderArrepentimiento(entrada);
  if (!validacion.ok) return { ok: false, codigo: "campos", mensaje: Object.values(validacion.errores)[0] ?? "La solicitud no es válida." };
  try {
    const admin = crearClienteAdmin();
    const { error } = await admin.rpc("admin_withdrawal_attend", { p_actor: contexto.perfil.id, p_request: validacion.datos.solicitudId,
      p_order: validacion.datos.pedidoId, p_note: validacion.datos.notaInterna });
    if (error) throw error;
    revalidatePath("/admin/arrepentimientos");
    return { ok: true, mensaje: "La solicitud quedó atendida." };
  } catch (error) { return capturar(error); }
}

export async function cargarClientes(consulta = "", pagina = 1): Promise<ResultadoConDatos<ClientePagina>> {
  const contexto = await exigirPermiso("CUSTOMERS", "VIEW");
  if (!contexto) return { ok: false as const, codigo: "sin_permiso" };
  const paginaSegura = Number.isSafeInteger(pagina) && pagina > 0 ? pagina : 1;
  try { return { ok: true as const, data: await listarClientes(consulta.slice(0, 120), paginaSegura) }; }
  catch (error) { return capturar(error); }
}

export async function cargarCliente(id: string, pagina = 1): Promise<ResultadoConDatos<ClienteDetalle, { pedidosResumen: PaginaPedidosCliente; puedeVerPedidos: boolean }>> {
  const contexto = await exigirPermiso("CUSTOMERS", "VIEW");
  if (!contexto) return { ok: false as const, codigo: "sin_permiso" };
  try {
    const data = await obtenerCliente(id, contexto.permisos.has("CUSTOMERS:EDIT"));
    if (!data) return { ok: false as const, codigo: "no_encontrado" };
    const paginaSegura = Number.isSafeInteger(pagina) && pagina > 0 ? pagina : 1;
    const pedidosResumen = await listarPedidosCliente(id, paginaSegura);
    return { ok: true as const, data, pedidosResumen, puedeVerPedidos: contexto.permisos.has("ORDERS:VIEW") };
  } catch (error) { return capturar(error); }
}

export async function guardarCliente(entrada: unknown): Promise<ResultadoOperacionConVersion> {
  const validacion = validarEdicionCliente(entrada);
  if (!validacion.ok) return { ok: false, codigo: "campos", mensaje: Object.values(validacion.errores)[0] ?? "Revisá los datos." };
  const contexto = await exigirPermiso("CUSTOMERS", "EDIT");
  if (!contexto) return { ok: false, codigo: "sin_permiso", mensaje: "No tenés permiso para hacer esto." };
  try {
    const admin = crearClienteAdmin();
    const { data: version, error } = await admin.rpc("admin_customer_update", { p_actor: contexto.perfil.id, p_customer: validacion.datos.clienteId,
      p_version: validacion.datos.version, p_first: validacion.datos.nombre, p_last: validacion.datos.apellido, p_phone: validacion.datos.telefono,
      p_document_type: validacion.datos.documentType, p_document_number: validacion.datos.documentNumber,
      p_tax_condition: validacion.datos.taxCondition, p_business_name: validacion.datos.businessName });
    if (error) throw error;
    if (typeof version !== "number") throw new Error("admin_respuesta_invalida");
    revalidatePath("/admin/clientes"); revalidatePath(`/admin/clientes/${validacion.datos.clienteId}`);
    return { ok: true, version, mensaje: "Los datos del cliente quedaron guardados." };
  } catch (error) { return capturar(error); }
}

export async function cargarConfiguracion(): Promise<ResultadoConDatos<ConfiguracionAdmin>> {
  const contexto = await exigirPermiso("SETTINGS", "VIEW");
  if (!contexto) return { ok: false as const, codigo: "sin_permiso" };
  try { return { ok: true as const, data: await leerConfiguracionAdmin() }; }
  catch (error) { return capturar(error); }
}

export async function guardarConfiguracion(entrada: unknown): Promise<ResultadoOperacionConVersion> {
  const validacion = validarSeccionConfiguracion(entrada);
  if (!validacion.ok) return { ok: false, codigo: "campos", mensaje: Object.values(validacion.errores)[0] ?? "Revisá la configuración." };
  const contexto = await exigirPermiso("SETTINGS", "EDIT");
  if (!contexto) return { ok: false, codigo: "sin_permiso", mensaje: "No tenés permiso para hacer esto." };
  try {
    const admin = crearClienteAdmin();
    const { data: version, error } = await admin.rpc("admin_settings_update", { p_actor: contexto.perfil.id, p_version: validacion.datos.version,
      p_section: validacion.datos.seccion, p_data: validacion.datos.datos });
    if (error) throw error;
    if (typeof version !== "number") throw new Error("admin_respuesta_invalida");
    revalidatePath("/"); revalidatePath("/contacto"); revalidatePath("/carrito"); revalidatePath("/checkout"); revalidatePath("/compra-exitosa"); revalidatePath("/admin/configuracion");
    return { ok: true, version, mensaje: "La sección de configuración quedó guardada." };
  } catch (error) { return capturar(error); }
}

export async function cargarMetricas(periodo: PeriodoPedidos = "hoy"): Promise<ResultadoConDatos<MetricaPedidos, { conCosto: boolean }>> {
  const contexto = await exigirPermiso("ORDERS", "VIEW");
  if (!contexto) return { ok: false as const, codigo: "sin_permiso" };
  const rango = rangoPeriodo(periodo);
  try {
    const conCosto = contexto.permisos.has("PRICES:VIEW");
    const ventas = await obtenerMetricasPedidos(rango.desde, rango.hasta, conCosto);
    return { ok: true as const, data: calcularMetricasPedidos(filtrarVentasPeriodo(ventas, periodo)), conCosto };
  } catch (error) { return capturar(error); }
}
