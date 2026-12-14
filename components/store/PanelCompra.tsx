"use client";

import { PrecioNeto } from "@/components/store/PrecioNeto";
import { useState } from "react";
import { BotonWhatsApp } from "@/components/shared/BotonWhatsApp";
import { SelectorCantidad } from "@/components/shared/SelectorCantidad";
import { almacenCarrito } from "@/lib/carrito/almacen";
import type { Variante } from "@/types/catalogo";
import { CANTIDAD_MINIMA } from "@/utils/cantidad";
import { formatearPrecio } from "@/utils/formato";
import { armarUrlWhatsApp, mensajeProducto } from "@/utils/whatsapp";

type Props = {
  productoId: string;
  slug: string;
  /** Precio vigente (`effective_price`) que ve el comprador: el servidor lo revalida al confirmar. */
  precio: number;
  neto?: number;
  nombre: string;
  variantes: Variante[];
  /** Disponibilidad del producto cuando no tiene variantes. */
  disponible: boolean;
  sku: string | null;
  numeroWhatsApp: string | null;
};

/**
 * Panel del detalle: variantes (botones con `aria-pressed`), disponibilidad de la variante elegida,
 * selector de cantidad (1 a 99), "Agregar al carrito" y consulta por WhatsApp con producto y variante.
 * La cantidad es solo de pantalla: no modifica la URL ni el enlace de WhatsApp.
 */
export function PanelCompra({ productoId, slug, precio, neto, nombre, variantes, disponible, sku, numeroWhatsApp }: Props) {
  const indiceInicial = Math.max(
    0,
    variantes.findIndex((variante) => variante.is_available),
  );
  const [indice, setIndice] = useState(indiceInicial);
  const [cantidad, setCantidad] = useState(CANTIDAD_MINIMA);

  const elegida = variantes.length > 0 ? variantes[indice] : null;
  const hayDisponibilidad = elegida ? elegida.is_available : disponible;
  const urlWhatsApp = armarUrlWhatsApp(numeroWhatsApp, mensajeProducto(nombre, elegida?.value));

  function agregarAlCarrito() {
    if (!hayDisponibilidad) return;
    almacenCarrito().agregar({
      productoId,
      varianteId: elegida ? elegida.id : null,
      slug,
      nombre,
      variante: elegida ? `${elegida.attribute_name}: ${elegida.value}` : null,
      precio,
      cantidad,
    });
  }

  return (
    <div className="flex flex-col gap-5">
      {elegida ? (
        <div role="group" aria-labelledby="etiqueta-variantes">
          <p id="etiqueta-variantes" className="mb-2 text-sm font-semibold">
            {elegida.attribute_name}:
          </p>
          <div className="flex flex-wrap gap-2">
            {variantes.map((variante, posicion) => (
              <button
                key={variante.id}
                type="button"
                aria-pressed={posicion === indice}
                onClick={() => setIndice(posicion)}
                className={`rounded-md border px-4 py-2 text-sm font-semibold ${
                  posicion === indice
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card hover:border-primary"
                }`}
              >
                {variante.value}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <p data-testid="disponibilidad" className={`font-semibold ${hayDisponibilidad ? "text-badge-new" : "text-muted-foreground"}`}>
        {hayDisponibilidad ? "✓ Disponible" : "Sin disponibilidad"}
      </p>

      <SelectorCantidad cantidad={cantidad} onCambiar={setCantidad} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <button
          type="button"
          disabled={!hayDisponibilidad}
          onClick={agregarAlCarrito}
          className="hidden w-full rounded-lg bg-primary px-6 py-2.5 font-semibold text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 md:inline-flex md:w-auto"
        >
          Agregar al carrito
        </button>
        <BotonWhatsApp url={urlWhatsApp}>Consultar por WhatsApp</BotonWhatsApp>
      </div>

      <div data-mobile-action className="barra-accion-mobile md:hidden">
        <div className="max-w-[52%]"><p data-testid="precio-accion-mobile" className="min-w-0 text-lg font-bold text-primary">{formatearPrecio(precio)}</p><PrecioNeto neto={neto}/></div>
        <button type="button" disabled={!hayDisponibilidad} onClick={agregarAlCarrito} className="min-h-11 flex-1 rounded-lg bg-primary px-3 font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-40">Agregar al carrito</button>
      </div>

      {sku ? <p className="text-sm text-muted-foreground">SKU: {sku}</p> : null}
    </div>
  );
}
