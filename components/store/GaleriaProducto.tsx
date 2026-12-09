"use client";

import Image from "next/image";
import { useState } from "react";

export type FotoGaleria = { url: string; alt: string };

type Props = {
  fotos: FotoGaleria[];
  /** Emoji de la categoría para la imagen genérica (producto sin fotos). */
  icono: string | null;
};

/**
 * Galería del detalle: imagen grande y miniaturas. Las miniaturas son botones (se alcanzan y se activan con el teclado) con
 * nombre accesible "Ver foto N de M". Sin fotos, muestra la imagen genérica con el emoji de la categoría.
 */
export function GaleriaProducto({ fotos, icono }: Props) {
  const [actual, setActual] = useState(0);

  if (fotos.length === 0) {
    return (
      <div
        data-testid="imagen-generica"
        aria-hidden="true"
        className="flex aspect-[4/3] w-full items-center justify-center rounded-md bg-accent text-6xl md:aspect-square"
      >
        {icono ?? "📦"}
      </div>
    );
  }

  const indice = Math.min(actual, fotos.length - 1);
  const foto = fotos[indice];

  return (
    <div className="flex flex-col gap-3" data-testid="galeria-producto">
      {/* Mobile: 4:3 con la foto entera (contain) para que precio y compra queden cerca; desde md, cuadrada. */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-md bg-secondary md:aspect-square">
        <Image
          key={foto.url}
          src={foto.url}
          alt={foto.alt}
          fill
          sizes="(min-width: 768px) 50vw, 100vw"
          unoptimized
          priority={indice === 0}
          className="object-contain md:object-cover"
          data-testid="foto-principal"
        />
      </div>

      {fotos.length > 1 ? (
        <ul className="flex flex-wrap gap-2" aria-label="Fotos del producto">
          {fotos.map((miniatura, posicion) => (
            <li key={miniatura.url}>
              <button
                type="button"
                onClick={() => setActual(posicion)}
                aria-label={`Ver foto ${posicion + 1} de ${fotos.length}`}
                aria-pressed={posicion === indice}
                data-testid="miniatura"
                className={`relative block size-16 overflow-hidden rounded-md border-2 bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  posicion === indice ? "border-primary" : "border-transparent hover:border-border"
                }`}
              >
                <Image src={miniatura.url} alt="" fill sizes="64px" unoptimized className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
