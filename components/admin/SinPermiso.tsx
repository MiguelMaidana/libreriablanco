import Link from "next/link";
import { MENSAJE_SIN_PERMISO } from "@/lib/content/admin";

/** Mensaje dentro del panel (HTTP 200, sin `forbidden()`) con un enlace al inicio. */
export function MensajePagina({ titulo, detalle }: { titulo: string; detalle?: string }) {
  return (
    <section className="flex max-w-xl flex-col gap-3">
      <h1 className="font-heading text-2xl font-bold">{titulo}</h1>
      {detalle ? <p className="text-muted-foreground">{detalle}</p> : null}
      <Link
        href="/admin"
        className="self-start rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        Volver al inicio
      </Link>
    </section>
  );
}

/** RF-11: entrar por URL a una sección sin permiso. */
export function SinPermiso() {
  return <MensajePagina titulo={MENSAJE_SIN_PERMISO} />;
}
