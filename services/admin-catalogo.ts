import { MENSAJE_ERROR_GENERICO, mensajeErrorAdmin } from "@/lib/content/admin";
import {
  AVISO_CATEGORIA_DESHABILITADA,
  CAMPO_DE_ERROR_CATALOGO,
  MENSAJE_PRECIOS_GUARDADOS,
  MENSAJE_PRODUCTO_CREADO,
  MENSAJE_PRODUCTO_DESHABILITADO,
  MENSAJE_PRODUCTO_ELIMINADO,
  MENSAJE_PRODUCTO_GUARDADO,
  MENSAJE_PRODUCTO_REHABILITADO,
  textoAvisoPerdida,
} from "@/lib/content/catalogo-admin";
import { validarPrecios, validarProducto } from "@/lib/validations/catalogo-admin";
import { validarUuid } from "@/lib/validations/campos";
import type { CodigoErrorAdmin, CodigoErrorCatalogo, ContextoAdmin, LlamadaRpc, ResultadoAdmin } from "@/types/admin";

/**
 * Gestión de productos del panel, pura y con dependencias inyectadas. La autoridad de las reglas (permisos por campo,
 * precio y costo, categoría activa, pedidos) es la base: acá se valida la entrada, se llama a `admin_catalog_*` y se
 * traducen los códigos a mensajes. El actor viene de `exigirAdminAccion`; la base vuelve a leer sus permisos.
 */

export type DependenciasCatalogo = {
  rpc: LlamadaRpc;
  registrarError: (contexto: string, error: unknown) => void;
};

export type MarcaRapida = "disponible" | "publicado" | "destacado" | "novedad";

const COLUMNA_DE_MARCA: Record<MarcaRapida, string> = {
  disponible: "is_available",
  publicado: "is_published",
  destacado: "is_featured",
  novedad: "is_new",
};

function esMarca(valor: unknown): valor is MarcaRapida {
  return typeof valor === "string" && Object.prototype.hasOwnProperty.call(COLUMNA_DE_MARCA, valor);
}

function sinPermiso(): ResultadoAdmin {
  return { tipo: "error", mensaje: mensajeErrorAdmin("admin_sin_permiso"), codigo: "admin_sin_permiso" };
}

/** Pérdida por unidad que informa la base en el `DETAIL` del error (un número; `null` si no se puede leer). */
function leerPerdida(detalle: string | undefined): number | null {
  if (detalle === undefined) return null;
  const numero = Number(detalle.trim());
  return Number.isFinite(numero) && numero > 0 ? numero : null;
}

/** Traduce el código de la base: error de campo si tiene campo, aviso de pérdida o error general. */
export function rechazoCatalogo(codigo: CodigoErrorAdmin, detalle?: string): ResultadoAdmin {
  if (codigo === "catalogo_precio_bajo_costo") {
    const perdida = leerPerdida(detalle);
    if (perdida !== null) return { tipo: "confirmar", mensaje: textoAvisoPerdida(perdida), perdida };
  }
  const campo = CAMPO_DE_ERROR_CATALOGO[codigo as CodigoErrorCatalogo];
  if (campo) return { tipo: "campos", errores: { [campo]: mensajeErrorAdmin(codigo) } };
  if (codigo === "desconocido") return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  return { tipo: "error", mensaje: mensajeErrorAdmin(codigo), codigo };
}

