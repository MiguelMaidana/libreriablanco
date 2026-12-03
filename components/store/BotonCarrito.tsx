"use client";

import Link from "next/link";
import { IconoCarrito } from "@/components/shared/Iconos";
import { useCarrito } from "@/lib/carrito/useCarrito";
import { textoUnidades } from "@/utils/formato";

/** Carrito del encabezado: enlace a `/carrito` con contador por unidades (solo si hay unidades, y después de hidratar). */
export function BotonCarrito() {
  const carrito = useCarrito();
  const unidades = carrito.cargado ? carrito.unidades : 0;

  return (
    <Link
      href="/carrito"
      aria-label={unidades > 0 ? `Carrito, ${textoUnidades(unidades)}` : "Carrito, vacío"}
      className="relative flex h-10 w-10 items-center justify-center rounded-lg text-foreground hover:bg-secondary"
    >
      <IconoCarrito />
      {unidades > 0 ? (
        <span
          data-testid="contador-carrito"
          aria-hidden="true"
          className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-bold text-primary-foreground"
        >
          {unidades}
        </span>
      ) : null}
    </Link>
  );
}
