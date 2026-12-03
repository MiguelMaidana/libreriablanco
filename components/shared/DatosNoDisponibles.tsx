import { TEXTO_SIN_DATOS } from "@/lib/content/marca";

/** Mensaje amigable cuando no se pueden leer los datos (sin detalles técnicos). */
export function DatosNoDisponibles({ href = "/" }: { href?: string }) {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="font-heading text-2xl font-bold text-foreground">{TEXTO_SIN_DATOS.titulo}</h1>
      <p className="text-muted-foreground">{TEXTO_SIN_DATOS.detalle}</p>
      <a
        href={href}
        className="rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground hover:opacity-90"
      >
        {TEXTO_SIN_DATOS.reintentar}
      </a>
    </section>
  );
}
