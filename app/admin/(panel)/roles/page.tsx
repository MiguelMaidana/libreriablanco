import type { Metadata } from "next";
import Link from "next/link";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { ListaRoles } from "@/components/admin/ListaRoles";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { MENSAJE_ERROR_GENERICO, MENSAJE_ROL_CREADO } from "@/lib/content/admin";
import { listarRoles } from "@/services/admin-datos";
import { actorDeContexto } from "@/utils/admin-actor";

export const metadata: Metadata = { title: "Roles" };

export default async function PaginaRoles({ searchParams }: { searchParams: Promise<{ aviso?: string | string[] }> }) {
  const contexto = await exigirPermiso("USERS_ROLES", "VIEW");
  if (!contexto) return <SinPermiso />;

  const { aviso } = await searchParams;
  const roles = await listarRoles();
  const puedeCrear = contexto.permisos.has("USERS_ROLES:CREATE");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold">Roles</h1>
        {puedeCrear ? (
          <Link
            href="/admin/roles/nuevo"
            className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Crear rol
          </Link>
        ) : null}
      </div>
      {aviso === "rol-creado" ? <AvisoAdmin tipo="exito">{MENSAJE_ROL_CREADO}</AvisoAdmin> : null}
      {roles.ok ? <ListaRoles roles={roles.data} actor={actorDeContexto(contexto)} /> : <AvisoAdmin tipo="error">{MENSAJE_ERROR_GENERICO}</AvisoAdmin>}
    </div>
  );
}
