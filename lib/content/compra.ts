import type { CondicionFiscal, TipoDocumento } from "@/types/pedidos";

/** Textos fijos de la compra, el carrito y el arrepentimiento (español rioplatense). */

export const MENSAJE_COMPRA_NO_DISPONIBLE =
  "La compra online no está disponible por el momento. Consultanos por teléfono o email.";

export const MENSAJE_COMPRA_PAUSADA = "El comercio pausó las compras por el momento. Tu carrito sigue guardado; podés volver a intentarlo más tarde.";

export const MENSAJE_ERROR_AMIGABLE = "No pudimos completar la operación. Intentá nuevamente.";

export const MENSAJE_TRANSFERENCIA_POR_WHATSAPP = "Te enviamos los datos de transferencia por WhatsApp";

export const MENSAJE_RETIRO_Y_ENVIO = "Retiro en el local. ¿Necesitás envío? Consultanos por WhatsApp.";

export const TEXTO_CONSULTA_ENVIO = "Consultanos por WhatsApp";

export const ETIQUETAS_CONDICION_FISCAL: Record<CondicionFiscal, string> = {
  CONSUMIDOR_FINAL: "Consumidor final",
  MONOTRIBUTISTA: "Monotributista",
  RESPONSABLE_INSCRIPTO: "Responsable inscripto",
  EXENTO: "Exento",
};

export const CONDICIONES_FISCALES = Object.keys(ETIQUETAS_CONDICION_FISCAL) as CondicionFiscal[];

export const ETIQUETAS_TIPO_DOCUMENTO: Record<TipoDocumento, string> = {
  DNI: "DNI",
  CUIT: "CUIT",
};

export const TIPOS_DOCUMENTO = Object.keys(ETIQUETAS_TIPO_DOCUMENTO) as TipoDocumento[];

/** Mensajes de validación (mismos en el navegador y en el servidor). */
export const MENSAJES_VALIDACION = {
  obligatorio: (etiqueta: string) => `Completá ${etiqueta}.`,
  demasiadoLargo: (maximo: number) => `Es demasiado largo (máximo ${maximo} caracteres).`,
  email: "Ingresá un email válido, por ejemplo nombre@correo.com.",
  telefono: "Ingresá un teléfono válido (solo números, espacios y los símbolos + - ( )).",
  tipoDocumento: "Elegí el tipo de documento: DNI o CUIT.",
  dni: "El DNI debe tener 7 u 8 dígitos.",
  cuit: "El CUIT debe tener 11 dígitos.",
  condicionFiscal: "Elegí una condición fiscal de la lista.",
  claveSolicitud: "No pudimos identificar tu solicitud. Recargá la página e intentá nuevamente.",
  formularioInvalido: "Revisá los datos del formulario e intentá nuevamente.",
  carritoInvalido: "No pudimos leer tu carrito. Revisalo e intentá nuevamente.",
  carritoVacio: "Tu carrito está vacío.",
} as const;

/** Avisos de cambios del carrito al confirmar (RF-07b). Los precios llegan ya formateados. */
export function textoNoDisponible(nombre: string | null): string {
  return `${nombre ?? "Un producto"} ya no está disponible y lo quitamos de tu carrito.`;
}

export function textoPrecioCambio(nombre: string, anterior: string, actual: string): string {
  return `El precio de ${nombre} cambió: antes ${anterior}, ahora ${actual}.`;
}
