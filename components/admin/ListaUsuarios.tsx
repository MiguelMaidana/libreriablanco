import Link from "next/link";
import { CLASE_ACCION, CLASE_ACCIONES_FILA } from "@/components/admin/estilos-acciones";
import type { ActorAdmin, RolAdmin, UsuarioAdmin } from "@/types/admin";
import { accionesSobreUsuario } from "@/utils/admin-reglas";

function Estado({ activo }: { activo: boolean }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-sm font-semibold ${activo ? "bg-muted" : "bg-accent text-accent-foreground"}`}>
      {activo ? "Activo" : "Deshabilitado"}
    </span>
  );
}

/** Lista de usuarios: tabla desde `md:` y tarjetas apiladas en celular (sin tabla ancha). */
export function ListaUsuarios({ usuarios, roles, actor }: { usuarios: UsuarioAdmin[]; roles: RolAdmin[]; actor: ActorAdmin }) {
  if (usuarios.length === 0) return <p className="text-muted-foreground">Todavía no hay usuarios.</p>;

  const rolesPorId = new Map(roles.map((rol) => [rol.id, rol]));
  const filas = usuarios.map((usuario) => {
    const rol = rolesPorId.get(usuario.rolId);
    // Si no se pudo leer el rol, se trata como uno que excede: sin acciones.
    const acciones = rol
      ? accionesSobreUsuario(actor, usuario, rol)
      : { editar: false, cambiarRol: false, asignarTemporal: false, deshabilitar: false, rehabilitar: false };
    const hayAcciones = Object.values(acciones).some(Boolean);
    return { usuario, hayAcciones };
  });

  const enlace = (usuario: UsuarioAdmin, hayAcciones: boolean) => (
    <Link href={`/admin/usuarios/${usuario.id}`} className={CLASE_ACCION}>
      {hayAcciones ? "Editar" : "Ver"}
      <span className="sr-only"> a {usuario.nombre}</span>
    </Link>
  );

  return (
    <>
      <ul className="flex flex-col gap-3 md:hidden" aria-label="Usuarios">
        {filas.map(({ usuario, hayAcciones }) => (
          <li key={usuario.id} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 shadow-card" data-testid="fila-usuario">
            <div className="flex items-start justify-between gap-3">
              <p className="font-heading font-bold">{usuario.nombre}</p>
              <Estado activo={usuario.activo} />
            </div>
            <p className="break-all text-sm text-muted-foreground">{usuario.email}</p>
            <p className="text-sm">
              Rol: <span className="font-semibold">{usuario.rolNombre}</span>
            </p>
            <div className={CLASE_ACCIONES_FILA}>{enlace(usuario, hayAcciones)}</div>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">Usuarios</caption>
          <thead>
            <tr className="border-b border-border text-sm text-muted-foreground">
              <th scope="col" className="py-2 pr-4 font-semibold">Nombre</th>
              <th scope="col" className="py-2 pr-4 font-semibold">Email</th>
              <th scope="col" className="py-2 pr-4 font-semibold">Rol</th>
              <th scope="col" className="py-2 pr-4 font-semibold">Estado</th>
              <th scope="col" className="py-2 font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filas.map(({ usuario, hayAcciones }) => (
              <tr key={usuario.id} className="border-b border-border align-top" data-testid="fila-usuario">
                <th scope="row" className="py-3 pr-4 font-semibold">{usuario.nombre}</th>
                <td className="break-all py-3 pr-4">{usuario.email}</td>
                <td className="py-3 pr-4">{usuario.rolNombre}</td>
                <td className="py-3 pr-4"><Estado activo={usuario.activo} /></td>
                <td className="py-3">
                  <div className={CLASE_ACCIONES_FILA}>{enlace(usuario, hayAcciones)}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
