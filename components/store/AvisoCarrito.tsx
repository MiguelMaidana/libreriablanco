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
    <div role="status" className={aviso ? "fixed inset-x-4 bottom-4 z-40 flex justify-center sm:inset-x-auto sm:left-4" : "sr-only"}>
      {aviso ? (
        <p
          data-testid="aviso-carrito"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-foreground px-4 py-3 text-sm font-semibold text-background shadow-card-hover"
        >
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
