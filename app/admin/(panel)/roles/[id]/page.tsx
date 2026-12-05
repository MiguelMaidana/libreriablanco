import type { Metadata } from "next";
import { AccionesRol } from "@/components/admin/AccionesRol";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { FormularioRol } from "@/components/admin/FormularioRol";
import { MensajePagina, SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { obtenerRol } from "@/services/admin-datos";
import { esUuid } from "@/utils/texto";
import { actorDeContexto, serializarActor } from "@/utils/admin-actor";
import { accionesSobreRol } from "@/utils/admin-reglas";

export const metadata: Metadata = { title: "Rol" };

/**
 * Detalle de un rol. La matriz es de solo lectura para el Superadministrador y para los roles que exceden al actor o son el
 * propio; editable en el resto.
 */
export default async function PaginaRol({ params }: { params: Promise<{ id: string }> }) {
  const contexto = await exigirPermiso("USERS_ROLES", "VIEW");
  if (!contexto) return <SinPermiso />;

  const { id } = await params;
  const resultado = esUuid(id) ? await obtenerRol(id) : { ok: true as const, data: null };
  if (!resultado.ok) return <AvisoAdmin tipo="error">{MENSAJE_ERROR_GENERICO}</AvisoAdmin>;
  if (!resultado.data) return <MensajePagina titulo="No encontramos ese rol" detalle="Puede que ya no exista." />;

  const rol = resultado.data;
  const actor = actorDeContexto(contexto);
  const acciones = accionesSobreRol(actor, rol);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold">{rol.nombre}</h1>
        <p className="font-semibold">{rol.activo ? "Activo" : "Deshabilitado"}</p>
      </div>
      {rol.esSistema ? <p className="text-muted-foreground">El rol Superadministrador tiene todos los permisos y no se puede modificar ni deshabilitar.</p> : null}
      {!rol.esSistema && !acciones.editar ? (
        <p className="text-muted-foreground">Podés ver este rol, pero no modificarlo.</p>
      ) : null}
      <FormularioRol
        key={`${rol.id}-${rol.nombre}-${rol.permisos.join(",")}`}
        modo="editar"
        rolId={rol.id}
        valorInicial={{ nombre: rol.nombre, permisos: rol.permisos }}
        actor={serializarActor(actor)}
        soloLectura={!acciones.editar}
      />
      <section aria-labelledby="estado-rol" className="flex flex-col gap-2">
        <h2 id="estado-rol" className="sr-only">
          Estado del rol
        </h2>
        <p className="text-sm text-muted-foreground">Usuarios activos con este rol: {rol.usuariosActivos}</p>
        <AccionesRol rolId={rol.id} nombre={rol.nombre} acciones={acciones} />
      </section>
    </div>
  );
}
