import type { Metadata } from "next";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { ResumenInicio } from "@/components/admin/ResumenInicio";
import { exigirAdmin } from "@/lib/auth/sesion";
import { MENSAJE_CONTRASENA_CAMBIADA } from "@/lib/content/admin";
import { contarCategoriasActivas, contarProductosActivos } from "@/services/admin-catalogo-datos";
import { contarRolesActivos, contarUsuariosActivos } from "@/services/admin-datos";
import { actorDeContexto } from "@/utils/admin-actor";
import { modulosVisibles } from "@/utils/admin-reglas";
import { puedeCrearProducto } from "@/utils/catalogo-admin-reglas";

export const metadata: Metadata = { title: "Inicio" };

/** Inicio del panel: saluda, muestra el rol y ofrece accesos con cifras solo de los módulos visibles (RF-10, RF-43). */
export default async function PaginaInicioAdmin({ searchParams }: { searchParams: Promise<{ aviso?: string | string[] }> }) {
  const contexto = await exigirAdmin();
  const { aviso } = await searchParams;
  const secciones = modulosVisibles(actorDeContexto(contexto));

  // Solo se consulta la cifra de lo que la persona puede ver.
  const contadores: Record<string, () => Promise<number | null>> = {
    productos: contarProductosActivos,
    categorias: contarCategoriasActivas,
    usuarios: contarUsuariosActivos,
    roles: contarRolesActivos,
  };
  const cifras: Record<string, number | null> = {};
  await Promise.all(
    secciones.map(async (seccion) => {
      cifras[seccion.clave] = await contadores[seccion.clave]();
    }),
  );

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      {aviso === "contrasena-cambiada" ? <AvisoAdmin tipo="exito">{MENSAJE_CONTRASENA_CAMBIADA}</AvisoAdmin> : null}
      <ResumenInicio
        nombre={contexto.perfil.nombre}
        rolNombre={contexto.rolNombre}
        esSuperadmin={contexto.esSuperadmin}
        secciones={secciones}
        cifras={cifras}
        puedeAgregarProducto={puedeCrearProducto(contexto.permisos)}
      />
    </div>
  );
}
