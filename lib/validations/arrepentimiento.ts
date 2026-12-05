import { MENSAJES_VALIDACION } from "@/lib/content/compra";
import type { DatosArrepentimiento } from "@/types/pedidos";
import {
  esCampoTrampaLleno,
  esObjeto,
  LARGOS_MAXIMOS,
  validarEmail,
  validarTexto,
  validarTextoOpcionalMultilinea,
} from "./campos";

export type ResultadoValidacionArrepentimiento =
  | { ok: true; datos: DatosArrepentimiento }
  | { ok: false; esBot: boolean; errores: Record<string, string> };

/** Número de pedido (obligatorio, hasta 30), email válido, motivo opcional (hasta 1000) y campo trampa. Nunca lanza. */
export function validarArrepentimiento(entrada: unknown): ResultadoValidacionArrepentimiento {
  if (!esObjeto(entrada)) {
    return { ok: false, esBot: false, errores: { general: MENSAJES_VALIDACION.formularioInvalido } };
  }
  if (esCampoTrampaLleno(entrada)) return { ok: false, esBot: true, errores: {} };

  const errores: Record<string, string> = {};
  const numeroPedido = validarTexto(entrada.numeroPedido, {
    etiqueta: "el número de pedido",
    maximo: LARGOS_MAXIMOS.numeroPedido,
  });
  if (!numeroPedido.ok) errores.numeroPedido = numeroPedido.mensaje;
  const email = validarEmail(entrada.email);
  if (!email.ok) errores.email = email.mensaje;
  const motivo = validarTextoOpcionalMultilinea(entrada.motivo, LARGOS_MAXIMOS.motivo);
  if (!motivo.ok) errores.motivo = motivo.mensaje;

  if (!numeroPedido.ok || !email.ok || !motivo.ok) return { ok: false, esBot: false, errores };
  return { ok: true, datos: { numeroPedido: numeroPedido.valor, email: email.valor, motivo: motivo.valor } };
}
