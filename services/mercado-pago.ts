import "server-only";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { crearClienteMercadoPago, credencialMercadoPagoAdmitida, ErrorMercadoPago } from "@/lib/mercado-pago/cliente";
import { verificarFirmaWebhookMercadoPago } from "@/lib/mercado-pago/firma";
import type {
  EstadoIntentoMercadoPago,
  EstadoPagoPublico,
  PagoPendienteMercadoPago,
  PreferenciaMercadoPago,
  RecursoIncidenciaMercadoPago,
  RecursoPagoMercadoPago,
  ReservaIntentoMercadoPago,
  TemaNotificacionMercadoPago,
} from "@/types/mercado-pago";
import { registrarError } from "@/utils/errores";

type ReservaDb = {
  attempt_id: string;
  order_number: string;
  total: number | string;
  status: EstadoIntentoMercadoPago;
  preference_id: string | null;
  sandbox_init_point: string | null;
};

type PagoDb = {
  order_number: string;
  total: number | string;
  payment_method: "BANK_TRANSFER" | "MERCADO_PAGO";
  order_status: EstadoPagoPublico["orderStatus"];
  payment_status: EstadoIntentoMercadoPago | null;
  can_retry: boolean;
};

type DependenciasServicio = {
  reservar(token: string): Promise<(ReservaIntentoMercadoPago & { sandboxInitPoint: string | null }) | null>;
  guardarPreferencia(attemptId: string, preferencia: PreferenciaMercadoPago): Promise<void>;
  marcarIncierto(attemptId: string): Promise<void>;
  marcarFallido(attemptId: string): Promise<void>;
  obtenerEstado(token: string): Promise<EstadoPagoPublico | null>;
  registrarPago(tema: TemaNotificacionMercadoPago, pago: RecursoPagoMercadoPago): Promise<void>;
  registrarPagoReal?(pago: RecursoPagoMercadoPago): Promise<void>;
  /** Con credenciales APP_USR- de vendedor de prueba, Mercado Pago informa live_mode=true aunque no haya dinero real. */
  cuentaVendedoraDePrueba?(): Promise<boolean>;
  registrarIncidencia(
    tema: Exclude<TemaNotificacionMercadoPago, "payment">,
    incidencia: RecursoIncidenciaMercadoPago,
  ): Promise<void>;
  crearPreferencia(datos: {
    attemptId: string;
    orderNumber: string;
    total: number;
    tokenPedido: string;
  }): Promise<PreferenciaMercadoPago>;
  buscarPreferencia(externalReference: string): Promise<PreferenciaMercadoPago | null>;
  actualizarEnlace?(preferenceId: string, externalReference: string): Promise<PreferenciaMercadoPago>;
  obtenerPago(id: string): Promise<RecursoPagoMercadoPago>;
  obtenerIncidencia(tipo: "claim" | "chargeback", id: string): Promise<RecursoIncidenciaMercadoPago>;
};

