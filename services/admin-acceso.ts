import {
  MENSAJE_CREDENCIALES_INCORRECTAS,
  MENSAJE_ERROR_GENERICO,
  MENSAJE_ERROR_TRANSITORIO,
  MENSAJE_LIMITE_DE_INTENTOS,
  MENSAJE_SIN_ACCESO,
  mensajeCambioContrasena,
} from "@/lib/content/admin";
import { RUTAS_ADMIN } from "@/lib/auth/rutas";
import { validarCambioContrasena, validarLogin } from "@/lib/validations/admin";
import type { ContextoAdmin, EstadoContexto, ResultadoAdmin } from "@/types/admin";

/**
 * Lógica de acceso al panel, pura y con dependencias inyectadas (no importa Next ni Supabase: se prueba con Vitest).
 * Las dependencias reales viven en `services/admin-datos.ts`.
 */

export type ResultadoInicioSesionAuth =
  | { ok: true; usuarioId: string }
  | { ok: false; codigo: "credenciales" | "limite" | "otro" };

export type DependenciasAcceso = {
  /** `signInWithPassword` con el cliente de servidor (escribe las cookies de sesión). */
  iniciarSesionAuth: (email: string, contrasena: string) => Promise<ResultadoInicioSesionAuth>;
  cerrarSesion: () => Promise<void>;
  /**
   * Lee el perfil con su rol y permisos. Devuelve `null` si el perfil NO existe. LANZA si la consulta falla (base o red):
   * una falla no es "sin acceso".
   */
  leerContexto: (usuarioId: string) => Promise<ContextoAdmin | null>;
  /** `updateUser({ password })` con la sesión del propio usuario (Auth responde `same_password` si es igual a la vigente). */
  actualizarContrasena: (nueva: string) => Promise<{ ok: true } | { ok: false; codigo: string }>;
  /** `admin_complete_password_change`: apaga la marca y audita en una transacción. LANZA si falla. */
  completarCambioEnBase: (usuarioId: string) => Promise<void>;
  registrarError: (contexto: string, error: unknown) => void;
};

export type DependenciasContexto = Pick<DependenciasAcceso, "leerContexto" | "registrarError">;

export type ResultadoIngreso =
  | { tipo: "ok"; destino: "inicio" | "cambiar-contrasena" }
  | { tipo: "campos"; errores: Record<string, string> }
  | { tipo: "error"; mensaje: string };

/**
 * Verifica el perfil de una cuenta ya autenticada. `sin-acceso` solo si el perfil se leyó y no existe o está deshabilitado;
 * si la lectura falla devuelve `error` (se registra, sin datos personales) y nunca `sin-acceso`.
 */
export async function resolverContexto(
  usuarioAuth: { id: string } | null,
  deps: DependenciasContexto,
): Promise<EstadoContexto> {
  if (!usuarioAuth) return { tipo: "sin-sesion" };
  let contexto: ContextoAdmin | null;
  try {
    contexto = await deps.leerContexto(usuarioAuth.id);
  } catch (falla) {
    deps.registrarError("admin.contexto", falla);
    return { tipo: "error" };
  }
  if (!contexto || !contexto.perfil.activo) return { tipo: "sin-acceso" };
  if (contexto.perfil.debeCambiarContrasena) return { tipo: "cambio-pendiente", contexto };
  return { tipo: "ok", contexto };
}

/**
 * Ingreso: valida, autentica y verifica el perfil. Credenciales incorrectas (email inexistente o contraseña errónea) dan
 * el MISMO texto. Sin perfil o deshabilitado: cierra la sesión y muestra el mensaje de RF-04. Si la lectura del perfil
 * falla, muestra el mensaje transitorio SIN cerrar la sesión. Nunca lanza.
 */
