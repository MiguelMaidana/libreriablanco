import { SECCIONES_PANEL, type SeccionPanel } from "@/lib/content/admin";
import type { AccionesRol, AccionesUsuario, ActorAdmin, CodigoPermiso, RolParaReglas, UsuarioAdmin } from "@/types/admin";
import { esSubconjunto, tienePermiso } from "@/utils/permisos";

/**
 * Reflejo en TypeScript de las reglas que aplica la base (funciones `admin_*`). Sirve SOLO para la interfaz (qué botones y
 * qué opciones se ofrecen) y para las pruebas: la autoridad es siempre SQL, que vuelve a evaluar todo con los permisos
 * vigentes al guardar.
 *
 * Regla de escalamiento (R11): quien no es superadministrador solo actúa sobre usuarios y roles cuyos permisos son un
 * subconjunto de los suyos (sobre la matriz completa) y nunca sobre su propio rol; el rol del sistema se evalúa antes del
 * subconjunto (con las 31 casillas marcadas no se es superadministrador).
 */

const NINGUNA_ACCION_ROL: AccionesRol = { editar: false, deshabilitar: false, rehabilitar: false };
const NINGUNA_ACCION_USUARIO: AccionesUsuario = {
  editar: false,
  cambiarRol: false,
  asignarTemporal: false,
  deshabilitar: false,
  rehabilitar: false,
};

/** ¿Un rol excede al actor? (el superadministrador no tiene este límite) */
function rolExcede(actor: ActorAdmin, rol: RolParaReglas): boolean {
  if (actor.esSuperadmin) return false;
  return rol.esSistema || !esSubconjunto(rol.permisos, actor.permisos);
}

/** Acciones que se ofrecen sobre un rol de la lista. */
export function accionesSobreRol(actor: ActorAdmin, rol: RolParaReglas): AccionesRol {
  if (rol.esSistema) return NINGUNA_ACCION_ROL;
  if (rol.id === actor.rolId) return NINGUNA_ACCION_ROL;
  if (rolExcede(actor, rol)) return NINGUNA_ACCION_ROL;
  return {
    editar: tienePermiso(actor.permisos, "USERS_ROLES", "EDIT"),
    deshabilitar: tienePermiso(actor.permisos, "USERS_ROLES", "DELETE") && rol.activo,
    rehabilitar: tienePermiso(actor.permisos, "USERS_ROLES", "DELETE") && !rol.activo,
  };
}

/** Acciones que se ofrecen sobre un usuario de la lista, según el rol que tiene. */
export function accionesSobreUsuario(
  actor: ActorAdmin,
  usuario: Pick<UsuarioAdmin, "id" | "activo">,
  rolDelUsuario: RolParaReglas,
): AccionesUsuario {
  if (rolExcede(actor, rolDelUsuario)) return NINGUNA_ACCION_USUARIO;
  const esUnoMismo = usuario.id === actor.id;
  const puedeEditar = tienePermiso(actor.permisos, "USERS_ROLES", "EDIT");
  const puedeEliminar = tienePermiso(actor.permisos, "USERS_ROLES", "DELETE");
  return {
    editar: puedeEditar,
    cambiarRol: puedeEditar && !esUnoMismo,
    asignarTemporal: puedeEditar && !esUnoMismo,
    deshabilitar: puedeEliminar && !esUnoMismo && usuario.activo,
    rehabilitar: puedeEliminar && !usuario.activo,
  };
}

/** Roles que el actor puede asignar a un usuario: activos y, si no es superadministrador, no excedidos (R11 punto 3). */
export function rolesAsignables<T extends RolParaReglas>(actor: ActorAdmin, roles: readonly T[]): T[] {
  return roles.filter((rol) => rol.activo && !rolExcede(actor, rol));
}

/**
 * Secciones del menú y del inicio (además de "Inicio", que ve cualquier persona con acceso): cada una según el permiso Ver
 * de su módulo (Pedidos y sus subáreas, Productos, Categorías, Usuarios y Roles).
 */
export function modulosVisibles(actor: ActorAdmin): SeccionPanel[] {
  return SECCIONES_PANEL.filter((seccion) => tienePermiso(actor.permisos, seccion.modulo, "VIEW"));
}

/** ¿Puede el actor marcar esta casilla de la matriz? Solo las que posee (el superadministrador, todas). */
export function puedeMarcar(actor: ActorAdmin, codigo: CodigoPermiso): boolean {
  return actor.esSuperadmin || actor.permisos.has(codigo);
}
