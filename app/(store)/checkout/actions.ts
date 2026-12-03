"use server";

import { depsReales } from "@/services/compra-datos";
import { confirmarPedido } from "@/services/pedidos";
import type { ResultadoCheckout } from "@/types/pedidos";

/**
 * Confirma la compra. Una Server Action es un POST accesible directamente: la entrada es `unknown` y se valida otra vez
 * en el servidor. Solo devuelve un `ResultadoCheckout` serializable (nunca filas de la base).
 */
export async function confirmarPedidoAction(entrada: unknown): Promise<ResultadoCheckout> {
  return confirmarPedido(entrada, depsReales);
}