export async function iniciarSesion(entrada: unknown, deps: DependenciasAcceso): Promise<ResultadoIngreso> {
  try {
    const validacion = validarLogin(entrada);
    if (!validacion.ok) return { tipo: "campos", errores: validacion.errores };

    const sesion = await deps.iniciarSesionAuth(validacion.datos.email, validacion.datos.contrasena);
    if (!sesion.ok) {
      if (sesion.codigo === "credenciales") return { tipo: "error", mensaje: MENSAJE_CREDENCIALES_INCORRECTAS };
      if (sesion.codigo === "limite") return { tipo: "error", mensaje: MENSAJE_LIMITE_DE_INTENTOS };
      return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
    }

    const estado = await resolverContexto({ id: sesion.usuarioId }, deps);
    if (estado.tipo === "error") return { tipo: "error", mensaje: MENSAJE_ERROR_TRANSITORIO };
    if (estado.tipo === "sin-acceso" || estado.tipo === "sin-sesion") {
      await deps.cerrarSesion();
      return { tipo: "error", mensaje: MENSAJE_SIN_ACCESO };
    }
    return { tipo: "ok", destino: estado.tipo === "cambio-pendiente" ? "cambiar-contrasena" : "inicio" };
  } catch (falla) {
    deps.registrarError("admin.ingreso", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}

export type ResultadoCambioContrasena =
  | { tipo: "ok" }
  | { tipo: "campos"; errores: Record<string, string> }
  | { tipo: "error"; mensaje: string; codigo: "same_password" | "cambio-no-registrado" | "desconocido" };

/**
 * Cambio obligatorio de contraseña. PRIMERO Auth (con la sesión del propio usuario) y DESPUÉS la base: así nunca queda
 * vigente la contraseña temporal con su marca apagada, ni una auditoría de un cambio que no ocurrió.
 *  - Si Auth falla (incluido `same_password`) no se toca la base: la marca sigue activa y no hay auditoría.
 *  - Si Auth cambia la contraseña y la base falla, la marca QUEDA ACTIVA (el acceso sigue bloqueado), se registra el error
 *    sin contraseñas y se devuelve `cambio-no-registrado`. Limitación aceptada: un cambio en Auth no se puede revertir.
 */
export async function completarCambioContrasena(
  entrada: unknown,
  usuarioId: string,
  deps: Pick<DependenciasAcceso, "actualizarContrasena" | "completarCambioEnBase" | "registrarError">,
): Promise<ResultadoCambioContrasena> {
  const validacion = validarCambioContrasena(entrada);
  if (!validacion.ok) return { tipo: "campos", errores: validacion.errores };

  let cambioEnAuth: { ok: true } | { ok: false; codigo: string };
  try {
    cambioEnAuth = await deps.actualizarContrasena(validacion.datos.nueva);
  } catch (falla) {
    deps.registrarError("admin.cambio-contrasena.auth", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO, codigo: "desconocido" };
  }
  if (!cambioEnAuth.ok) {
    if (cambioEnAuth.codigo === "same_password") {
      return { tipo: "error", mensaje: mensajeCambioContrasena("same_password", false), codigo: "same_password" };
    }
    deps.registrarError("admin.cambio-contrasena.auth", cambioEnAuth.codigo);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO, codigo: "desconocido" };
  }

  try {
    await deps.completarCambioEnBase(usuarioId);
  } catch (falla) {
    deps.registrarError("admin.cambio-contrasena.base", falla);
    return { tipo: "error", mensaje: mensajeCambioContrasena("cambio-no-registrado", false), codigo: "cambio-no-registrado" };
  }
  return { tipo: "ok" };
}

export type DecisionSalida = "cerrar-sesion" | "ir-a-inicio" | "ir-a-login" | "error";

/**
 * `/admin/salir`: decide con el contexto verificado en el servidor (ignora cualquier parámetro de la URL, así un sitio
 * externo no puede forzar el cierre de sesión). Solo cierra la sesión si el perfil realmente falta o está deshabilitado.
 * Con `error` (falla transitoria al leer el perfil) NO cierra: la ruta redirige al inicio, donde se muestra el mensaje.
 */
export function decidirSalida(estado: EstadoContexto): DecisionSalida {
  switch (estado.tipo) {
    case "sin-sesion":
      return "ir-a-login";
    case "sin-acceso":
      return "cerrar-sesion";
    case "error":
      return "error";
    default:
      return "ir-a-inicio";
  }
}

export type OpcionesGuarda = { permitirTemporal?: boolean };

export type ResultadoGuardaAccion =
  | { tipo: "ok"; contexto: ContextoAdmin }
  | { tipo: "resultado"; resultado: ResultadoAdmin };

/**
 * Guarda de las Server Actions: con el estado verificado en el servidor devuelve el contexto del actor o el resultado que
 * la acción debe devolver sin hacer nada más. Con `error` devuelve un mensaje amigable: no cierra la sesión ni cambia nada.
 */
export function evaluarGuardaAccion(estado: EstadoContexto, opciones: OpcionesGuarda = {}): ResultadoGuardaAccion {
  switch (estado.tipo) {
    case "ok":
      return { tipo: "ok", contexto: estado.contexto };
    case "cambio-pendiente":
      if (opciones.permitirTemporal) return { tipo: "ok", contexto: estado.contexto };
      return { tipo: "resultado", resultado: { tipo: "redirigir", destino: RUTAS_ADMIN.cambiarContrasena } };
    case "sin-sesion":
      return { tipo: "resultado", resultado: { tipo: "redirigir", destino: RUTAS_ADMIN.login } };
    case "sin-acceso":
      return { tipo: "resultado", resultado: { tipo: "redirigir", destino: RUTAS_ADMIN.salir } };
    case "error":
      return { tipo: "resultado", resultado: { tipo: "error", mensaje: MENSAJE_ERROR_TRANSITORIO, codigo: "verificacion-transitoria" } };
  }
}
