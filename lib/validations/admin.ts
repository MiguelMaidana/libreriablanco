import { MENSAJES_VALIDACION } from "@/lib/content/compra";
import { MENSAJES_VALIDACION_ADMIN } from "@/lib/content/admin";
import { esCodigoPermiso, normalizarPermisos } from "@/utils/permisos";
import type { CodigoPermiso } from "@/types/admin";
import { esObjeto, validarEmail, validarTexto, validarUuid, type Validacion } from "./campos";

/**
 * Validación del panel. Mismo esquema en el navegador (UX) y en el servidor (seguridad). Reciben `unknown`, nunca lanzan
 * y devuelven `{ ok: true, datos }` o `{ ok: false, errores }` (mapa campo -> mensaje; `general` si no es de un campo).
 */
export type ResultadoValidacion<T> = { ok: true; datos: T } | { ok: false; errores: Record<string, string> };

export const LARGO_MINIMO_CONTRASENA = 8;
/** Límite real de bcrypt (que usa Supabase Auth): 72 BYTES en UTF-8, no caracteres. */
export const BYTES_MAXIMOS_CONTRASENA = 72;
export const LARGO_MAXIMO_NOMBRE_USUARIO = 80;
export const LARGO_MAXIMO_NOMBRE_ROL = 60;

const codificador = new TextEncoder();

function error<T>(errores: Record<string, string>): ResultadoValidacion<T> {
  return { ok: false, errores };
}

function formularioInvalido<T>(): ResultadoValidacion<T> {
  return error({ general: MENSAJES_VALIDACION.formularioInvalido });
}

/** Contraseña: al menos 8 caracteres y como máximo 72 bytes en UTF-8. No se recorta ni se modifica. */
export function validarContrasena(valor: unknown): Validacion<string> {
  if (typeof valor !== "string" || valor.length === 0) {
    return { ok: false, mensaje: MENSAJES_VALIDACION_ADMIN.contrasenaObligatoria };
  }
  if (Array.from(valor).length < LARGO_MINIMO_CONTRASENA) return { ok: false, mensaje: MENSAJES_VALIDACION_ADMIN.contrasenaCorta };
  if (codificador.encode(valor).length > BYTES_MAXIMOS_CONTRASENA) {
    return { ok: false, mensaje: MENSAJES_VALIDACION_ADMIN.contrasenaLarga };
  }
  return { ok: true, valor };
}

/** Contraseña temporal que define otra persona: mismos límites que cualquier contraseña. */
export function validarContrasenaTemporal(valor: unknown): Validacion<string> {
  return validarContrasena(valor);
}

export type DatosLogin = { email: string; contrasena: string };

/** Login: email válido y contraseña no vacía (no se aplica el mínimo: la que ya existe se acepta tal cual). */
export function validarLogin(entrada: unknown): ResultadoValidacion<DatosLogin> {
  if (!esObjeto(entrada)) return formularioInvalido();
  const errores: Record<string, string> = {};
  const email = validarEmail(entrada.email);
  if (!email.ok) errores.email = email.mensaje;
  const contrasena = entrada.contrasena;
  if (typeof contrasena !== "string" || contrasena.length === 0) {
    errores.contrasena = MENSAJES_VALIDACION_ADMIN.contrasenaObligatoria;
  } else if (contrasena.length > 1000) {
    errores.contrasena = MENSAJES_VALIDACION_ADMIN.contrasenaLarga;
  }
  if (Object.keys(errores).length > 0 || !email.ok || typeof contrasena !== "string") return error(errores);
  return { ok: true, datos: { email: email.valor, contrasena } };
}

export type DatosCambioContrasena = { nueva: string };

/** Cambio obligatorio: nueva contraseña (8 caracteres, 72 bytes) y repetición igual. */
export function validarCambioContrasena(entrada: unknown): ResultadoValidacion<DatosCambioContrasena> {
  if (!esObjeto(entrada)) return formularioInvalido();
  const errores: Record<string, string> = {};
  const nueva = validarContrasena(entrada.nueva);
  if (!nueva.ok) errores.nueva = nueva.mensaje;
  if (nueva.ok && entrada.repeticion !== nueva.valor) errores.repeticion = MENSAJES_VALIDACION_ADMIN.repeticionDistinta;
  if (!nueva.ok || errores.repeticion) return error(errores);
  return { ok: true, datos: { nueva: nueva.valor } };
}

export type DatosRol = { nombre: string; permisos: CodigoPermiso[] };

