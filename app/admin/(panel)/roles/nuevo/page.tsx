import type { Metadata } from "next";
import { FormularioRol } from "@/components/admin/FormularioRol";
import { SinPermiso } from "@/components/admin/SinPermiso";
import { exigirPermiso } from "@/lib/auth/sesion";
import { actorDeContexto, serializarActor } from "@/utils/admin-actor";

export const metadata: Metadata = { title: "Crear rol" };

export default async function PaginaRolNuevo() {
  const contexto = await exigirPermiso("USERS_ROLES", "CREATE");
  if (!contexto) return <SinPermiso />;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-heading text-2xl font-bold">Crear rol</h1>
      <FormularioRol modo="crear" valorInicial={{ nombre: "", permisos: [] }} actor={serializarActor(actorDeContexto(contexto))} />
    </div>
  );
}
