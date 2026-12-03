"use client";

import { useEffect, useState } from "react";

type Props = {
  /** Acción que representa el botón (por ejemplo "Agregar al carrito"). El nombre accesible agrega "(próximamente)". */
  accion: string;
  className?: string;
  children: React.ReactNode;
};

/**
 * Botón visible pero inactivo (carrito de la feature siguiente). Es focusable y no hace nada salvo
 * mostrar "Próximamente" en una región `role="status"` (la anuncian los lectores de pantalla).
 */
export function BotonProximamente({ accion, className, children }: Props) {
  const [aviso, setAviso] = useState(false);

  useEffect(() => {
    if (!aviso) return;
    const temporizador = setTimeout(() => setAviso(false), 3000);
    return () => clearTimeout(temporizador);
  }, [aviso]);

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-disabled="true"
        aria-label={`${accion} (próximamente)`}
        onClick={() => setAviso(true)}
        className={className}
      >
        {children}
      </button>
      <span
        role="status"
        className={
          aviso
            ? "absolute right-0 top-full z-30 mt-1 whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-xs font-semibold text-background shadow-card"
            : "sr-only"
        }
      >
        {aviso ? "Próximamente" : ""}
      </span>
    </span>
  );
}
