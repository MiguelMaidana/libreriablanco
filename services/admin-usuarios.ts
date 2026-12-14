import {
  MENSAJE_ERROR_GENERICO,
  MENSAJE_TEMPORAL_ASIGNADA,
  MENSAJE_USUARIO_CREADO,
  MENSAJE_USUARIO_DESHABILITADO,
  MENSAJE_USUARIO_GUARDADO,
  MENSAJE_USUARIO_REHABILITADO,
  mensajeErrorAdmin,
} from "@/lib/content/admin";
import { validarUuid } from "@/lib/validations/campos";
import {
  validarAsignacionTemporal,
  validarCambioEstado,
  validarUsuarioEdicion,
  validarUsuarioNuevo,
} from "@/lib/validations/admin";
import type { CodigoErrorAdmin, ContextoAdmin, LlamadaRpc, ResultadoAdmin } from "@/types/admin";

/**
 * Gestión de usuarios del panel, pura y con dependencias inyectadas. Valida, llama a las funciones SQL `admin_*` (que
 * vuelven a verificar permisos, R11 y reglas de superadministrador y auditan en una transacción) y a Auth, y compensa
 * lo que se pueda deshacer. Nunca registra contraseñas.
 */

export type ResultadoCuentaAuth = { ok: true; id: string } | { ok: false; codigo: "email_existente" | "otro" };

export type DependenciasUsuarios = {
  rpc: LlamadaRpc;
  /** `auth.admin.createUser` con `email_confirm: true`. */
  crearCuentaAuth: (email: string, contrasena: string) => Promise<ResultadoCuentaAuth>;
  /** `auth.admin.deleteUser`: lanza si falla. */
  borrarCuentaAuth: (usuarioId: string) => Promise<void>;
  /** `auth.admin.updateUserById({ password })`: lanza si falla. */
  cambiarContrasenaAuth: (usuarioId: string, contrasena: string) => Promise<void>;
  registrarError: (contexto: string, error: unknown) => void;
};

function errorDeCodigo(codigo: CodigoErrorAdmin): ResultadoAdmin {
  return { tipo: "error", mensaje: mensajeErrorAdmin(codigo), codigo };
}

/** Un código de error de la base a su resultado: los de un campo (email repetido) van en `campos`. */
function resultadoDeRechazo(codigo: CodigoErrorAdmin): ResultadoAdmin {
  if (codigo === "email_duplicado") return { tipo: "campos", errores: { email: mensajeErrorAdmin(codigo) } };
  if (codigo === "admin_email_invalido") return { tipo: "campos", errores: { email: mensajeErrorAdmin(codigo) } };
  return errorDeCodigo(codigo);
}

/**
 * Alta: (1) valida; (2) crea la cuenta de Auth; (3) `admin_create_user` (perfil + auditoría en una transacción). Si (3)
 * falla se BORRA la cuenta de Auth del paso (2): no queda un usuario a medias y se puede reintentar con el mismo email.
 */
