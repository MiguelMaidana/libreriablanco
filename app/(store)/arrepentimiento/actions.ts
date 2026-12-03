"use server";

import { registrarArrepentimiento } from "@/services/arrepentimiento";
import { depsReales } from "@/services/compra-datos";
import type { ResultadoArrepentimiento } from "@/types/pedidos";

/**
 * Registra la solicitud del botón de arrepentimiento. La entrada es `unknown` y se valida otra vez en el servidor.
 * Devuelve el código de constancia y, si hay número de WhatsApp configurado, el enlace con el código.
 */
export async function registrarArrepentimientoAction(entrada: unknown): Promise<ResultadoArrepentimiento> {
  return registrarArrepentimiento(entrada, depsReales);
}
