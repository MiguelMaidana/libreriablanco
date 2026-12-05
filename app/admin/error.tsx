"use client";

import { useEffect } from "react";
import { MENSAJE_ERROR_TRANSITORIO } from "@/lib/content/admin";

/**
 * Lo que ve la persona cuando no se pudo verificar su acceso por una falla transitoria (base o red) o cuando el panel no
 * tiene configuración. Mensaje amigable con "Reintentar"; sin detalle técnico (ya quedó en el log del servidor) y SIN
 * cerrar la sesión.
 */
export default function ErrorAdmin({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(`[admin.error] digest=${error.digest ?? "sin-digest"}`);
  }, [error.digest]);

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <h1 className="font-heading text-2xl font-bold">No pudimos cargar el panel</h1>
      <p role="alert" className="text-muted-foreground">
        {MENSAJE_ERROR_TRANSITORIO}
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        Reintentar
      </button>
    </main>
  );
}
