"use client";

import { useState } from "react";
import { BotonProximamente } from "@/components/shared/BotonProximamente";
import { BotonWhatsApp } from "@/components/shared/BotonWhatsApp";
import type { Variante } from "@/types/catalogo";
import { ajustarCantidad, CANTIDAD_MAXIMA, CANTIDAD_MINIMA } from "@/utils/cantidad";
import { armarUrlWhatsApp, mensajeProducto } from "@/utils/whatsapp";

type Props = {
  nombre: string;
  variantes: Variante[];
  /** Disponibilidad del producto cuando no tiene variantes. */
  disponible: boolean;
  sku: string | null;
  numeroWhatsApp: string | null;
};

const CLASE_CANTIDAD =
  "flex h-10 w-10 items-center justify-center rounded-md border border-border bg-card text-lg font-bold disabled:cursor-not-allowed disabled:opacity-40";

/**
 * Panel del detalle: variantes (botones con `aria-pressed`), disponibilidad de la variante elegida,
 * selector de cantidad (1 a 99), carrito inactivo y consulta por WhatsApp con producto y variante.
 * La cantidad es solo de pantalla: no modifica la URL ni el enlace de WhatsApp.
 */
export function PanelCompra({ nombre, variantes, disponible, sku, numeroWhatsApp }: Props) {
  const indiceInicial = Math.max(
    0,
    variantes.findIndex((variante) => variante.is_available),
  );
  const [indice, setIndice] = useState(indiceInicial);
  const [cantidad, setCantidad] = useState(CANTIDAD_MINIMA);

  const elegida = variantes.length > 0 ? variantes[indice] : null;
  const hayDisponibilidad = elegida ? elegida.is_available : disponible;
  const urlWhatsApp = armarUrlWhatsApp(numeroWhatsApp, mensajeProducto(nombre, elegida?.value));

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

      <div role="group" aria-label="Cantidad" className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Disminuir cantidad"
          disabled={cantidad <= CANTIDAD_MINIMA}
          onClick={() => setCantidad((actual) => ajustarCantidad(actual, -1))}
          className={CLASE_CANTIDAD}
        >
          −
        </button>
        <output aria-live="polite" data-testid="cantidad" className="min-w-8 text-center text-lg font-semibold">
          {cantidad}
        </output>
        <button
          type="button"
          aria-label="Aumentar cantidad"
          disabled={cantidad >= CANTIDAD_MAXIMA}
          onClick={() => setCantidad((actual) => ajustarCantidad(actual, 1))}
          className={CLASE_CANTIDAD}
        >
          +
        </button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <BotonProximamente
          accion="Agregar al carrito"
          className="w-full rounded-lg bg-primary px-6 py-2.5 font-semibold text-primary-foreground hover:opacity-90 sm:w-auto"
        >
          Agregar al carrito
        </BotonProximamente>
        <BotonWhatsApp url={urlWhatsApp}>Consultar por WhatsApp</BotonWhatsApp>
      </div>

      {sku ? <p className="text-sm text-muted-foreground">SKU: {sku}</p> : null}
    </div>
  );
}
