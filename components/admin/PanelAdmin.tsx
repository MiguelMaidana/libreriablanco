import { BotonCerrarSesion } from "@/components/admin/BotonCerrarSesion";
import { MenuLateral } from "@/components/admin/MenuLateral";
import type { ContextoAdmin } from "@/types/admin";
import { modulosVisibles } from "@/utils/admin-reglas";
import { actorDeContexto } from "@/utils/admin-actor";

/**
 * Armazón del panel: menú lateral (colapsable en celular), encabezado con el nombre y "Cerrar sesión" siempre visibles y el
 * área de contenido. El menú se calcula en el servidor con las reglas de visibilidad.
 */
export function PanelAdmin({ contexto, children }: { contexto: ContextoAdmin; children: React.ReactNode }) {
  const secciones = modulosVisibles(actorDeContexto(contexto));
  const items = [{ clave: "inicio", etiqueta: "Inicio", href: "/admin" }, ...secciones.map(({ clave, etiqueta, href }) => ({ clave, etiqueta, href }))];

  return (
    <div className="min-h-screen md:grid md:grid-cols-[16rem_minmax(0,1fr)]">
      <MenuLateral items={items} />
      <div className="flex min-w-0 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-3 md:px-8">
          <p className="font-semibold">
            <span className="text-muted-foreground">Sesión de </span>
            <span data-testid="nombre-usuario">{contexto.perfil.nombre}</span>
          </p>
          <BotonCerrarSesion />
        </header>
        <main id="contenido" className="min-w-0 px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
