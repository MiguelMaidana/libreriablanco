"use client";

import { useState } from "react";
import { IconoOjo, IconoOjoTachado } from "@/components/shared/Iconos";

type Props = {
  id: string;
  etiqueta: string;
  valor: string;
  onCambiar: (valor: string) => void;
  error?: string;
  ayuda?: string;
  autoComplete?: string;
};

/**
 * Campo de contraseña con botón de ojo (RF-42): muestra u oculta lo escrito. El botón es `type="button"` (no envía el
 * formulario), anuncia su estado con `aria-pressed` y su nombre accesible sale de su texto ("Mostrar contraseña" /
 * "Ocultar contraseña"); mide al menos 44 px de lado. Etiqueta, ayuda y error se enlazan igual que en `CampoFormulario`.
 */
export function CampoContrasena({ id, etiqueta, valor, onCambiar, error, ayuda, autoComplete }: Props) {
  const [visible, setVisible] = useState(false);
  const descripciones = [ayuda ? `${id}-ayuda` : null, error ? `${id}-error` : null].filter(Boolean).join(" ");

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-semibold">
        {etiqueta}
      </label>
      {ayuda ? (
        <p id={`${id}-ayuda`} className="text-sm text-muted-foreground">
          {ayuda}
        </p>
      ) : null}
      <div className="relative">
        <input
          id={id}
          name={id}
          type={visible ? "text" : "password"}
          value={valor}
          autoComplete={autoComplete}
          aria-invalid={error ? true : undefined}
          aria-describedby={descripciones || undefined}
          onChange={(evento) => onCambiar(evento.target.value)}
          className={`min-h-11 w-full rounded-md border bg-card py-2 pl-3 pr-14 text-base focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring ${
            error ? "border-accent-foreground" : "border-input"
          }`}
        />
        <button
          type="button"
          aria-pressed={visible}
          onClick={() => setVisible((actual) => !actual)}
          className="absolute right-0 top-0 inline-flex size-11 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
        >
          {visible ? <IconoOjoTachado /> : <IconoOjo />}
          <span className="sr-only">{visible ? "Ocultar contraseña" : "Mostrar contraseña"}</span>
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm font-semibold text-accent-foreground">
          {error}
        </p>
      ) : null}
    </div>
  );
}