export function crearServicioMercadoPago(deps: DependenciasServicio) {
  return {
    async iniciar(tokenPedido: string): Promise<string> {
      const reserva = await deps.reservar(tokenPedido);
      if (!reserva) throw new Error("Pedido no disponible para iniciar un pago");
      if (reserva.sandboxInitPoint) {
        if (!deps.actualizarEnlace) return reserva.sandboxInitPoint;
        if (!reserva.preferenceId) throw new ErrorMercadoPago("Falta identificar la preferencia guardada", true);
        const actualizada = await deps.actualizarEnlace(reserva.preferenceId, reserva.attemptId);
        if (actualizada.sandbox_init_point !== reserva.sandboxInitPoint) {
          await deps.guardarPreferencia(reserva.attemptId, actualizada);
        }
        return actualizada.sandbox_init_point;
      }

      try {
        const preferenciaRecuperada = await deps.buscarPreferencia(reserva.attemptId);
        if (preferenciaRecuperada) {
          await deps.guardarPreferencia(reserva.attemptId, preferenciaRecuperada);
          return preferenciaRecuperada.sandbox_init_point;
        }
        if (reserva.status === "pending" || reserva.status === "uncertain") {
          throw new ErrorMercadoPago("El resultado del intento sigue pendiente de conciliación", true);
        }
        const preferencia = await deps.crearPreferencia({
          attemptId: reserva.attemptId,
          orderNumber: reserva.orderNumber,
          total: reserva.total,
          tokenPedido,
        });
        await deps.guardarPreferencia(reserva.attemptId, preferencia);
        return preferencia.sandbox_init_point;
      } catch (error) {
        if (error instanceof ErrorMercadoPago && !error.transitorio) {
          await deps.marcarFallido(reserva.attemptId);
        } else {
          await deps.marcarIncierto(reserva.attemptId);
        }
        throw error;
      }
    },

    async estado(tokenPedido: string): Promise<EstadoPagoPublico | null> {
      return deps.obtenerEstado(tokenPedido);
    },

    async procesarWebhook(tema: TemaNotificacionMercadoPago, recursoId: string): Promise<void> {
      if (tema === "payment") {
        const pago = await deps.obtenerPago(recursoId);
        if (pago.live_mode === true && !(deps.cuentaVendedoraDePrueba && await deps.cuentaVendedoraDePrueba())) {
          if (!deps.registrarPagoReal) throw new Error("Falta el registro de pagos reales de Mercado Pago");
          await deps.registrarPagoReal(pago);
          return;
        }
        await deps.registrarPago(tema, pago);
        return;
      }
      const incidencia = await deps.obtenerIncidencia(tema === "topic_claims_integration_wh" ? "claim" : "chargeback", recursoId);
      if (tema === "topic_chargebacks_wh") {
        const pagos = pagosDelContracargo(incidencia);
        for (const payment_id of pagos) {
          await deps.registrarIncidencia(tema, { ...incidencia, payment_id });
        }
        return;
      }
      await deps.registrarIncidencia(tema, incidencia);
    },
  };
}

function pagosDelContracargo(incidencia: RecursoIncidenciaMercadoPago): (string | number)[] {
  const ids = incidencia.payments === undefined
    ? [incidencia.payment_id ?? (incidencia.resource === "payment" ? incidencia.resource_id : undefined)]
    : incidencia.payments;
  if (!Array.isArray(ids) || !ids.length) throw new Error("Contracargo sin pagos");
  const pagos = new Map<string, string | number>();
  for (const id of ids) {
    const numeroValido = typeof id === "number" && Number.isSafeInteger(id) && id > 0;
    const textoValido = typeof id === "string" && /^[1-9]\d*$/.test(id);
    if (!numeroValido && !textoValido) {
      throw new Error("Identificador de pago inválido");
    }
    pagos.set(String(id), id);
  }
  return [...pagos.values()];
}

function leerReserva(valor: unknown): ReservaDb | null {
  const fila = Array.isArray(valor) ? valor[0] : null;
  if (typeof fila !== "object" || fila === null) return null;
  const dato = fila as Partial<ReservaDb>;
  if (
    typeof dato.attempt_id !== "string" ||
    typeof dato.order_number !== "string" ||
    typeof dato.total !== "number" && typeof dato.total !== "string" ||
    typeof dato.status !== "string"
  ) return null;
  return dato as ReservaDb;
}

function leerPagoDb(valor: unknown): PagoDb | null {
  const fila = Array.isArray(valor) ? valor[0] : null;
  if (typeof fila !== "object" || fila === null) return null;
  const dato = fila as Partial<PagoDb>;
  if (
    typeof dato.order_number !== "string" ||
    typeof dato.total !== "number" && typeof dato.total !== "string" ||
    dato.payment_method !== "BANK_TRANSFER" && dato.payment_method !== "MERCADO_PAGO" ||
    !["NEW", "CONFIRMED", "COMPLETED", "CANCELLED"].includes(String(dato.order_status)) ||
    dato.payment_status !== null &&
      (typeof dato.payment_status !== "string" ||
        !["creating", "pending", "uncertain", "rejected", "approved", "refunded", "charged_back", "failed"].includes(
          dato.payment_status,
        )) ||
    typeof dato.can_retry !== "boolean"
  ) return null;
  return dato as PagoDb;
}

