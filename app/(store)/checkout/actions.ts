"use server";

import { depsReales } from "@/services/compra-datos";
import { confirmarPedido } from "@/services/pedidos";
import type { ResultadoCheckout } from "@/types/pedidos";
import { after } from "next/server";
import { notificarPedidoNuevo } from "@/services/notificaciones-mail";
import { registrarError } from "@/utils/errores";

/**
 * Confirma la compra. Una Server Action es un POST accesible directamente: la entrada es `unknown` y se valida otra vez
 * en el servidor. Solo devuelve un `ResultadoCheckout` serializable (nunca filas de la base).
 */
export async function confirmarPedidoAction(entrada: unknown): Promise<ResultadoCheckout> {
  return confirmarPedido(entrada, {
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
  });
}
