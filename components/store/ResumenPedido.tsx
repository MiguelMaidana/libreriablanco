"use client";

import { PrecioNeto } from "@/components/store/PrecioNeto";
import { useNetos } from "@/lib/carrito/useNetos";
import type { LineaCarrito } from "@/types/pedidos";
import { subtotalLinea, totalCarrito } from "@/utils/carrito";
import { formatearPrecio } from "@/utils/formato";

/** Resumen del pedido en solo lectura (lo usa el checkout): líneas, total y aviso de retiro. */
export function ResumenPedido({ lineas }: { lineas: readonly LineaCarrito[] }) {
  const neto=useNetos(lineas);
  return (
    <section aria-labelledby="titulo-resumen" className="rounded-lg border border-border bg-card p-4 shadow-card">
      <h2 id="titulo-resumen" className="font-heading text-lg font-bold">
        Resumen del pedido
      </h2>
      <ul className="mt-3 divide-y divide-border">
        {lineas.map((linea) => (
          <li key={`${linea.productoId}:${linea.varianteId ?? ""}`} data-testid="linea-resumen" className="flex justify-between gap-3 py-2 text-sm">
            <div>
              <p className="font-semibold">{linea.nombre}</p>
              {linea.variante ? <p className="text-muted-foreground">{linea.variante}</p> : null}
              <p className="text-muted-foreground">
                {linea.cantidad} × {formatearPrecio(linea.precio)}<PrecioNeto neto={neto(linea)}/>
              </p>
            </div>
            <p className="font-semibold">{formatearPrecio(subtotalLinea(linea))}</p>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex justify-between border-t border-border pt-3 text-lg font-bold">
        <span>Total</span>
        <span data-testid="total-resumen">{formatearPrecio(totalCarrito(lineas))}</span>
      </p>
      <p className="mt-2 text-sm text-muted-foreground">Retiro en el local, sin costo de envío.</p>
    </section>
  );
}
