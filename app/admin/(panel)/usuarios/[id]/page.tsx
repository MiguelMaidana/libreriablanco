import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccionesUsuario } from "@/components/admin/AccionesUsuario";
import { FormularioUsuario } from "@/components/admin/FormularioUsuario";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { listarRoles, obtenerUsuario } from "@/services/admin-datos";
import { actorDeContexto } from "@/utils/admin-actor";
import { accionesSobreUsuario, rolesAsignables } from "@/utils/admin-reglas";

export const metadata: Metadata = { title: "Usuario" };

export default async function PaginaUsuario({ params }: { params: Promise<{ id: string }> }) {
  const contexto = await exigirPermiso("USERS_ROLES", "VIEW");
  if (!contexto) return <SinPermiso />;
  const { id } = await params;
  const [resultadoUsuario, resultadoRoles] = await Promise.all([obtenerUsuario(id), listarRoles()]);
  if (!resultadoUsuario.ok || !resultadoRoles.ok) return <AvisoAdmin tipo="error">{MENSAJE_ERROR_GENERICO}</AvisoAdmin>;
  const usuario = resultadoUsuario.data;
  if (!usuario) notFound();

  const actor = actorDeContexto(contexto);
  const roles = resultadoRoles.data;
  const rol = roles.find((candidato) => candidato.id === usuario.rolId);
  const acciones = rol ? accionesSobreUsuario(actor, usuario, rol) : { editar: false, cambiarRol: false, asignarTemporal: false, deshabilitar: false, rehabilitar: false };
  const opcionesAsignables = rolesAsignables(actor, roles).filter((candidato) => candidato.activo || candidato.id === usuario.rolId).map((candidato) => ({ id: candidato.id, nombre: candidato.nombre }));
  const rolActual = roles.find((candidato) => candidato.id === usuario.rolId);
  const rolesEdicion = acciones.cambiarRol ? opcionesAsignables : rolActual ? [{ id: rolActual.id, nombre: rolActual.nombre }] : [];
  const rolParaAcciones = rol ?? { id: usuario.rolId, nombre: usuario.rolNombre, codigo: null, esSistema: false, activo: false, permisos: [], usuariosActivos: 0 };

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-heading text-2xl font-bold">{acciones.editar ? "Editar usuario" : "Usuario"}</h1>
      {acciones.editar ? (
        <FormularioUsuario modo="edicion" usuarioId={usuario.id} valorInicial={{ nombre: usuario.nombre, email: usuario.email, rolId: usuario.rolId }} roles={rolesEdicion} puedeCambiarRol={acciones.cambiarRol} />
      ) : (
        <dl className="grid max-w-xl gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-[8rem_1fr]">
          <dt className="font-semibold">Nombre</dt><dd>{usuario.nombre}</dd>
          <dt className="font-semibold">Email</dt><dd className="break-all">{usuario.email}</dd>
          <dt className="font-semibold">Rol</dt><dd>{usuario.rolNombre}</dd>
        </dl>
      )}
      <section className="flex flex-col gap-3" aria-label="Estado del usuario">
        <h2 className="font-heading text-lg font-bold">Estado</h2>
        <p>{usuario.activo ? "Activo" : "Deshabilitado"}{usuario.debeCambiarContrasena ? " · Debe cambiar su contraseña al ingresar" : ""}</p>
        <AccionesUsuario usuarioId={usuario.id} nombre={usuario.nombre} acciones={acciones} rolActivo={rolParaAcciones.activo} rolesActivos={opcionesAsignables.filter((opcion) => opcion.id !== usuario.rolId || rolParaAcciones.activo)} />
      </section>
    </div>
  );
}
