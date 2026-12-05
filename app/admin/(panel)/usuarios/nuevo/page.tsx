import type { Metadata } from "next";
import { FormularioUsuario } from "@/components/admin/FormularioUsuario";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { listarRoles } from "@/services/admin-datos";
import { actorDeContexto } from "@/utils/admin-actor";
import { rolesAsignables } from "@/utils/admin-reglas";

export const metadata: Metadata = { title: "Crear usuario" };

export default async function PaginaUsuarioNuevo() {
  const contexto = await exigirPermiso("USERS_ROLES", "CREATE");
  if (!contexto) return <SinPermiso />;

  const resultado = await listarRoles();
  if (!resultado.ok) return <p role="alert">{MENSAJE_ERROR_GENERICO}</p>;
  const actor = actorDeContexto(contexto);
  const roles = rolesAsignables(actor, resultado.data).filter((rol) => rol.activo).map((rol) => ({ id: rol.id, nombre: rol.nombre }));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-heading text-2xl font-bold">Crear usuario</h1>
      {roles.length === 0 ? <p role="status">No hay roles activos que puedas asignar.</p> : (
        <FormularioUsuario modo="alta" valorInicial={{ nombre: "", email: "", rolId: roles[0].id }} roles={roles} />
      )}
    </div>
  );
}
