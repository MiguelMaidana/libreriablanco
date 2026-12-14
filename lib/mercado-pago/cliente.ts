import "server-only";
import type {
  PreferenciaMercadoPago,
  RecursoIncidenciaMercadoPago,
  RecursoPagoMercadoPago,
} from "@/types/mercado-pago";
import { registrarError } from "@/utils/errores";

const API_MERCADO_PAGO = "https://api.mercadopago.com";
const VIGENCIA_VERIFICACION_MS = 5 * 60 * 1000;
type CuentaVendedora = { esPrueba: boolean; id: string | null };
let verificacion: {
  token: string;
  fetcher: typeof fetch;
  vence: number;
  resultado: Promise<CuentaVendedora>;
} | undefined;

export class ErrorMercadoPago extends Error {
  constructor(
    message: string,
    readonly transitorio: boolean,
  ) {
    super(message);
    this.name = "ErrorMercadoPago";
  }
}

type ConfiguracionCliente = {
  accessToken?: string;
  fetcher?: typeof fetch;
};

export function credencialMercadoPagoAdmitida(token: string | undefined): token is string {
  return Boolean(token?.startsWith("TEST-") ||
    (token?.startsWith("APP_USR-") && process.env.MP_MODO_PRUEBA === "true"));
}

/**
 * Enlace de pago a usar. Con credenciales TEST- (modelo anterior) es sandbox_init_point. Con credenciales APP_USR- de un
 * vendedor de prueba (modelo actual de Mercado Pago, solo con MP_MODO_PRUEBA y cuenta test_user verificada) hay que usar
 * init_point: el checkout de sandbox rechaza el login del comprador de prueba. Se guarda en el campo sandbox_init_point.
 */
function enlaceDePago(preferencia: Record<string, unknown>, token: string): unknown {
  return token.startsWith("APP_USR-") ? preferencia.init_point : preferencia.sandbox_init_point;
}

function leerAccessToken(token?: string): string {
  const valor = token ?? process.env.MP_TEST_ACCESS_TOKEN;
  if (!valor) throw new Error("Falta configurar MP_TEST_ACCESS_TOKEN");
  if (!credencialMercadoPagoAdmitida(valor)) throw new Error("MP_TEST_ACCESS_TOKEN debe ser una credencial de prueba");
  return valor;
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

function validarUrlPublica(valor: string): URL {
  const url = new URL(valor);
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("Las direcciones públicas de Mercado Pago deben usar HTTPS");
  }
  return url;
}

async function leerRespuesta<T>(respuesta: Response): Promise<T> {
  if (!respuesta.ok) {
    // Se registra el código y el motivo que informa Mercado Pago (sin token ni datos del comprador) para poder diagnosticar.
    let motivo = "";
    try {
      const cuerpo: unknown = await respuesta.json();
      if (esObjeto(cuerpo)) motivo = [cuerpo.error, cuerpo.message, cuerpo.cause && JSON.stringify(cuerpo.cause)].filter(Boolean).join(" · ").slice(0, 300);
    } catch {
      // sin cuerpo legible
    }
    throw new ErrorMercadoPago(
      `Mercado Pago no pudo completar la operación (HTTP ${respuesta.status}${motivo ? `: ${motivo}` : ""})`,
      respuesta.status >= 500 || respuesta.status === 429,
    );
  }
  const contenido: unknown = await respuesta.json();
  if (!esObjeto(contenido)) throw new ErrorMercadoPago("Mercado Pago devolvió una respuesta inválida", true);
  return contenido as T;
}

function validarEnlaceDePago(enlace: string): void {
  const url = validarUrlPublica(enlace);
  const dominio = url.hostname;
  if (!["mercadopago.com", "mercadopago.com.ar"].some(
    (permitido) => dominio === permitido || dominio.endsWith("." + permitido),
  )) throw new ErrorMercadoPago("Mercado Pago devolvió un enlace de prueba inválido", true);
}

