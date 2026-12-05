import type { ActorAdmin, CodigoPermiso, ContextoAdmin } from "@/types/admin";

/** El actor sobre el que se evalúan las reglas de interfaz, a partir del contexto verificado en el servidor. */
export function actorDeContexto(contexto: ContextoAdmin): ActorAdmin {
  return {
    id: contexto.perfil.id,
    rolId: contexto.perfil.rolId,
    esSuperadmin: contexto.esSuperadmin,
    permisos: contexto.permisos,
  };
}

/** Versión serializable del actor para pasar a un Client Component (los `Set` no viajan). */
export type ActorSerializable = { id: string; rolId: string; esSuperadmin: boolean; permisos: CodigoPermiso[] };

export function serializarActor(actor: ActorAdmin): ActorSerializable {
  return { id: actor.id, rolId: actor.rolId, esSuperadmin: actor.esSuperadmin, permisos: [...actor.permisos].sort() };
}

export function actorDesdeSerializable(actor: ActorSerializable): ActorAdmin {
  return { id: actor.id, rolId: actor.rolId, esSuperadmin: actor.esSuperadmin, permisos: new Set(actor.permisos) };
}
