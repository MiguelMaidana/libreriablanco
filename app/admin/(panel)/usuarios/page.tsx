import type { Metadata } from "next";
import Link from "next/link";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { ListaUsuarios } from "@/components/admin/ListaUsuarios";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { listarRoles, listarUsuarios } from "@/services/admin-datos";
import { actorDeContexto } from "@/utils/admin-actor";

export const metadata: Metadata = { title: "Usuarios" };

export default async function PaginaUsuarios({ searchParams }: { searchParams: Promise<{ aviso?: string | string[] }> }) {
  const contexto = await exigirPermiso("USERS_ROLES", "VIEW");
  if (!contexto) return <SinPermiso />;

  const [usuarios, roles] = await Promise.all([listarUsuarios(), listarRoles()]);
  const { aviso } = await searchParams;
  const puedeCrear = contexto.permisos.has("USERS_ROLES:CREATE");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold">Usuarios</h1>
        {puedeCrear ? (
          <Link href="/admin/usuarios/nuevo" className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            Crear usuario
          </Link>
        ) : null}
      </div>
      {aviso === "usuario-creado" ? <AvisoAdmin tipo="exito">Usuario creado. Pasale la contraseña temporal por fuera del sistema.</AvisoAdmin> : null}
      {!usuarios.ok || !roles.ok ? <AvisoAdmin tipo="error">{MENSAJE_ERROR_GENERICO}</AvisoAdmin> : <ListaUsuarios usuarios={usuarios.data} roles={roles.data} actor={actorDeContexto(contexto)} />}
    </div>
  );
}
