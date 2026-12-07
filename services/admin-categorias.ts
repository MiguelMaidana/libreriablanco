import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import {
  MENSAJE_CATEGORIA_DESHABILITADA,
  MENSAJE_CATEGORIA_ELIMINADA,
  MENSAJE_CATEGORIA_GUARDADA,
  MENSAJE_CATEGORIA_MOVIDA,
  MENSAJE_CATEGORIA_REHABILITADA,
} from "@/lib/content/catalogo-admin";
import { validarCategoria, validarDireccionMovimiento } from "@/lib/validations/catalogo-admin";
import { validarUuid } from "@/lib/validations/campos";
import type { ContextoAdmin, ResultadoAdmin } from "@/types/admin";
import { rechazoCatalogo, type DependenciasCatalogo } from "./admin-catalogo";

/** Gestión de categorías del panel, pura y con dependencias inyectadas (la base es la autoridad). */

function sinPermiso(): ResultadoAdmin {
  return rechazoCatalogo("admin_sin_permiso");
}

export async function crearCategoria(actor: ContextoAdmin, entrada: unknown, deps: DependenciasCatalogo): Promise<ResultadoAdmin> {
  try {
    if (!actor.permisos.has("CATEGORIES:CREATE")) return sinPermiso();
    const validacion = validarCategoria(entrada);
    if (!validacion.ok) return { tipo: "campos", errores: validacion.errores };
    const respuesta = await deps.rpc("admin_catalog_create_category", {
      p_actor: actor.perfil.id,
      p_name: validacion.datos.nombre,
      p_icon: validacion.datos.icono,
    });
    if (!respuesta.ok) return rechazoCatalogo(respuesta.codigo, respuesta.detalle);
    return { tipo: "ok", mensaje: MENSAJE_CATEGORIA_GUARDADA };
  } catch (falla) {
    deps.registrarError("admin.categorias.crear", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}

export async function editarCategoria(
  actor: ContextoAdmin,
  categoriaId: unknown,
  entrada: unknown,
  deps: DependenciasCatalogo,
): Promise<ResultadoAdmin> {
  try {
    const id = validarUuid(categoriaId);
    if (!id.ok) return rechazoCatalogo("admin_no_encontrado");
    if (!actor.permisos.has("CATEGORIES:EDIT")) return sinPermiso();
    const validacion = validarCategoria(entrada);
    if (!validacion.ok) return { tipo: "campos", errores: validacion.errores };
    const respuesta = await deps.rpc("admin_catalog_update_category", {
      p_actor: actor.perfil.id,
      p_category_id: id.valor,
      p_name: validacion.datos.nombre,
      p_icon: validacion.datos.icono,
    });
    if (!respuesta.ok) return rechazoCatalogo(respuesta.codigo, respuesta.detalle);
    return { tipo: "ok", mensaje: MENSAJE_CATEGORIA_GUARDADA };
  } catch (falla) {
    deps.registrarError("admin.categorias.editar", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}

/** Sube (`UP`) o baja (`DOWN`) una categoría en el orden de la tienda. */
export async function moverCategoria(
  actor: ContextoAdmin,
  categoriaId: unknown,
  direccion: unknown,
  deps: DependenciasCatalogo,
): Promise<ResultadoAdmin> {
  try {
    const id = validarUuid(categoriaId);
    const sentido = validarDireccionMovimiento(direccion);
    if (!id.ok || !sentido.ok) return rechazoCatalogo("admin_no_encontrado");
    if (!actor.permisos.has("CATEGORIES:EDIT")) return sinPermiso();
    const respuesta = await deps.rpc("admin_catalog_move_category", {
      p_actor: actor.perfil.id,
      p_category_id: id.valor,
      p_direction: sentido.valor,
    });
    if (!respuesta.ok) return rechazoCatalogo(respuesta.codigo, respuesta.detalle);
    return { tipo: "ok", mensaje: MENSAJE_CATEGORIA_MOVIDA };
  } catch (falla) {
    deps.registrarError("admin.categorias.mover", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}

/** Deshabilitar o rehabilitar (Categorías -> Eliminar). La confirmación con la cantidad de productos la pide la pantalla. */
export async function cambiarEstadoCategoria(
  actor: ContextoAdmin,
  categoriaId: unknown,
  activa: unknown,
  deps: DependenciasCatalogo,
): Promise<ResultadoAdmin> {
  try {
    const id = validarUuid(categoriaId);
    if (!id.ok || typeof activa !== "boolean") return rechazoCatalogo("admin_no_encontrado");
    if (!actor.permisos.has("CATEGORIES:DELETE")) return sinPermiso();
    const respuesta = await deps.rpc("admin_catalog_set_category_active", {
      p_actor: actor.perfil.id,
      p_category_id: id.valor,
      p_active: activa,
    });
    if (!respuesta.ok) return rechazoCatalogo(respuesta.codigo, respuesta.detalle);
    return { tipo: "ok", mensaje: activa ? MENSAJE_CATEGORIA_REHABILITADA : MENSAJE_CATEGORIA_DESHABILITADA };
  } catch (falla) {
    deps.registrarError("admin.categorias.estado", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}

/** Eliminación definitiva: la base la rechaza si la categoría tiene productos. */
export async function eliminarCategoria(actor: ContextoAdmin, categoriaId: unknown, deps: DependenciasCatalogo): Promise<ResultadoAdmin> {
  try {
    const id = validarUuid(categoriaId);
    if (!id.ok) return rechazoCatalogo("admin_no_encontrado");
    if (!actor.permisos.has("CATEGORIES:DELETE")) return sinPermiso();
    const respuesta = await deps.rpc("admin_catalog_delete_category", { p_actor: actor.perfil.id, p_category_id: id.valor });
    if (!respuesta.ok) return rechazoCatalogo(respuesta.codigo, respuesta.detalle);
    return { tipo: "ok", mensaje: MENSAJE_CATEGORIA_ELIMINADA };
  } catch (falla) {
    deps.registrarError("admin.categorias.eliminar", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}
