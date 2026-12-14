"use server";

import { after } from "next/server";
import { despachar } from "@/services/constancias";
import { registrarArrepentimiento } from "@/services/arrepentimiento";
import { depsReales } from "@/services/compra-datos";
import type { ResultadoArrepentimiento } from "@/types/pedidos";

/**
 * Registra la solicitud del botón de arrepentimiento. La entrada es `unknown` y se valida otra vez en el servidor.
 * Devuelve el código de constancia y, si hay número de WhatsApp configurado, el enlace con el código.
 */
export async function registrarArrepentimientoAction(entrada: unknown): Promise<ResultadoArrepentimiento> {
  const resultado=await registrarArrepentimiento(entrada, depsReales);
  if(resultado.tipo==="ok") after(async()=>{await despachar({codigo:resultado.codigo});});
  return resultado;
}
