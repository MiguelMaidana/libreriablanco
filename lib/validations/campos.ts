import { MENSAJES_VALIDACION } from "@/lib/content/compra";
import type { TipoDocumento } from "@/types/pedidos";
import { eliminarCaracteresDeControl, esUuid, limpiarTextoMultilinea, normalizarEmail } from "@/utils/texto";

/**
 * Primitivas de validación compartidas por el navegador (UX) y el servidor (seguridad).
 * Reciben `unknown`, nunca lanzan y devuelven `{ ok: true, valor }` o `{ ok: false, mensaje }`.
 */
export type Validacion<T> = { ok: true; valor: T } | { ok: false; mensaje: string };

export const LARGOS_MAXIMOS = {
  nombre: 60,
  apellido: 60,
  email: 254,
  telefono: 30,
  razonSocial: 120,
  numeroPedido: 30,
  motivo: 1000,
} as const;

export const MAXIMO_LINEAS_CARRITO = 50;

/** Nombre del campo trampa (honeypot): no coincide con ningún campo que los navegadores suelan autocompletar. */
export const CAMPO_TRAMPA = "ref_interna_k3";

type OpcionesTexto = { etiqueta: string; minimo?: number; maximo: number };

const PATRON_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PATRON_TELEFONO = /^[0-9 +\-()]+$/;
const MINIMO_DIGITOS_TELEFONO = 6;

/** Texto obligatorio: sin caracteres de control, recortado en los extremos y con largo entre `minimo` y `maximo`. */
export function validarTexto(valor: unknown, opciones: OpcionesTexto): Validacion<string> {
  const minimo = opciones.minimo ?? 1;
  if (typeof valor !== "string") return { ok: false, mensaje: MENSAJES_VALIDACION.obligatorio(opciones.etiqueta) };
  const limpio = eliminarCaracteresDeControl(valor).trim();
  if (limpio.length < minimo) return { ok: false, mensaje: MENSAJES_VALIDACION.obligatorio(opciones.etiqueta) };
  if (limpio.length > opciones.maximo) return { ok: false, mensaje: MENSAJES_VALIDACION.demasiadoLargo(opciones.maximo) };
  return { ok: true, valor: limpio };
}

/** Texto opcional: vacío o ausente da `null`; con contenido se valida el largo máximo. */
export function validarTextoOpcional(valor: unknown, maximo: number): Validacion<string | null> {
  if (valor === undefined || valor === null) return { ok: true, valor: null };
  if (typeof valor !== "string") return { ok: false, mensaje: MENSAJES_VALIDACION.formularioInvalido };
  const limpio = eliminarCaracteresDeControl(valor).trim();
  if (limpio.length === 0) return { ok: true, valor: null };
  if (limpio.length > maximo) return { ok: false, mensaje: MENSAJES_VALIDACION.demasiadoLargo(maximo) };
  return { ok: true, valor: limpio };
}

/**
 * Texto opcional de varios renglones: conserva los saltos de línea (los cuenta para el máximo, que coincide con el
 * CHECK de la columna). Vacío o ausente da `null`.
 */
export function validarTextoOpcionalMultilinea(valor: unknown, maximo: number): Validacion<string | null> {
  if (valor === undefined || valor === null) return { ok: true, valor: null };
  if (typeof valor !== "string") return { ok: false, mensaje: MENSAJES_VALIDACION.formularioInvalido };
  const limpio = limpiarTextoMultilinea(valor);
  if (limpio.length === 0) return { ok: true, valor: null };
  if (limpio.length > maximo) return { ok: false, mensaje: MENSAJES_VALIDACION.demasiadoLargo(maximo) };
  return { ok: true, valor: limpio };
}

/** Email normalizado (recortado y en minúsculas). */
export function validarEmail(valor: unknown): Validacion<string> {
  if (typeof valor !== "string") return { ok: false, mensaje: MENSAJES_VALIDACION.obligatorio("tu email") };
  const limpio = normalizarEmail(eliminarCaracteresDeControl(valor));
  if (limpio.length === 0) return { ok: false, mensaje: MENSAJES_VALIDACION.obligatorio("tu email") };
  if (limpio.length > LARGOS_MAXIMOS.email) {
    return { ok: false, mensaje: MENSAJES_VALIDACION.demasiadoLargo(LARGOS_MAXIMOS.email) };
  }
  if (!PATRON_EMAIL.test(limpio)) return { ok: false, mensaje: MENSAJES_VALIDACION.email };
  return { ok: true, valor: limpio };
}

/** Teléfono: dígitos, espacios y `+ - ( )`, con al menos 6 dígitos. */
export function validarTelefono(valor: unknown): Validacion<string> {
  const texto = validarTexto(valor, { etiqueta: "tu teléfono", maximo: LARGOS_MAXIMOS.telefono });
  if (!texto.ok) return texto;
  const digitos = texto.valor.replace(/\D/g, "").length;
  if (!PATRON_TELEFONO.test(texto.valor) || digitos < MINIMO_DIGITOS_TELEFONO) {
    return { ok: false, mensaje: MENSAJES_VALIDACION.telefono };
  }
  return { ok: true, valor: texto.valor };
}

/**
 * Número de documento: se normaliza quitando espacios, puntos y guiones. DNI de 7 u 8 dígitos y CUIT de 11
 * (sin validar el dígito verificador: no se inventan reglas fiscales).
 */
export function validarDocumento(tipo: TipoDocumento, numero: unknown): Validacion<string> {
  if (typeof numero !== "string") return { ok: false, mensaje: MENSAJES_VALIDACION.obligatorio("el número de documento") };
  const normalizado = eliminarCaracteresDeControl(numero).replace(/[\s.-]/g, "");
  if (normalizado.length === 0) {
    return { ok: false, mensaje: MENSAJES_VALIDACION.obligatorio("el número de documento") };
  }
  if (tipo === "DNI") {
    return /^\d{7,8}$/.test(normalizado) ? { ok: true, valor: normalizado } : { ok: false, mensaje: MENSAJES_VALIDACION.dni };
  }
  return /^\d{11}$/.test(normalizado) ? { ok: true, valor: normalizado } : { ok: false, mensaje: MENSAJES_VALIDACION.cuit };
}

/** Uuid obligatorio con la forma canónica (sin espacios). Se devuelve en minúsculas. */
export function validarUuid(valor: unknown): Validacion<string> {
  if (!esUuid(valor)) return { ok: false, mensaje: MENSAJES_VALIDACION.claveSolicitud };
  return { ok: true, valor: valor.toLowerCase() };
}

/** `true` si el campo trampa llegó con cualquier valor (un comprador real nunca lo ve ni lo completa). */
export function esCampoTrampaLleno(entrada: Record<string, unknown>): boolean {
  const valor = entrada[CAMPO_TRAMPA];
  return valor !== undefined && valor !== null && valor !== "";
}

export function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}