function crearDependenciasReales(): DependenciasServicio {
  const admin = crearClienteAdmin();
  let cliente: ReturnType<typeof crearClienteMercadoPago> | null = null;
  function obtenerCliente() {
    if (!cliente) cliente = crearClienteMercadoPago();
    return cliente;
  }
  return {
    async reservar(token) {
      const { data, error } = await admin.rpc("mp_reservar_intento", { p_public_token: token });
      if (error) throw error;
      const fila = leerReserva(data);
      if (!fila) return null;
      return {
        attemptId: fila.attempt_id,
        orderNumber: fila.order_number,
        total: Number(fila.total),
        status: fila.status,
        preferenceId: fila.preference_id,
        sandboxInitPoint: fila.sandbox_init_point,
      };
    },
    async guardarPreferencia(attemptId, preferencia) {
      const { error } = await admin.rpc("mp_guardar_preferencia", {
        p_attempt_id: attemptId,
        p_preference_id: preferencia.id,
        p_sandbox_init_point: preferencia.sandbox_init_point,
      });
      if (error) throw error;
    },
    async marcarIncierto(attemptId) {
      const { error } = await admin.rpc("mp_marcar_intento_incierto", { p_attempt_id: attemptId });
      if (error) throw error;
    },
    async marcarFallido(attemptId) {
      const { error } = await admin.rpc("mp_marcar_intento_fallido", { p_attempt_id: attemptId });
      if (error) throw error;
    },
    async obtenerEstado(token) {
      const { data, error } = await admin.rpc("mp_estado_publico", { p_public_token: token });
      if (error) throw error;
      const fila = leerPagoDb(data);
      if (!fila) return null;
      return {
        token,
        orderNumber: fila.order_number,
        total: Number(fila.total),
        paymentMethod: fila.payment_method,
        orderStatus: fila.order_status,
        paymentStatus: fila.payment_status,
        canRetry: fila.can_retry,
      };
    },
    async registrarPago(tema, pago) {
      const refunded = pago.transaction_amount_refunded;
      const { error } = await admin.rpc("mp_registrar_pago", {
        p_event_key: tema + ":" + String(pago.id) + ":" + pago.status + ":" + (typeof refunded === "number" ? refunded : "sin-evidencia") + ":" + pago.currency_id + ":" + (pago.status_detail ?? ""),
        p_payment_id: String(pago.id),
        p_external_reference: pago.external_reference,
        p_status: pago.status,
        p_amount: pago.transaction_amount,
        p_currency: pago.currency_id,
        p_status_detail: pago.status_detail ?? null,
        p_refunded_amount: typeof refunded === "number" && Number.isFinite(refunded) && refunded >= 0 ? refunded : null,
      });
      if (error) throw error;
    },
    async registrarPagoReal(pago) {
      const { error } = await admin.rpc("mp_registrar_pago_real", {
        p_payment_id: String(pago.id),
        p_external_reference: pago.external_reference,
        p_status: pago.status,
      });
      if (error) throw error;
    },
    async registrarIncidencia(tema, incidencia) {
      const pagoRelacionado = incidencia.payment_id ??
        (incidencia.resource === "payment" ? incidencia.resource_id : undefined);
      if (pagoRelacionado === undefined) throw new Error("La incidencia de Mercado Pago no identifica el pago asociado");
      const estado = typeof incidencia.status === "string" && incidencia.status.trim()
        ? incidencia.status.trim().toLowerCase() : "unknown";
      const evento = tema + ":" + String(incidencia.id);
      const { error } = await admin.rpc("mp_registrar_incidencia", {
        p_event_key: tema === "topic_chargebacks_wh" ? evento + ":" + pagoRelacionado + ":" + estado : evento,
        p_topic: tema,
        p_incident_id: String(incidencia.id),
        p_payment_id: String(pagoRelacionado),
        p_status: tema === "topic_chargebacks_wh" ? estado : incidencia.status ?? "unknown",
        // El total del caso no acredita un reintegro individual.
        p_incident_amount: null,
        p_currency: null,
      });
      if (error) throw error;
    },
    crearPreferencia: (datos) => obtenerCliente().crearPreferencia(datos),
    buscarPreferencia: (externalReference) => obtenerCliente().buscarPreferencia(externalReference),
    actualizarEnlace: process.env.MP_TEST_ACCESS_TOKEN?.startsWith("APP_USR-")
      ? (id, referencia) => obtenerCliente().obtenerPreferencia(id, referencia)
      : undefined,
    obtenerPago: (id) => obtenerCliente().obtenerPago(id),
    cuentaVendedoraDePrueba: () => obtenerCliente().esCuentaDePrueba(),
    obtenerIncidencia: (tipo, id) => obtenerCliente().obtenerIncidencia(tipo, id),
  };
}