async function consultarCuenta(token: string, fetcher: typeof fetch): Promise<CuentaVendedora> {
  try {
    const respuesta = await fetcher(API_MERCADO_PAGO + "/users/me", {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    const cuenta = await leerRespuesta<Record<string, unknown>>(respuesta);
    if (!Array.isArray(cuenta.tags) || !cuenta.tags.every((tag) => typeof tag === "string")) {
      throw new ErrorMercadoPago("Respuesta de cuenta inválida", true);
    }
    const id = cuenta.id;
    const valido = typeof id === "number"
      ? Number.isSafeInteger(id) && id > 0
      : typeof id === "string" && /^[1-9]\d*$/.test(id);
    return { esPrueba: cuenta.tags.includes("test_user"), id: valido ? String(id) : null };
  } catch {
    registrarError("mercado-pago.verificar-cuenta", "No se pudo verificar la cuenta de prueba");
    throw new ErrorMercadoPago("No se pudo verificar la cuenta de prueba", true);
  }
}

async function obtenerCuenta(token: string, fetcher: typeof fetch, requiereId = false): Promise<CuentaVendedora> {
  const ahora = Date.now();
  if (verificacion?.token !== token || verificacion.fetcher !== fetcher || verificacion.vence <= ahora) {
    verificacion = {
      token,
      fetcher,
      vence: ahora + VIGENCIA_VERIFICACION_MS,
      resultado: consultarCuenta(token, fetcher),
    };
  }
  const actual = verificacion;
  let confirmada = false;
  try {
    const cuenta = await actual.resultado;
    confirmada = cuenta.esPrueba && (!requiereId || cuenta.id !== null);
    return cuenta;
  } finally {
    if (!confirmada && verificacion === actual) verificacion = undefined;
  }
}

async function exigirCuentaDePrueba(token: string, fetcher: typeof fetch): Promise<void> {
  if (!(await obtenerCuenta(token, fetcher)).esPrueba) {
    throw new ErrorMercadoPago("Mercado Pago requiere una cuenta vendedora de prueba verificada", false);
  }
}

export function crearClienteMercadoPago(configuracion: ConfiguracionCliente = {}) {
  const token = leerAccessToken(configuracion.accessToken);
  const fetcher = configuracion.fetcher ?? fetch;

  async function obtenerPreferencia(id: string, externalReference: string): Promise<PreferenciaMercadoPago> {
    if (!/^[A-Za-z0-9_-]+$/.test(id)) {
      throw new ErrorMercadoPago("Mercado Pago devolvió una preferencia incompleta", true);
    }
    const detalle = await fetcher(API_MERCADO_PAGO + "/checkout/preferences/" + encodeURIComponent(id), {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
    });
    const preferencia = await leerRespuesta<Record<string, unknown>>(detalle);
    const enlace = enlaceDePago(preferencia, token);
    if (preferencia.id !== id || preferencia.external_reference !== externalReference || typeof enlace !== "string") {
      throw new ErrorMercadoPago("Mercado Pago devolvió una preferencia incompleta", true);
    }
    validarEnlaceDePago(enlace);
    if (token.startsWith("APP_USR-")) await exigirCuentaDePrueba(token, fetcher);
    return {
      id,
      init_point: typeof preferencia.init_point === "string" ? preferencia.init_point : enlace,
      sandbox_init_point: enlace,
      external_reference: externalReference,
    };
  }

  return {
    obtenerPreferencia,
    async buscarPreferencia(externalReference: string): Promise<PreferenciaMercadoPago | null> {
      const url = new URL(API_MERCADO_PAGO + "/checkout/preferences/search");
      url.searchParams.set("external_reference", externalReference);
      url.searchParams.set("limit", "10"); // Mercado Pago rechaza límites altos (400 invalid_limit_search_query); por referencia se espera una sola preferencia.
      const response = await fetcher(url.toString(), {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
      });
      const resultado: unknown = await leerRespuesta<unknown>(response);
      // La API documentada responde { elements, total, next_offset }; se acepta también { results, paging } por compatibilidad.
      const filas = esObjeto(resultado) ? (Array.isArray(resultado.elements) ? resultado.elements : resultado.results) : undefined;
      if (!Array.isArray(filas)) {
        throw new ErrorMercadoPago("Mercado Pago devolvió una búsqueda de preferencias inválida", true);
      }
      const total = esObjeto(resultado)
        ? typeof resultado.total === "number" ? resultado.total : esObjeto(resultado.paging) && typeof resultado.paging.total === "number" ? resultado.paging.total : null
        : null;
      if (total !== null && total > filas.length) {
        throw new ErrorMercadoPago("La búsqueda de preferencias quedó incompleta", true);
      }
      const coincidencias = filas.filter((fila): fila is Record<string, unknown> =>
        esObjeto(fila) && fila.external_reference === externalReference,
      );
      if (coincidencias.length === 0) return null;
      if (coincidencias.length !== 1) {
        throw new ErrorMercadoPago("Mercado Pago devolvió más de una preferencia para el mismo intento", true);
      }
      // Los resultados de búsqueda son un resumen (sin enlaces de pago): se pide la preferencia completa por id.
      const resumen = coincidencias[0];
      if (typeof resumen.id !== "string") {
        throw new ErrorMercadoPago("Mercado Pago devolvió una preferencia incompleta", true);
      }
      return obtenerPreferencia(resumen.id, externalReference);
    },

    async crearPreferencia(datos: {
      attemptId: string;
      orderNumber: string;
      total: number;
      tokenPedido: string;
    }): Promise<PreferenciaMercadoPago> {
      const notificationUrl = process.env.MP_WEBHOOK_URL;
      const returnBaseUrl = process.env.MP_RETURN_URL_BASE;
      if (!notificationUrl || !returnBaseUrl) throw new Error("Falta configurar la URL pública de Mercado Pago");
      validarUrlPublica(notificationUrl);
      const returnUrl = new URL("/compra-exitosa", validarUrlPublica(returnBaseUrl));
      returnUrl.searchParams.set("token", datos.tokenPedido);
      await exigirCuentaDePrueba(token, fetcher);
      const response = await fetcher(API_MERCADO_PAGO + "/checkout/preferences", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          "X-Idempotency-Key": datos.attemptId,
        },
        body: JSON.stringify({
          external_reference: datos.attemptId,
          items: [
            {
              id: datos.orderNumber,
              title: "Pedido " + datos.orderNumber,
              quantity: 1,
              unit_price: datos.total,
              currency_id: "ARS",
            },
          ],
          notification_url: notificationUrl,
          back_urls: {
            success: returnUrl.toString(),
            pending: returnUrl.toString(),
            failure: returnUrl.toString(),
          },
          auto_return: "approved",
        }),
        cache: "no-store",
      });
      const creada = await leerRespuesta<PreferenciaMercadoPago>(response);
      const enlace = enlaceDePago(creada as unknown as Record<string, unknown>, token);
      if (!creada.id || typeof enlace !== "string" || !enlace) {
        throw new ErrorMercadoPago("Mercado Pago no devolvió el enlace de prueba", true);
      }
      validarEnlaceDePago(enlace);
      return { ...creada, sandbox_init_point: enlace };
    },

    /** true si la cuenta dueña de la credencial está verificada como test_user (cacheado; sin dinero real posible). */
    async esCuentaDePrueba(): Promise<boolean> {
      return (await obtenerCuenta(token, fetcher)).esPrueba;
    },

    /** Ids de pagos asociados a un intento (external_reference), del más nuevo al más viejo. */
    async buscarPagosPorReferencia(externalReference: string): Promise<string[]> {
      const url = new URL(API_MERCADO_PAGO + "/v1/payments/search");
      url.searchParams.set("external_reference", externalReference);
      url.searchParams.set("sort", "date_created");
      url.searchParams.set("criteria", "desc");
      url.searchParams.set("limit", "10");
      const ids = new Set<string>();
      let offset = 0;
      while (true) {
        url.searchParams.set("offset", String(offset));
        const respuesta = await fetcher(url.toString(), {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
        });
        const { results, paging } = await leerRespuesta<Record<string, unknown>>(respuesta);
        if (!Array.isArray(results) || !esObjeto(paging) || typeof paging.total !== "number" ||
          !Number.isSafeInteger(paging.total) || paging.total < 0 || (paging.offset ?? 0) !== offset) {
          throw new ErrorMercadoPago("Mercado Pago devolvió una búsqueda de pagos inválida", true);
        }
        for (const fila of results) {
          if (esObjeto(fila) && fila.external_reference === externalReference && /^\d+$/.test(String(fila.id))) {
            ids.add(String(fila.id));
          }
        }
        offset += results.length;
        if (ids.size > 0 && offset >= paging.total) return [...ids];
        if (offset === 0 && paging.total === 0) return [];
        if (offset >= paging.total) throw new ErrorMercadoPago("No se pudo verificar la referencia de los pagos", true);
        if (results.length === 0) throw new ErrorMercadoPago("La búsqueda de pagos quedó incompleta", true);
      }
    },

    async obtenerPago(id: string): Promise<RecursoPagoMercadoPago> {
      const response = await fetcher(API_MERCADO_PAGO + "/v1/payments/" + encodeURIComponent(id), {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
      });
      const pago = await leerRespuesta<RecursoPagoMercadoPago>(response);
      if (!pago.id || typeof pago.status !== "string") throw new ErrorMercadoPago("Pago de Mercado Pago inválido", true);
      const montoReintegrado = pago.transaction_amount_refunded;
      return {
        ...pago,
        status_detail: typeof pago.status_detail === "string" ? pago.status_detail : undefined,
        transaction_amount_refunded: typeof montoReintegrado === "number" && Number.isFinite(montoReintegrado) && montoReintegrado >= 0
          ? montoReintegrado
          : undefined,
      };
    },

    async obtenerIncidencia(tipo: "claim" | "chargeback", id: string): Promise<RecursoIncidenciaMercadoPago> {
      const headers: Record<string, string> = { Authorization: "Bearer " + token };
      if (tipo === "chargeback") {
        const cuenta = await obtenerCuenta(token, fetcher, true);
        if (!cuenta.esPrueba || !cuenta.id) {
          throw new ErrorMercadoPago("No se pudo identificar al vendedor de prueba", true);
        }
        headers["X-Caller-Id"] = cuenta.id;
      }
      const endpoint = tipo === "claim"
        ? "/post-purchase/v1/claims/"
        : "/v1/chargebacks/";
      const response = await fetcher(API_MERCADO_PAGO + endpoint + encodeURIComponent(id), {
        headers,
        cache: "no-store",
      });
      const recurso = await leerRespuesta<RecursoIncidenciaMercadoPago>(response);
      if (tipo === "claim") return recurso;
      // El ID firmado puede superar la precisión de un número JSON.
      if (!/^\d+$/.test(id) || (typeof recurso.id === "string" ? recurso.id !== id :
        typeof recurso.id !== "number" || recurso.id !== Number(id))) {
        throw new ErrorMercadoPago("Contracargo inválido", true);
      }
      return { ...recurso, id };
    },
  };
}