/** Rol: nombre de 1 a 60 caracteres sin controles y permisos solo del catálogo (Crear/Editar/Eliminar marcan Ver). */
export function validarRol(entrada: unknown): ResultadoValidacion<DatosRol> {
  if (!esObjeto(entrada)) return formularioInvalido();
  const errores: Record<string, string> = {};
  const nombre = validarTexto(entrada.nombre, { etiqueta: "el nombre del rol", maximo: LARGO_MAXIMO_NOMBRE_ROL });
  if (!nombre.ok) errores.nombre = nombre.mensaje;

  let permisos: CodigoPermiso[] = [];
  if (!Array.isArray(entrada.permisos) || !entrada.permisos.every(esCodigoPermiso)) {
    errores.permisos = MENSAJES_VALIDACION_ADMIN.permisosInvalidos;
  } else {
    permisos = [...normalizarPermisos(entrada.permisos)].sort();
  }
  if (!nombre.ok || errores.permisos) return error(errores);
  return { ok: true, datos: { nombre: nombre.valor, permisos } };
}

export type DatosUsuarioNuevo = { nombre: string; email: string; rolId: string; contrasenaTemporal: string };

export function validarUsuarioNuevo(entrada: unknown): ResultadoValidacion<DatosUsuarioNuevo> {
  if (!esObjeto(entrada)) return formularioInvalido();
  const errores: Record<string, string> = {};
  const nombre = validarTexto(entrada.nombre, { etiqueta: "el nombre", maximo: LARGO_MAXIMO_NOMBRE_USUARIO });
  if (!nombre.ok) errores.nombre = nombre.mensaje;
  const email = validarEmail(entrada.email);
  if (!email.ok) errores.email = email.mensaje;
  const rolId = validarUuid(entrada.rolId);
  if (!rolId.ok) errores.rolId = MENSAJES_VALIDACION_ADMIN.rolObligatorio;
  const contrasena = validarContrasenaTemporal(entrada.contrasenaTemporal);
  if (!contrasena.ok) errores.contrasenaTemporal = contrasena.mensaje;
  if (!nombre.ok || !email.ok || !rolId.ok || !contrasena.ok) return error(errores);
  return {
    ok: true,
    datos: { nombre: nombre.valor, email: email.valor, rolId: rolId.valor, contrasenaTemporal: contrasena.valor },
  };
}

export type DatosUsuarioEdicion = { nombre: string; rolId: string };

/** Edición: nombre y rol. El email no se edita (si llega, se ignora). */
export function validarUsuarioEdicion(entrada: unknown): ResultadoValidacion<DatosUsuarioEdicion> {
  if (!esObjeto(entrada)) return formularioInvalido();
  const errores: Record<string, string> = {};
  const nombre = validarTexto(entrada.nombre, { etiqueta: "el nombre", maximo: LARGO_MAXIMO_NOMBRE_USUARIO });
  if (!nombre.ok) errores.nombre = nombre.mensaje;
  const rolId = validarUuid(entrada.rolId);
  if (!rolId.ok) errores.rolId = MENSAJES_VALIDACION_ADMIN.rolObligatorio;
  if (!nombre.ok || !rolId.ok) return error(errores);
  return { ok: true, datos: { nombre: nombre.valor, rolId: rolId.valor } };
}

export type DatosCambioEstado = { activo: boolean; rolId: string | null };

/** Deshabilitar o rehabilitar: `activo` booleano y, al rehabilitar, opcionalmente el rol activo a asignar. */
export function validarCambioEstado(entrada: unknown): ResultadoValidacion<DatosCambioEstado> {
  if (!esObjeto(entrada) || typeof entrada.activo !== "boolean") return formularioInvalido();
  if (entrada.rolId === undefined || entrada.rolId === null || entrada.rolId === "") {
    return { ok: true, datos: { activo: entrada.activo, rolId: null } };
  }
  const rolId = validarUuid(entrada.rolId);
  if (!rolId.ok) return error({ rolId: MENSAJES_VALIDACION_ADMIN.rolObligatorio });
  return { ok: true, datos: { activo: entrada.activo, rolId: rolId.valor } };
}

export type DatosContrasenaTemporal = { contrasena: string };

export function validarAsignacionTemporal(entrada: unknown): ResultadoValidacion<DatosContrasenaTemporal> {
  if (!esObjeto(entrada)) return formularioInvalido();
  const contrasena = validarContrasenaTemporal(entrada.contrasena);
  if (!contrasena.ok) return error({ contrasena: contrasena.mensaje });
  return { ok: true, datos: { contrasena: contrasena.valor } };
}
