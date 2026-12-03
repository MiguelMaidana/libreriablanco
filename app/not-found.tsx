import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { EstructuraTienda } from "@/components/store/EstructuraTienda";

export const metadata: Metadata = { title: "Página no encontrada" };

/**
 * 404 global con la estructura de la tienda. `app/not-found.tsx` está fuera del grupo `(store)` y no hereda su layout.
 * `await connection()` primero: el 404 raíz se prerenderiza en el build y, sin esto, quedaría horneado con la
 * configuración vacía (la lectura de cookies captura la señal de "uso dinámico").
 */
export default async function NoEncontrada() {
  await connection();
  return (
    <EstructuraTienda>
      <section className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
        <h1 className="font-heading text-3xl font-bold">Página no encontrada</h1>
        <p className="text-muted-foreground">La página que buscás no existe o cambió de lugar.</p>
        <Link href="/tienda" className="rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground hover:opacity-90">
          Ir a la tienda
        </Link>
      </section>
    </EstructuraTienda>
  );
}
