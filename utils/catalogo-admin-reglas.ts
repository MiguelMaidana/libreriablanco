import type { CodigoPermiso } from "@/types/admin";
import type { CategoriaAdmin, FilaProducto } from "@/types/catalogo-admin";

/**
 * Reglas de interfaz del catálogo: qué acciones se ofrecen según los permisos y el estado. Reflejo de las reglas de la base
 * (funciones `admin_catalog_*`), solo para UX: la autoridad es siempre SQL, que vuelve a evaluar todo.
 */

type Permisos = ReadonlySet<CodigoPermiso>;

export type AccionesProducto = {
  editar: boolean;
  alternarDisponible: boolean;
  /** Con variantes, la disponibilidad rápida no aplica: se ofrece elegir las variantes desde la edición. */
  elegirVariantes: boolean;
  alternarPublicado: boolean;
  alternarDestacado: boolean;
  cambiarPrecio: boolean;
  deshabilitar: boolean;
  rehabilitar: boolean;
  eliminar: boolean;
  /** D-17: la categoría está deshabilitada, así que aunque se publique no se verá en la tienda. */
  avisoCategoria: boolean;
};

export function accionesSobreProducto(permisos: Permisos, producto: Pick<FilaProducto, "activo" | "tieneVariantes" | "categoriaActiva">): AccionesProducto {
  const puedeEditar = permisos.has("PRODUCTS:EDIT");
  const puedeEliminar = permisos.has("PRODUCTS:DELETE");
  return {
    editar: puedeEditar,
    alternarDisponible: puedeEditar && !producto.tieneVariantes,
    elegirVariantes: puedeEditar && producto.tieneVariantes,
    alternarPublicado: puedeEditar,
    alternarDestacado: puedeEditar,
    cambiarPrecio: permisos.has("PRICES:EDIT"),
    deshabilitar: puedeEliminar && producto.activo,
    rehabilitar: puedeEliminar && !producto.activo,
    eliminar: puedeEliminar,
    avisoCategoria: !producto.categoriaActiva,
  };
}

export type AccionesCategoria = {
  editar: boolean;
  mover: boolean;
  deshabilitar: boolean;
  rehabilitar: boolean;
  eliminar: boolean;
};

export function accionesSobreCategoria(permisos: Permisos, categoria: Pick<CategoriaAdmin, "activa">): AccionesCategoria {
  const puedeEditar = permisos.has("CATEGORIES:EDIT");
  const puedeEliminar = permisos.has("CATEGORIES:DELETE");
  return {
    editar: puedeEditar,
    mover: puedeEditar,
    deshabilitar: puedeEliminar && categoria.activa,
    rehabilitar: puedeEliminar && !categoria.activa,
    eliminar: puedeEliminar,
  };
}

/** ¿Puede cargar fotos, usar la planilla o crear productos? Alta exige Productos y Precios -> Crear (D-07). */
export function puedeCrearProducto(permisos: Permisos): boolean {
  return permisos.has("PRODUCTS:CREATE") && permisos.has("PRICES:CREATE");
}

export function puedeUsarPlanilla(permisos: Permisos): boolean {
  return permisos.has("PRODUCTS:CREATE") || permisos.has("PRODUCTS:EDIT");
}

export function puedeSubirFotos(permisos: Permisos): boolean {
  return permisos.has("PRODUCTS:CREATE") || permisos.has("PRODUCTS:EDIT");
}

/** Qué ve y puede cambiar de precios quien edita un producto. */
export function permisosDePrecio(permisos: Permisos): { verCostos: boolean; editarPrecios: boolean } {
  return { verCostos: permisos.has("PRICES:VIEW"), editarPrecios: permisos.has("PRICES:EDIT") };
}
