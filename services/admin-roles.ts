import {
  MENSAJE_ERROR_GENERICO,
  MENSAJE_ROL_CREADO,
  MENSAJE_ROL_DESHABILITADO,
  MENSAJE_ROL_GUARDADO,
  MENSAJE_ROL_REHABILITADO,
  mensajeErrorAdmin,
} from "@/lib/content/admin";
import { validarRol } from "@/lib/validations/admin";
import { validarUuid } from "@/lib/validations/campos";
import type { CodigoErrorAdmin, ContextoAdmin, LlamadaRpc, ResultadoAdmin, UsuarioDeRol } from "@/types/admin";

/** Gestión de roles, pura y con dependencias inyectadas. La autoridad de las reglas (R11, RN-09...) es la base. */

export type DependenciasRoles = {
  rpc: LlamadaRpc;
  /** Usuarios activos de un rol (para mostrar "Primero pasá a estos usuarios a otro rol"). Lanza si falla. */
  usuariosActivosDeRol: (rolId: string) => Promise<UsuarioDeRol[]>;
  registrarError: (contexto: string, error: unknown) => void;
};

function rechazo(codigo: CodigoErrorAdmin): ResultadoAdmin {
  if (codigo === "nombre_rol_duplicado") return { tipo: "campos", errores: { nombre: mensajeErrorAdmin(codigo) } };
  if (codigo === "admin_nombre_invalido") return { tipo: "campos", errores: { nombre: mensajeErrorAdmin(codigo) } };
  if (codigo === "admin_permisos_invalidos") return { tipo: "campos", errores: { permisos: mensajeErrorAdmin(codigo) } };
  return { tipo: "error", mensaje: mensajeErrorAdmin(codigo), codigo };
}

export async function crearRol(actor: ContextoAdmin, entrada: unknown, deps: Pick<DependenciasRoles, "rpc" | "registrarError">): Promise<ResultadoAdmin> {
  try {
    const validacion = validarRol(entrada);
    if (!validacion.ok) return { tipo: "campos", errores: validacion.errores };
    const respuesta = await deps.rpc("admin_create_role", {
      p_actor: actor.perfil.id,
      p_name: validacion.datos.nombre,
      p_permissions: validacion.datos.permisos,
    });
    if (!respuesta.ok) return rechazo(respuesta.codigo);
    return { tipo: "ok", mensaje: MENSAJE_ROL_CREADO };
  } catch (falla) {
    deps.registrarError("admin.roles.crear", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}

export async function editarRol(
  actor: ContextoAdmin,
  rolId: unknown,
  entrada: unknown,
  deps: Pick<DependenciasRoles, "rpc" | "registrarError">,
): Promise<ResultadoAdmin> {
  try {
    const id = validarUuid(rolId);
    if (!id.ok) return rechazo("admin_no_encontrado");
    const validacion = validarRol(entrada);
    if (!validacion.ok) return { tipo: "campos", errores: validacion.errores };
    const respuesta = await deps.rpc("admin_update_role", {
      p_actor: actor.perfil.id,
      p_role_id: id.valor,
      p_name: validacion.datos.nombre,
      p_permissions: validacion.datos.permisos,
    });
    if (!respuesta.ok) return rechazo(respuesta.codigo);
    return { tipo: "ok", mensaje: MENSAJE_ROL_GUARDADO };
  } catch (falla) {
    deps.registrarError("admin.roles.editar", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}

/** Deshabilitar o rehabilitar. Si el rol tiene usuarios activos, devuelve la lista para RF-16. */
export async function cambiarEstadoRol(
  actor: ContextoAdmin,
  rolId: unknown,
  activo: unknown,
  deps: DependenciasRoles,
): Promise<ResultadoAdmin> {
  try {
    const id = validarUuid(rolId);
    if (!id.ok || typeof activo !== "boolean") return rechazo("admin_no_encontrado");
    const respuesta = await deps.rpc("admin_set_role_active", {
      p_actor: actor.perfil.id,
      p_role_id: id.valor,
      p_active: activo,
    });
    if (!respuesta.ok) {
      if (respuesta.codigo === "admin_rol_con_usuarios") {
        let usuarios: UsuarioDeRol[] = [];
        try {
          usuarios = await deps.usuariosActivosDeRol(id.valor);
        } catch (falla) {
          deps.registrarError("admin.roles.usuarios-del-rol", falla);
        }
        return { tipo: "error", mensaje: mensajeErrorAdmin(respuesta.codigo), codigo: respuesta.codigo, usuarios };
      }
      return rechazo(respuesta.codigo);
    }
    return { tipo: "ok", mensaje: activo ? MENSAJE_ROL_REHABILITADO : MENSAJE_ROL_DESHABILITADO };
  } catch (falla) {
    deps.registrarError("admin.roles.estado", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}
