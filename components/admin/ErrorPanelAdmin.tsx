import { MENSAJE_ERROR_TRANSITORIO } from "@/lib/content/admin";

/**
 * Mensaje amigable del panel cuando no se pudo verificar el acceso (falla transitoria o sin configuración de Supabase).
 * Se RENDERIZA desde el armazón del panel en vez de lanzar el error: lanzarlo hace que Next responda HTTP 500.
 * Sin detalle técnico (ya quedó en el log del servidor) y sin cerrar la sesión.
 */
export function ErrorPanelAdmin() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <h1 className="font-heading text-2xl font-bold">No pudimos cargar el panel</h1>
      <p role="alert" className="text-muted-foreground">
        {MENSAJE_ERROR_TRANSITORIO}
      </p>
      <a
        href="/admin"
        className="rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        Reintentar
      </a>
    </main>
  );
}
