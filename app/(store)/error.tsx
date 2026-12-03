"use client";

import { useEffect } from "react";
import { TEXTO_SIN_DATOS } from "@/lib/content/marca";

/** Red de seguridad para errores inesperados de render dentro del layout de la tienda. Registra solo el `digest`. */
export default function ErrorTienda({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(`[tienda.error] digest=${error.digest ?? "sin-digest"}`);
  }, [error.digest]);

  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="font-heading text-2xl font-bold">{TEXTO_SIN_DATOS.titulo}</h1>
      <p className="text-muted-foreground">{TEXTO_SIN_DATOS.detalle}</p>
      <button
        type="button"
        onClick={() => retry()}
        className="rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground hover:opacity-90"
      >
        {TEXTO_SIN_DATOS.reintentar}
      </button>
    </section>
  );
}
