"use client";

import Link from "next/link";
import { useAvisoCarrito } from "@/lib/carrito/useCarrito";

/**
 * Aviso "<producto> agregado al carrito" con enlace "Ver carrito". La región `role="status"` está siempre presente
 * (los lectores de pantalla solo anuncian los cambios de una región que ya existía).
 */
export function AvisoCarrito() {
  const aviso = useAvisoCarrito();

  return (
    <div role="status" className={aviso ? "fixed inset-x-4 top-20 z-50 flex justify-center sm:inset-x-auto sm:right-6 sm:top-24" : "sr-only"}>
      {aviso ? (
        <p
          key={aviso.id}
          data-testid="aviso-carrito"
          className="animar-aviso flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border-l-4 border-primary bg-foreground px-4 py-3 text-base font-semibold text-background shadow-card-hover"
        >
          <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-sm text-primary-foreground">✓</span>
          <span>
            {aviso.nombre}
            {aviso.variante ? ` (${aviso.variante})` : ""} agregado al carrito
          </span>
          <Link href="/carrito" className="underline hover:no-underline">
            Ver carrito
          </Link>
        </p>
      ) : null}
    </div>
  );
}
