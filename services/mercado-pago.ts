import "server-only";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { crearClienteMercadoPago, credencialMercadoPagoAdmitida, ErrorMercadoPago } from "@/lib/mercado-pago/cliente";
import { verificarFirmaWebhookMercadoPago } from "@/lib/mercado-pago/firma";
import type {
  EstadoIntentoMercadoPago,
  EstadoPagoPublico,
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
  obtenerPago(id: string): Promise<RecursoPagoMercadoPago>;
  obtenerIncidencia(tipo: "claim" | "chargeback", id: string): Promise<RecursoIncidenciaMercadoPago>;
};

export function crearServicioMercadoPago(deps: DependenciasServicio) {
  return {
    async iniciar(tokenPedido: string): Promise<string> {
      const reserva = await deps.reservar(tokenPedido);
      if (!reserva) throw new Error("Pedido no disponible para iniciar un pago");
      if (reserva.sandboxInitPoint) return reserva.sandboxInitPoint;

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
      await deps.registrarIncidencia(tema, incidencia);
    },
  };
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
      const { error } = await admin.rpc("mp_registrar_pago", {
        p_event_key: tema + ":" + String(pago.id) + ":" + pago.status,
        p_payment_id: String(pago.id),
        p_external_reference: pago.external_reference,
        p_status: pago.status,
        p_amount: pago.transaction_amount,
        p_currency: pago.currency_id,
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
      const { error } = await admin.rpc("mp_registrar_incidencia", {
        p_event_key: tema + ":" + String(incidencia.id),
        p_topic: tema,
        p_incident_id: String(incidencia.id),
        p_payment_id: String(pagoRelacionado),
        p_status: incidencia.status ?? "unknown",
      });
      if (error) throw error;
    },
    crearPreferencia: (datos) => obtenerCliente().crearPreferencia(datos),
    buscarPreferencia: (externalReference) => obtenerCliente().buscarPreferencia(externalReference),
    obtenerPago: (id) => obtenerCliente().obtenerPago(id),
    cuentaVendedoraDePrueba: () => obtenerCliente().esCuentaDePrueba(),
    obtenerIncidencia: (tipo, id) => obtenerCliente().obtenerIncidencia(tipo, id),
  };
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
    const { data: intentos, error: errorIntentos } = await admin.from("mp_payment_attempts").select("id").eq("order_id", pedido.id);
    if (errorIntentos) throw errorIntentos;
    const cliente = crearClienteMercadoPago();
    const servicio = crearServicioMercadoPago(crearDependenciasReales());
    for (const intento of intentos ?? []) {
      for (const pagoId of await cliente.buscarPagosPorReferencia(String(intento.id))) {
        await servicio.procesarWebhook("payment", pagoId);
      }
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

/** Evita abrir una segunda compra por transferencia mientras siga abierto un cobro MP del mismo email. */
export async function hayPagoPendienteMercadoPago(email: string): Promise<boolean | null> {
  try {
    const admin = crearClienteAdmin();
    const { data, error } = await admin.rpc("mp_cliente_tiene_pago_abierto", { p_email: email });
    if (error) throw error;
    if (typeof data !== "boolean") throw new Error("La consulta de pagos abiertos devolvió un valor inválido");
    return data;
  } catch (error) {
    registrarError("mercado-pago.pago-abierto", error);
    return null;
  }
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
