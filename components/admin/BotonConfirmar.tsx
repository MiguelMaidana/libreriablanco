"use client";

import { useState } from "react";

type Props = {
  /** Texto del primer paso, por ejemplo "Deshabilitar". */
  etiqueta: string;
  /** Texto del botón que confirma, por ejemplo "Sí, deshabilitar". */
  etiquetaConfirmar: string;
  onConfirmar: () => void;
  deshabilitado?: boolean;
};

const CLASE_BASE =
  "min-h-11 rounded-lg px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60";

/** Confirmación en dos pasos en línea (sin diálogos ni librerías): "Deshabilitar" -> "¿Confirmás?" + "Sí, ..." / "Cancelar". */
export function BotonConfirmar({ etiqueta, etiquetaConfirmar, onConfirmar, deshabilitado = false }: Props) {
  const [confirmando, setConfirmando] = useState(false);

  if (!confirmando) {
    return (
      <button
        type="button"
        disabled={deshabilitado}
        onClick={() => setConfirmando(true)}
        className={`${CLASE_BASE} border border-border bg-card hover:bg-secondary`}
      >
        {etiqueta}
      </button>
    );
  }

  return (
    <div role="group" aria-label="Confirmación" className="flex flex-wrap items-center gap-2">
      <span className="font-semibold">¿Confirmás?</span>
      <button
        type="button"
        disabled={deshabilitado}
        autoFocus
        onClick={() => {
          setConfirmando(false);
          onConfirmar();
        }}
        className={`${CLASE_BASE} bg-primary text-primary-foreground hover:opacity-90`}
      >
        {etiquetaConfirmar}
      </button>
      <button type="button" onClick={() => setConfirmando(false)} className={`${CLASE_BASE} border border-border bg-card hover:bg-secondary`}>
        Cancelar
      </button>
    </div>
  );
}
