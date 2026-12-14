"use server";

import { depsReales } from "@/services/compra-datos";
import { confirmarPedido } from "@/services/pedidos";
import {
  iniciarPagoMercadoPago,
  buscarPagoPendienteMercadoPago,
  mercadoPagoDisponible,
  obtenerEstadoPagoMercadoPago,
} from "@/services/mercado-pago";
import type {
  EstadoPagoPublico,
  ResultadoConfirmacionTransferencia,
  ResultadoInicioPagoMercadoPago,
} from "@/types/mercado-pago";
import { validarEmail } from "@/lib/validations/campos";
import { esUuid } from "@/utils/texto";
import { after } from "next/server";
import { notificarPedidoNuevo } from "@/services/notificaciones-mail";
import { registrarError } from "@/utils/errores";

/** Dependencias reales + aviso por mail del pedido nuevo después de responder (nunca afecta el resultado del checkout). */
const depsConAvisoPorMail: typeof depsReales = {
  ...depsReales,
  crearPedido: async (pedido) => {
    const creado = await depsReales.crearPedido(pedido);
    if (!creado.yaExistia) {
      try {
        after(async () => {
          try { await notificarPedidoNuevo(creado.token); }
          catch { registrarError("notificaciones-mail", "mail_tarea_fallida"); }
        });
      } catch {
        // El pedido ya fue persistido; un error al programar after no cambia el éxito del checkout.
        registrarError("notificaciones-mail", "mail_after_no_programado");
      }
    }
    return creado;
  },
};

/**
 * Confirma la compra. Una Server Action es un POST accesible directamente: la entrada es `unknown` y se valida otra vez
 * en el servidor. Solo devuelve un `ResultadoCheckout` serializable (nunca filas de la base).
 */
async function confirmarConControlPago(
  entrada: unknown,
  medio: "BANK_TRANSFER" | "MERCADO_PAGO",
): Promise<ResultadoConfirmacionTransferencia> {
  const email = validarEmail(
    typeof entrada === "object" && entrada !== null && "email" in entrada ? entrada.email : undefined,
  );
  try {
    if (email.ok) {
      const pendiente = await buscarPagoPendienteMercadoPago(email.valor);
      if (pendiente) return { tipo: "pago-pendiente" };
    }
    const pedido = await confirmarPedido(entrada, depsConAvisoPorMail, medio);
    // El bloqueo transaccional puede encontrar un intento abierto después de la consulta inicial.
    if (pedido.tipo === "error" && email.ok) {
      if (await buscarPagoPendienteMercadoPago(email.valor)) return { tipo: "pago-pendiente" };
    }
    return pedido;
  } catch (error) {
    registrarError("mercado-pago.pago-abierto", error);
    return { tipo: "error" };
  }
}

export async function confirmarPedidoAction(entrada: unknown): Promise<ResultadoConfirmacionTransferencia> {
  return confirmarConControlPago(entrada, "BANK_TRANSFER");
}

/** Crea el pedido con la validación existente y luego reserva el primer intento de pago en Mercado Pago. */
export async function iniciarPagoMercadoPagoAction(entrada: unknown): Promise<ResultadoInicioPagoMercadoPago> {
  if (!mercadoPagoDisponible()) return { tipo: "no-disponible" };
  const pedido = await confirmarConControlPago(entrada, "MERCADO_PAGO");
  if (pedido.tipo !== "ok") return pedido;
  try {
    const url = await iniciarPagoMercadoPago(pedido.token);
    return { tipo: "ok", token: pedido.token, url };
  } catch {
    return { tipo: "error", token: pedido.token };
  }
}

/** Consulta por enlace público solo el estado de pago, sin datos del comprador. */
export async function consultarEstadoPagoAction(entrada: unknown): Promise<EstadoPagoPublico | null> {
  if (!esUuid(entrada)) return null;
  return obtenerEstadoPagoMercadoPago(entrada);
}

/** Retoma un pedido con un intento anterior elegible, sin crear otro pedido ni aceptar datos del navegador. */
export async function reintentarPagoMercadoPagoAction(entrada: unknown): Promise<string | null> {
  if (!esUuid(entrada) || !mercadoPagoDisponible()) return null;
  try {
    return await iniciarPagoMercadoPago(entrada);
  } catch {
    return null;
  }
}
