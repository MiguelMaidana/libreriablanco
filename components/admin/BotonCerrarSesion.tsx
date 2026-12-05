import { cerrarSesionAction } from "@/app/admin/actions";

/** Cierre de sesión: formulario con Server Action (POST), siempre disponible. Botón táctil (alto mínimo de 44 px). */
export function BotonCerrarSesion() {
  return (
    <form action={cerrarSesionAction}>
      <button
        type="submit"
        className="min-h-11 rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        Cerrar sesión
      </button>
    </form>
  );
}
