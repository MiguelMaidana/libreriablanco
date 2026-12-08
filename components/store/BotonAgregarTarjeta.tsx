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
 * Botón de la tarjeta. Sin variantes y disponible: agrega 1 unidad. Con variantes: lleva al detalle para elegir.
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
      <Link href={`/producto/${slug}`} aria-label={`Elegir opciones de ${nombre}`} className={CLASE_BOTON}>
        <IconoCarrito />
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
