"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { IconoCarrito } from "@/components/shared/Iconos";
import { almacenCarrito } from "@/lib/carrito/almacen";

type Props = {
  productoId: string;
  slug: string;
  nombre: string;
  precio: number;
  tieneVariantes: boolean;
  agregable: boolean;
};

const CLASE_BOTON =
  "flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground transition hover:opacity-90 active:scale-90 motion-reduce:transition-none motion-reduce:active:scale-100";
const MILISEGUNDOS_CONFIRMACION = 1200;

/**
 * Botón de la tarjeta. Sin variantes y disponible: agrega 1 unidad. Con variantes: botón "Elegir" (contorneado, distinto del
 * de agregar) que lleva al detalle para elegir la variante.
 * Sin disponibilidad: botón deshabilitado.
 */
export function BotonAgregarTarjeta({ productoId, slug, nombre, precio, tieneVariantes, agregable }: Props) {
  const [agregado, setAgregado] = useState(false);
  useEffect(() => {
    if (!agregado) return;
    const temporizador = setTimeout(() => setAgregado(false), MILISEGUNDOS_CONFIRMACION);
    return () => clearTimeout(temporizador);
  }, [agregado]);

  if (tieneVariantes) {
    return (
      <Link
        href={`/producto/${slug}`}
        aria-label={`Elegir opciones de ${nombre}`}
        title="Elegí la variante antes de agregarlo"
        className="flex h-10 items-center justify-center gap-1.5 rounded-md border border-primary bg-card px-3 text-sm font-semibold text-primary transition hover:bg-accent active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100"
      >
        <IconoCarrito className="h-4 w-4" />
        Elegir
      </Link>
    );
  }

  return (
    <button
      type="button"
      aria-label={`Agregar ${nombre} al carrito`}
      disabled={!agregable}
      onClick={() => {
        almacenCarrito().agregar({ productoId, varianteId: null, slug, nombre, variante: null, precio, cantidad: 1 });
        setAgregado(true);
      }}
      className={`${CLASE_BOTON} disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:opacity-40`}
    >
      {agregado ? <span aria-hidden="true" className="text-lg font-bold leading-none">✓</span> : <IconoCarrito />}
    </button>
  );
}
