"use client";

import { useEffect, useId, useRef, useState } from "react";
import { IconoLupa } from "@/components/shared/Iconos";

/** Lupa del encabezado: abre un formulario GET a `/tienda?q=`. Escape lo cierra. */
export function BuscadorEncabezado() {
  const [abierto, setAbierto] = useState(false);
  const idFormulario = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const boton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (abierto) entrada.current?.focus();
  }, [abierto]);

  return (
    <div className="relative">
      <button
        ref={boton}
        type="button"
        aria-label="Abrir búsqueda"
        aria-expanded={abierto}
        aria-controls={idFormulario}
        onClick={() => setAbierto((valor) => !valor)}
        className="flex h-10 w-10 items-center justify-center rounded-lg text-foreground hover:bg-secondary"
      >
        <IconoLupa />
      </button>
      {abierto ? (
        <form
          id={idFormulario}
          role="search"
          aria-label="Buscar en el sitio"
          action="/tienda"
          method="get"
          onKeyDown={(evento) => {
            if (evento.key === "Escape") {
              setAbierto(false);
              boton.current?.focus();
            }
          }}
          className="absolute right-0 top-full z-40 mt-2 flex w-72 max-w-[calc(100vw-2rem)] gap-2 rounded-lg border border-border bg-card p-2 shadow-card-hover"
        >
          <label htmlFor={`${idFormulario}-q`} className="sr-only">
            Buscar productos
          </label>
          <input
            ref={entrada}
            id={`${idFormulario}-q`}
            type="search"
            name="q"
            placeholder="Buscar productos…"
            className="min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
          />
          <button type="submit" className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">
            Buscar
          </button>
        </form>
      ) : null}
    </div>
  );
}