export async function crearUsuario(actor: ContextoAdmin, entrada: unknown, deps: DependenciasUsuarios): Promise<ResultadoAdmin> {
  try {
    if (!actor.permisos.has("USERS_ROLES:CREATE")) return errorDeCodigo("admin_sin_permiso");
    const validacion = validarUsuarioNuevo(entrada);
    if (!validacion.ok) return { tipo: "campos", errores: validacion.errores };
    const datos = validacion.datos;

    const cuenta = await deps.crearCuentaAuth(datos.email, datos.contrasenaTemporal);
    if (!cuenta.ok) {
      if (cuenta.codigo === "email_existente") return resultadoDeRechazo("email_duplicado");
      return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
    }

    const respuesta = await deps.rpc("admin_create_user", {
      p_actor: actor.perfil.id,
      p_user_id: cuenta.id,
      p_email: datos.email,
      p_full_name: datos.nombre,
      p_role_id: datos.rolId,
    });
    if (!respuesta.ok) {
      try {
        await deps.borrarCuentaAuth(cuenta.id);
      } catch (falla) {
        // Peor caso: queda una cuenta de Auth sin perfil. No accede al panel (RF-04) y se elimina en el panel de Supabase.
        deps.registrarError("admin.usuarios.compensar-alta", falla);
      }
      return resultadoDeRechazo(respuesta.codigo);
    }
    return { tipo: "ok", mensaje: MENSAJE_USUARIO_CREADO };
  } catch (falla) {
    deps.registrarError("admin.usuarios.crear", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}

/** Edición de nombre y rol (el email no se edita: la función SQL ni lo recibe). */
export async function editarUsuario(
  actor: ContextoAdmin,
  usuarioId: unknown,
  entrada: unknown,
  deps: Pick<DependenciasUsuarios, "rpc" | "registrarError">,
): Promise<ResultadoAdmin> {
  try {
    const id = validarUuid(usuarioId);
    if (!id.ok) return errorDeCodigo("admin_no_encontrado");
    const validacion = validarUsuarioEdicion(entrada);
    if (!validacion.ok) return { tipo: "campos", errores: validacion.errores };
    const respuesta = await deps.rpc("admin_update_user", {
      p_actor: actor.perfil.id,
      p_user_id: id.valor,
      p_full_name: validacion.datos.nombre,
      p_role_id: validacion.datos.rolId,
    });
    if (!respuesta.ok) return resultadoDeRechazo(respuesta.codigo);
    return { tipo: "ok", mensaje: MENSAJE_USUARIO_GUARDADO };
  } catch (falla) {
    deps.registrarError("admin.usuarios.editar", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}

/** Deshabilitar o rehabilitar (al rehabilitar, opcionalmente con otro rol activo). */
export async function cambiarEstadoUsuario(
  actor: ContextoAdmin,
  usuarioId: unknown,
  entrada: unknown,
  deps: Pick<DependenciasUsuarios, "rpc" | "registrarError">,
): Promise<ResultadoAdmin> {
  try {
    const id = validarUuid(usuarioId);
    if (!id.ok) return errorDeCodigo("admin_no_encontrado");
    const validacion = validarCambioEstado(entrada);
    if (!validacion.ok) return { tipo: "campos", errores: validacion.errores };
    const respuesta = await deps.rpc("admin_set_user_active", {
      p_actor: actor.perfil.id,
      p_user_id: id.valor,
      p_active: validacion.datos.activo,
      p_role_id: validacion.datos.rolId,
    });
    if (!respuesta.ok) return resultadoDeRechazo(respuesta.codigo);
    return { tipo: "ok", mensaje: validacion.datos.activo ? MENSAJE_USUARIO_REHABILITADO : MENSAJE_USUARIO_DESHABILITADO };
  } catch (falla) {
    deps.registrarError("admin.usuarios.estado", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}

/**
 * Contraseña temporal (la asigna otra persona). Orden: (1) `admin_begin_temp_password` pone la marca "debe cambiar" y
 * audita ANTES de tocar nada en Auth (si la auditoría falla, no se cambia nada); (2) se cambia la contraseña en Auth;
 * si (2) falla se REVIERTE la marca con `admin_revert_password_flag` (queda la entrada de compensación). Si la
 * compensación también falla, la marca queda activa con la contraseña anterior: el lado seguro. Así no existe el estado
 * "contraseña temporal vigente sin la marca".
 */
export async function asignarContrasenaTemporal(
  actor: ContextoAdmin,
  usuarioId: unknown,
  entrada: unknown,
  deps: DependenciasUsuarios,
): Promise<ResultadoAdmin> {
  try {
    const id = validarUuid(usuarioId);
    if (!id.ok) return errorDeCodigo("admin_no_encontrado");
    const validacion = validarAsignacionTemporal(entrada);
    if (!validacion.ok) return { tipo: "campos", errores: validacion.errores };

    const inicio = await deps.rpc("admin_begin_temp_password", { p_actor: actor.perfil.id, p_user_id: id.valor });
    if (!inicio.ok) return resultadoDeRechazo(inicio.codigo);
    const marcaAnterior = inicio.data === true;

    try {
      await deps.cambiarContrasenaAuth(id.valor, validacion.datos.contrasena);
    } catch (falla) {
      deps.registrarError("admin.usuarios.temporal-auth", falla);
      try {
        const reversion = await deps.rpc("admin_revert_password_flag", {
          p_actor: actor.perfil.id,
          p_user_id: id.valor,
          p_previous: marcaAnterior,
        });
        if (!reversion.ok) deps.registrarError("admin.usuarios.compensar-temporal", reversion.codigo);
      } catch (fallaReversion) {
        deps.registrarError("admin.usuarios.compensar-temporal", fallaReversion);
      }
      return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
    }
    return { tipo: "ok", mensaje: MENSAJE_TEMPORAL_ASIGNADA };
  } catch (falla) {
    deps.registrarError("admin.usuarios.temporal", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}
