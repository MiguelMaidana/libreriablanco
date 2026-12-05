import Link from "next/link";
import { AccionesRol } from "@/components/admin/AccionesRol";
import type { ActorAdmin, RolAdmin } from "@/types/admin";
import { accionesSobreRol } from "@/utils/admin-reglas";

function Estado({ activo }: { activo: boolean }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-sm font-semibold ${activo ? "bg-muted" : "bg-accent text-accent-foreground"}`}>
      {activo ? "Activo" : "Deshabilitado"}
    </span>
  );
}

/** Lista de roles: tabla desde `md:` y tarjetas apiladas en celular (sin tabla ancha). */
export function ListaRoles({ roles, actor }: { roles: RolAdmin[]; actor: ActorAdmin }) {
  if (roles.length === 0) return <p className="text-muted-foreground">Todavía no hay roles.</p>;

  const filas = roles.map((rol) => ({ rol, acciones: accionesSobreRol(actor, rol) }));
  const enlace = (rol: RolAdmin, puedeEditar: boolean) => (
    <Link
      href={`/admin/roles/${rol.id}`}
      className="font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {puedeEditar ? "Editar" : "Ver"}
      <span className="sr-only"> el rol {rol.nombre}</span>
    </Link>
  );

  return (
    <>
      <ul className="flex flex-col gap-3 md:hidden" aria-label="Roles">
        {filas.map(({ rol, acciones }) => (
          <li key={rol.id} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-card" data-testid="fila-rol">
            <div className="flex items-start justify-between gap-3">
              <p className="font-heading font-bold">{rol.nombre}</p>
              <Estado activo={rol.activo} />
            </div>
            <p className="text-sm text-muted-foreground">
              Usuarios activos: <span className="font-semibold text-foreground">{rol.usuariosActivos}</span>
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {enlace(rol, acciones.editar)}
              <AccionesRol rolId={rol.id} nombre={rol.nombre} acciones={acciones} />
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">Roles</caption>
          <thead>
            <tr className="border-b border-border text-sm text-muted-foreground">
              <th scope="col" className="py-2 pr-4 font-semibold">Nombre</th>
              <th scope="col" className="py-2 pr-4 font-semibold">Usuarios activos</th>
              <th scope="col" className="py-2 pr-4 font-semibold">Estado</th>
              <th scope="col" className="py-2 font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filas.map(({ rol, acciones }) => (
              <tr key={rol.id} className="border-b border-border align-top" data-testid="fila-rol">
                <th scope="row" className="py-3 pr-4 font-semibold">{rol.nombre}</th>
                <td className="py-3 pr-4">{rol.usuariosActivos}</td>
                <td className="py-3 pr-4"><Estado activo={rol.activo} /></td>
                <td className="py-3">
                  <div className="flex flex-wrap items-start gap-3">
                    {enlace(rol, acciones.editar)}
                    <AccionesRol rolId={rol.id} nombre={rol.nombre} acciones={acciones} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
