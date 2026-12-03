"use client";

import { ajustarCantidad, CANTIDAD_MAXIMA, CANTIDAD_MINIMA } from "@/utils/cantidad";

type Props = {
  cantidad: number;
  onCambiar: (cantidad: number) => void;
  /** Nombre del producto: se usa en los nombres accesibles de los botones cuando hay varios selectores en la página. */
  producto?: string;
  className?: string;
};

const CLASE_BOTON =
  "flex h-10 w-10 items-center justify-center rounded-md border border-border bg-card text-lg font-bold disabled:cursor-not-allowed disabled:opacity-40";

/** Selector de cantidad (− / valor / +) de 1 a 99. Lo usan el detalle del producto y las líneas del carrito. */
export function SelectorCantidad({ cantidad, onCambiar, producto, className }: Props) {
  const sufijo = producto ? ` de ${producto}` : "";
  return (
    <div role="group" aria-label={producto ? `Cantidad de ${producto}` : "Cantidad"} className={`flex items-center gap-3 ${className ?? ""}`}>
      <button
        type="button"
        aria-label={`Disminuir cantidad${sufijo}`}
        disabled={cantidad <= CANTIDAD_MINIMA}
        onClick={() => onCambiar(ajustarCantidad(cantidad, -1))}
        className={CLASE_BOTON}
      >
        −
      </button>
      <output aria-live="polite" data-testid="cantidad" className="min-w-8 text-center text-lg font-semibold">
        {cantidad}
      </output>
      <button
        type="button"
        aria-label={`Aumentar cantidad${sufijo}`}
        disabled={cantidad >= CANTIDAD_MAXIMA}
        onClick={() => onCambiar(ajustarCantidad(cantidad, 1))}
        className={CLASE_BOTON}
      >
        +
      </button>
    </div>
  );
}