export async function crearProducto(actor: ContextoAdmin, entrada: unknown, deps: DependenciasCatalogo): Promise<ResultadoAdmin> {
  try {
    if (!actor.permisos.has("PRODUCTS:CREATE") || !actor.permisos.has("PRICES:CREATE")) return sinPermiso();
    const validacion = validarProducto(entrada, { modo: "crear" });
    if (!validacion.ok) return { tipo: "campos", errores: validacion.errores };
    const { sql, confirmarPerdida } = validacion.datos;
    const respuesta = await deps.rpc("admin_catalog_create_product", {
      p_actor: actor.perfil.id,
      p_data: sql.data,
      p_attribute: sql.atributo,
      p_variants: sql.variantes,
      p_photos: sql.fotos,
      p_confirm_loss: confirmarPerdida,
    });
    if (!respuesta.ok) return rechazoCatalogo(respuesta.codigo, respuesta.detalle);
    return { tipo: "ok", mensaje: MENSAJE_PRODUCTO_CREADO };
  } catch (falla) {
    deps.registrarError("admin.catalogo.crear", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}

export async function editarProducto(
  actor: ContextoAdmin,
  productoId: unknown,
  entrada: unknown,
  deps: DependenciasCatalogo,
): Promise<ResultadoAdmin> {
  try {
    const id = validarUuid(productoId);
    if (!id.ok) return rechazoCatalogo("admin_no_encontrado");
    if (!actor.permisos.has("PRODUCTS:EDIT")) return sinPermiso();
    const validacion = validarProducto(entrada, { modo: "editar" });
    if (!validacion.ok) return { tipo: "campos", errores: validacion.errores };
    const { sql, confirmarPerdida } = validacion.datos;
    const respuesta = await deps.rpc("admin_catalog_update_product", {
      p_actor: actor.perfil.id,
      p_product_id: id.valor,
      p_data: sql.data,
      p_attribute: sql.atributo,
      p_variants: sql.variantes,
      p_photos: sql.fotos,
      p_confirm_loss: confirmarPerdida,
    });
    if (!respuesta.ok) return rechazoCatalogo(respuesta.codigo, respuesta.detalle);
    return { tipo: "ok", mensaje: MENSAJE_PRODUCTO_GUARDADO };
  } catch (falla) {
    deps.registrarError("admin.catalogo.editar", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}

/** Disponible, publicado, destacado o novedad desde la lista. Publicar con la categoría deshabilitada avisa (D-17). */
export async function cambiarMarcaProducto(
  actor: ContextoAdmin,
  productoId: unknown,
  marca: unknown,
  valor: unknown,
  deps: DependenciasCatalogo,
): Promise<ResultadoAdmin> {
  try {
    const id = validarUuid(productoId);
    if (!id.ok || !esMarca(marca) || typeof valor !== "boolean") return rechazoCatalogo("admin_no_encontrado");
    if (!actor.permisos.has("PRODUCTS:EDIT")) return sinPermiso();
    const respuesta = await deps.rpc("admin_catalog_set_product_flags", {
      p_actor: actor.perfil.id,
      p_product_id: id.valor,
      p_flags: { [COLUMNA_DE_MARCA[marca]]: valor },
    });
    if (!respuesta.ok) return rechazoCatalogo(respuesta.codigo, respuesta.detalle);
    const categoriaActiva = respuesta.data !== false;
    if (marca === "publicado" && valor && !categoriaActiva) {
      return { tipo: "ok", mensaje: MENSAJE_PRODUCTO_GUARDADO, aviso: AVISO_CATEGORIA_DESHABILITADA };
    }
    return { tipo: "ok", mensaje: MENSAJE_PRODUCTO_GUARDADO };
  } catch (falla) {
    deps.registrarError("admin.catalogo.marca", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}

/** Precio y oferta desde el diálogo de la lista (Precios -> Editar; la base lo exige). */
export async function cambiarPrecios(
  actor: ContextoAdmin,
  productoId: unknown,
  entrada: unknown,
  deps: DependenciasCatalogo,
): Promise<ResultadoAdmin> {
  try {
    const id = validarUuid(productoId);
    if (!id.ok) return rechazoCatalogo("admin_no_encontrado");
    if (!actor.permisos.has("PRICES:EDIT")) return sinPermiso();
    const validacion = validarPrecios(entrada);
    if (!validacion.ok) return { tipo: "campos", errores: validacion.errores };
    const { precio, oferta, confirmarPerdida } = validacion.datos;
    const respuesta = await deps.rpc("admin_catalog_change_prices", {
      p_actor: actor.perfil.id,
      p_product_id: id.valor,
      p_data: { price: precio, promo_price: oferta },
      p_confirm_loss: confirmarPerdida,
    });
    if (!respuesta.ok) return rechazoCatalogo(respuesta.codigo, respuesta.detalle);
    return { tipo: "ok", mensaje: MENSAJE_PRECIOS_GUARDADOS };
  } catch (falla) {
    deps.registrarError("admin.catalogo.precios", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}

/** Deshabilitar o rehabilitar (Productos -> Eliminar). Rehabilitar con la categoría deshabilitada avisa (D-17). */
export async function cambiarEstadoProducto(
  actor: ContextoAdmin,
  productoId: unknown,
  activo: unknown,
  deps: DependenciasCatalogo,
): Promise<ResultadoAdmin> {
  try {
    const id = validarUuid(productoId);
    if (!id.ok || typeof activo !== "boolean") return rechazoCatalogo("admin_no_encontrado");
    if (!actor.permisos.has("PRODUCTS:DELETE")) return sinPermiso();
    const respuesta = await deps.rpc("admin_catalog_set_product_active", {
      p_actor: actor.perfil.id,
      p_product_id: id.valor,
      p_active: activo,
    });
    if (!respuesta.ok) return rechazoCatalogo(respuesta.codigo, respuesta.detalle);
    if (!activo) return { tipo: "ok", mensaje: MENSAJE_PRODUCTO_DESHABILITADO };
    const categoriaActiva = respuesta.data !== false;
    return categoriaActiva
      ? { tipo: "ok", mensaje: MENSAJE_PRODUCTO_REHABILITADO }
      : { tipo: "ok", mensaje: MENSAJE_PRODUCTO_REHABILITADO, aviso: AVISO_CATEGORIA_DESHABILITADA };
  } catch (falla) {
    deps.registrarError("admin.catalogo.estado", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}

/** Eliminación definitiva: la base la rechaza si el producto tuvo pedidos. */
export async function eliminarProducto(actor: ContextoAdmin, productoId: unknown, deps: DependenciasCatalogo): Promise<ResultadoAdmin> {
  try {
    const id = validarUuid(productoId);
    if (!id.ok) return rechazoCatalogo("admin_no_encontrado");
    if (!actor.permisos.has("PRODUCTS:DELETE")) return sinPermiso();
    const respuesta = await deps.rpc("admin_catalog_delete_product", { p_actor: actor.perfil.id, p_product_id: id.valor });
    if (!respuesta.ok) return rechazoCatalogo(respuesta.codigo, respuesta.detalle);
    return { tipo: "ok", mensaje: MENSAJE_PRODUCTO_ELIMINADO };
  } catch (falla) {
    deps.registrarError("admin.catalogo.eliminar", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}
