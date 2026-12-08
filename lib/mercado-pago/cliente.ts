import "server-only";
import type {
  PreferenciaMercadoPago,
  RecursoIncidenciaMercadoPago,
  RecursoPagoMercadoPago,
} from "@/types/mercado-pago";

const API_MERCADO_PAGO = "https://api.mercadopago.com";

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

function leerAccessToken(token?: string): string {
  const valor = token ?? process.env.MP_TEST_ACCESS_TOKEN;
  if (!valor) throw new Error("Falta configurar MP_TEST_ACCESS_TOKEN");
  if (!valor.startsWith("TEST-")) throw new Error("MP_TEST_ACCESS_TOKEN debe ser una credencial de prueba");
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
    throw new ErrorMercadoPago(
      "Mercado Pago no pudo completar la operación",
      respuesta.status >= 500 || respuesta.status === 429,
    );
  }
  const contenido: unknown = await respuesta.json();
  if (!esObjeto(contenido)) throw new ErrorMercadoPago("Mercado Pago devolvió una respuesta inválida", true);
  return contenido as T;
}

export function crearClienteMercadoPago(configuracion: ConfiguracionCliente = {}) {
  const token = leerAccessToken(configuracion.accessToken);
  const fetcher = configuracion.fetcher ?? fetch;

  return {
    async buscarPreferencia(externalReference: string): Promise<PreferenciaMercadoPago | null> {
      const url = new URL(API_MERCADO_PAGO + "/checkout/preferences/search");
      url.searchParams.set("external_reference", externalReference);
      url.searchParams.set("limit", "100");
      const response = await fetcher(url.toString(), {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
      });
      const resultado: unknown = await leerRespuesta<unknown>(response);
      if (!esObjeto(resultado) || !Array.isArray(resultado.results)) {
        throw new ErrorMercadoPago("Mercado Pago devolvió una búsqueda de preferencias inválida", true);
      }
      if (
        esObjeto(resultado.paging) &&
        typeof resultado.paging.total === "number" &&
        resultado.paging.total > resultado.results.length
      ) {
        throw new ErrorMercadoPago("La búsqueda de preferencias quedó incompleta", true);
      }
      const coincidencias = resultado.results.filter((fila): fila is Record<string, unknown> =>
        esObjeto(fila) && fila.external_reference === externalReference,
      );
      if (coincidencias.length === 0) return null;
      if (coincidencias.length !== 1) {
        throw new ErrorMercadoPago("Mercado Pago devolvió más de una preferencia para el mismo intento", true);
      }
      const preferencia = coincidencias[0];
      if (
        typeof preferencia.id !== "string" ||
        typeof preferencia.sandbox_init_point !== "string" ||
        preferencia.external_reference !== externalReference
      ) {
        throw new ErrorMercadoPago("Mercado Pago devolvió una preferencia incompleta", true);
      }
      const enlacePrueba = new URL(preferencia.sandbox_init_point);
      const dominioMercadoPago =
        enlacePrueba.hostname === "mercadopago.com" ||
        enlacePrueba.hostname.endsWith(".mercadopago.com") ||
        enlacePrueba.hostname === "mercadopago.com.ar" ||
        enlacePrueba.hostname.endsWith(".mercadopago.com.ar");
      if (enlacePrueba.protocol !== "https:" || !dominioMercadoPago) {
        throw new ErrorMercadoPago("Mercado Pago devolvió un enlace de prueba inválido", true);
      }
      return {
        id: preferencia.id,
        init_point: typeof preferencia.init_point === "string" ? preferencia.init_point : preferencia.sandbox_init_point,
        sandbox_init_point: preferencia.sandbox_init_point,
        external_reference: externalReference,
      };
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
      const preferencia = await leerRespuesta<PreferenciaMercadoPago>(response);
      if (!preferencia.id || !preferencia.sandbox_init_point) {
        throw new ErrorMercadoPago("Mercado Pago no devolvió el enlace de prueba", true);
      }
      const enlacePrueba = new URL(preferencia.sandbox_init_point);
      const dominioMercadoPago =
        enlacePrueba.hostname === "mercadopago.com" ||
        enlacePrueba.hostname.endsWith(".mercadopago.com") ||
        enlacePrueba.hostname === "mercadopago.com.ar" ||
        enlacePrueba.hostname.endsWith(".mercadopago.com.ar");
      if (enlacePrueba.protocol !== "https:" || !dominioMercadoPago) {
        throw new ErrorMercadoPago("Mercado Pago devolvió un enlace de prueba inválido", true);
      }
      return preferencia;
    },

    async obtenerPago(id: string): Promise<RecursoPagoMercadoPago> {
      const response = await fetcher(API_MERCADO_PAGO + "/v1/payments/" + encodeURIComponent(id), {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
      });
      const pago = await leerRespuesta<RecursoPagoMercadoPago>(response);
      if (!pago.id || typeof pago.status !== "string") throw new ErrorMercadoPago("Pago de Mercado Pago inválido", true);
      return pago;
    },

    async obtenerIncidencia(tipo: "claim" | "chargeback", id: string): Promise<RecursoIncidenciaMercadoPago> {
      const endpoint = tipo === "claim"
        ? "/post-purchase/v1/claims/"
        : "/v1/chargebacks/";
      const response = await fetcher(API_MERCADO_PAGO + endpoint + encodeURIComponent(id), {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
      });
      return leerRespuesta<RecursoIncidenciaMercadoPago>(response);
    },
  };
}
