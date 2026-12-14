import type { AccionPermiso, CodigoPermiso, ModuloPermiso } from "@/types/admin";

/** Módulos de la matriz, en el orden en que se muestran. */
export const MODULOS: readonly ModuloPermiso[] = [
  "PRODUCTS",
  "PRICES",
  "CATEGORIES",
  "ORDERS",
  "CUSTOMERS",
  "SETTINGS",
  "USERS_ROLES",
  "INVOICES",
  "COMPLAINTS",
];

/** Acciones de la matriz, en el orden en que se muestran. */
export const ACCIONES: readonly AccionPermiso[] = ["VIEW", "CREATE", "EDIT", "DELETE", "REFUND"];

export function codigoPermiso(modulo: ModuloPermiso, accion: AccionPermiso): CodigoPermiso {
  return `${modulo}:${accion}`;
}

/** Las celdas válidas de la matriz: 24 de módulos generales, 5 de Pedidos y dos de Facturación y dos del libro. */
export const TODOS_LOS_PERMISOS: readonly CodigoPermiso[] = MODULOS.flatMap((modulo) =>
  (modulo === "COMPLAINTS" ? (["VIEW","EDIT"] as const) : modulo === "INVOICES" ? (["VIEW", "CREATE"] as const) : modulo === "ORDERS" ? ACCIONES : (["VIEW", "CREATE", "EDIT", "DELETE"] as const)).map((accion) => codigoPermiso(modulo, accion)),
);

/** Todos los permisos conocidos, incluidos Ver y Emitir de Facturación. */
export const PERMISOS_SUPERADMIN: ReadonlySet<CodigoPermiso> = new Set(TODOS_LOS_PERMISOS);

export function esCodigoPermiso(valor: unknown): valor is CodigoPermiso {
  return typeof valor === "string" && (TODOS_LOS_PERMISOS as readonly string[]).includes(valor);
}

/**
 * Normaliza un conjunto de permisos: descarta lo que no es del catálogo y, si hay Crear, Editar o Eliminar sobre un
 * módulo, agrega también Ver de ese módulo (RF-14).
 */
export function normalizarPermisos(permisos: Iterable<unknown>): Set<CodigoPermiso> {
  const resultado = new Set<CodigoPermiso>();
  for (const permiso of permisos) {
    if (!esCodigoPermiso(permiso)) continue;
    resultado.add(permiso);
    const [modulo, accion] = permiso.split(":") as [ModuloPermiso, AccionPermiso];
    if (accion !== "VIEW") resultado.add(codigoPermiso(modulo, "VIEW"));
  }
  return resultado;
}

/**
 * ¿Todo lo de `a` está en `b`? Se evalúa sobre la matriz completa.
 * Un conjunto vacío es subconjunto de cualquiera y uno igual también lo es.
 */
export function esSubconjunto(a: Iterable<string>, b: ReadonlySet<string> | Iterable<string>): boolean {
  const referencia: ReadonlySet<string> = b instanceof Set ? b : new Set(b);
  for (const permiso of a) {
    if (!referencia.has(permiso)) return false;
  }
  return true;
}

export function tienePermiso(permisos: ReadonlySet<string>, modulo: ModuloPermiso, accion: AccionPermiso): boolean {
  return permisos.has(codigoPermiso(modulo, accion));
}