/** Concilia el estado remoto antes de cancelar y devuelve la huella leída por la RPC bajo bloqueo. */
export async function conciliarPedidoParaCancelacion(orderId: string): Promise<{ id: string; status: string; payment_id: string | null }[]> {
  const admin = crearClienteAdmin();
  const { data: order, error: orderError } = await admin.from("orders").select("id,payment_method").eq("id", orderId).maybeSingle();
  if (orderError) throw orderError;
  if (!order || order.payment_method !== "MERCADO_PAGO") return [];
  const { data: rows, error } = await admin.from("mp_payment_attempts")
    .select("id,status,payment_id,created_at,updated_at").eq("order_id", orderId).order("id");
  if (error) throw error;
  const conciliar = crearConciliador(admin, true);
  for (const row of rows ?? []) await conciliar(row);
  const { data: current, error: currentError } = await admin.from("mp_payment_attempts").select("id,status,payment_id").eq("order_id", orderId).order("id");
  if (currentError) throw currentError;
  if ((current ?? []).some((row) => ["creating", "pending", "uncertain"].includes(row.status))) throw new Error("mp_conciliacion_pendiente");
  return (current ?? []).map((row) => ({ id: row.id, status: row.status, payment_id: row.payment_id }));
}

export function mercadoPagoDisponible(): boolean {
  const accessToken = process.env.MP_TEST_ACCESS_TOKEN;
  return Boolean(
    credencialMercadoPagoAdmitida(accessToken) &&
      process.env.MP_WEBHOOK_SECRET &&
      process.env.MP_WEBHOOK_URL &&
      process.env.MP_RETURN_URL_BASE,
  );
}

export async function iniciarPagoMercadoPago(tokenPedido: string): Promise<string> {
  if (!mercadoPagoDisponible()) throw new Error("Mercado Pago no está configurado");
  try {
    return await crearServicioMercadoPago(crearDependenciasReales()).iniciar(tokenPedido);
  } catch (error) {
    if (error instanceof ErrorMercadoPago && error.transitorio) {
      registrarError("mercado-pago.iniciar", error);
      throw error;
    }
    registrarError("mercado-pago.iniciar", error);
    throw new Error("No se pudo iniciar el pago");
  }
}

const ultimaConciliacion = new Map<string, number>();
const ESPERA_CONCILIACION_MS = 15_000;
const PLAZO_INTENTO_MS = 30 * 60 * 1000;

type IntentoConciliable = {
  cancelled?: boolean;
  id: string;
  status: EstadoIntentoMercadoPago;
  created_at: string;
  updated_at: string;
  payment_id: string | null;
};

type IntentoAbierto = IntentoConciliable & { cancelled: boolean };

function puedeVencer(intento: IntentoConciliable): boolean {
  return (intento.status === "creating" || intento.status === "pending" || intento.status === "uncertain") &&
    intento.payment_id === null &&
    (intento.cancelled === true || Date.parse(intento.created_at) <= Date.now() - PLAZO_INTENTO_MS);
}

export async function conciliarIntentoMercadoPago(
  intento: IntentoConciliable,
  deps: {
    buscarPagos(referencia: string): Promise<string[]>;
    procesarPago(id: string): Promise<void>;
    vencer(id: string, actualizado: string): Promise<void>;
  },
): Promise<void> {
  const pagos = await deps.buscarPagos(intento.id);
  for (const pagoId of pagos) await deps.procesarPago(pagoId);
  if (pagos.length === 0 && puedeVencer(intento)) {
    await deps.vencer(intento.id, intento.updated_at);
  }
}

