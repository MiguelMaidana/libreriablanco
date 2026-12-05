import type { Metadata } from "next";
import Link from "next/link";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { exigirAdmin } from "@/lib/auth/sesion";
import { MENSAJE_CONTRASENA_CAMBIADA, MENSAJE_SIN_SECCIONES } from "@/lib/content/admin";
import { modulosVisibles } from "@/utils/admin-reglas";
import { actorDeContexto } from "@/utils/admin-actor";

export const metadata: Metadata = { title: "Inicio" };

/** Inicio del panel: saluda y ofrece accesos solo a los módulos visibles (RF-10). */
export default async function PaginaInicioAdmin({ searchParams }: { searchParams: Promise<{ aviso?: string | string[] }> }) {
  const contexto = await exigirAdmin();
  const { aviso } = await searchParams;
  const secciones = modulosVisibles(actorDeContexto(contexto));

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      {aviso === "contrasena-cambiada" ? <AvisoAdmin tipo="exito">{MENSAJE_CONTRASENA_CAMBIADA}</AvisoAdmin> : null}
      <h1 className="font-heading text-2xl font-bold">Hola, {contexto.perfil.nombre}</h1>
      {secciones.length === 0 ? (
        <p className="text-muted-foreground">{MENSAJE_SIN_SECCIONES}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {secciones.map((seccion) => (
            <li key={seccion.clave}>
              <Link
                href={seccion.href}
                className="flex h-full flex-col gap-1 rounded-lg border border-border bg-card p-5 shadow-card hover:shadow-card-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span className="font-heading text-lg font-bold">{seccion.etiqueta}</span>
                <span className="text-muted-foreground">{seccion.descripcion}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