function crearConciliador(admin: ReturnType<typeof crearClienteAdmin>, incluirPagoGuardado = false) {
  const cliente = crearClienteMercadoPago();
  const servicio = crearServicioMercadoPago(crearDependenciasReales());
  return (intento: IntentoConciliable) => conciliarIntentoMercadoPago(intento, {
    async buscarPagos(referencia) {
      const ids = new Set(await cliente.buscarPagosPorReferencia(referencia));
      if (incluirPagoGuardado && intento.payment_id) ids.add(intento.payment_id);
      return [...ids];
    },
    procesarPago: (id) => servicio.procesarWebhook("payment", id),
    async vencer(id, actualizado) {
      const { error } = await admin.rpc("mp_vencer_intento_sin_pago", {
        p_attempt_id: id, p_updated_at: actualizado,
      });
      if (error) throw error;
    },
  });
}

/**
 * Conciliación activa: mientras el pedido Mercado Pago siga Nuevo, consulta a Mercado Pago (con la credencial del servidor,
 * sin confiar en datos del navegador) los pagos de sus intentos y los procesa igual que el webhook. Cubre avisos que no
 * llegan o se demoran (p. ej. sandbox, protección de Vercel). Como máximo una consulta cada 15 s por pedido y proceso.
 */
export async function conciliarPagoMercadoPago(tokenPedido: string): Promise<void> {
  if (!mercadoPagoDisponible()) return;
  const ahora = Date.now();
  if ((ultimaConciliacion.get(tokenPedido) ?? 0) > ahora - ESPERA_CONCILIACION_MS) return;
  ultimaConciliacion.set(tokenPedido, ahora);
  try {
    const admin = crearClienteAdmin();
    const { data: pedido, error } = await admin.from("orders").select("id,payment_method,status").eq("public_token", tokenPedido).maybeSingle();
    if (error) throw error;
    if (!pedido || pedido.payment_method !== "MERCADO_PAGO" || pedido.status !== "NEW") return;
    const { data: intentos, error: errorIntentos } = await admin.from("mp_payment_attempts")
      .select("id,status,created_at,updated_at,payment_id").eq("order_id", pedido.id).returns<IntentoConciliable[]>();
    if (errorIntentos) throw errorIntentos;
    const conciliar = crearConciliador(admin);
    for (const intento of intentos ?? []) {
      await conciliar(intento);
    }
  } catch (error) {
    registrarError("mercado-pago.conciliar", error);
  }
}

export async function obtenerEstadoPagoMercadoPago(tokenPedido: string): Promise<EstadoPagoPublico | null> {
  try {
    await conciliarPagoMercadoPago(tokenPedido);
    return await crearServicioMercadoPago(crearDependenciasReales()).estado(tokenPedido);
  } catch (error) {
    registrarError("mercado-pago.estado", error);
    return null;
  }
}

/** Busca exclusivamente intentos abiertos del email validado por el checkout. */
export async function buscarPagoPendienteMercadoPago(email: string): Promise<PagoPendienteMercadoPago | null> {
  const admin = crearClienteAdmin();
  async function leerAbiertos(): Promise<IntentoAbierto[]> {
    const { data, error } = await admin.rpc("mp_pagos_abiertos_por_email", { p_email: email });
    if (error) throw error;
    if (!Array.isArray(data)) throw new Error("La consulta de pagos abiertos devolvió una respuesta inválida");
    return data as IntentoAbierto[];
  }
  let abiertos = await leerAbiertos();
  const candidatos = abiertos.filter((intento) =>
    puedeVencer(intento) || (intento.cancelled && (intento.status === "pending" || intento.status === "approved")));
  if (candidatos.length > 0 && mercadoPagoDisponible()) {
    const conciliar = crearConciliador(admin);
    for (const intento of candidatos) {
      try {
        await conciliar(intento);
      } catch (error) {
        registrarError("mercado-pago.vencer-intento", error);
      }
    }
    abiertos = await leerAbiertos();
  }
  return abiertos.some((intento) => !intento.cancelled) ? { tipo: "pago-pendiente" } : null;
}

export async function procesarWebhookMercadoPago(
  tema: TemaNotificacionMercadoPago,
  recursoId: string,
): Promise<void> {
  await crearServicioMercadoPago(crearDependenciasReales()).procesarWebhook(tema, recursoId);
}

export function verificarWebhookMercadoPago(entrada: {
  dataId: string;
  requestId: string;
  signature: string | null;
}): boolean {
  const secret = process.env.MP_WEBHOOK_SECRET;
  if (!secret) return false;
  return verificarFirmaWebhookMercadoPago({ ...entrada, claveHmac: secret });
}
