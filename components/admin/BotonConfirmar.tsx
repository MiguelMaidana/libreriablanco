"use client";

import { useState } from "react";
import { CLASE_ACCION, CLASE_ACCION_PRIMARIA } from "@/components/admin/estilos-acciones";

type Props = {
  /** Texto del primer paso, por ejemplo "Deshabilitar". */
  etiqueta: string;
  /** Texto del botón que confirma, por ejemplo "Sí, deshabilitar". */
  etiquetaConfirmar: string;
  onConfirmar: () => void;
  deshabilitado?: boolean;
  /** Texto de la pregunta (por defecto "¿Confirmás?"). */
  pregunta?: string;
};

/** Confirmación en dos pasos en línea (sin diálogos ni librerías): "Deshabilitar" -> "¿Confirmás?" + "Sí, ..." / "Cancelar". */
export function BotonConfirmar({ etiqueta, etiquetaConfirmar, onConfirmar, deshabilitado = false, pregunta = "¿Confirmás?" }: Props) {
  const [confirmando, setConfirmando] = useState(false);

  if (!confirmando) {
    return (
      <button type="button" disabled={deshabilitado} onClick={() => setConfirmando(true)} className={CLASE_ACCION}>
        {etiqueta}
      </button>
    );
  }

  return (
    <div role="group" aria-label="Confirmación" className="flex flex-wrap items-center gap-2">
      <span className="font-semibold">{pregunta}</span>
      <button
        type="button"
        disabled={deshabilitado}
        autoFocus
        onClick={() => {
          setConfirmando(false);
          onConfirmar();
        }}
        className={CLASE_ACCION_PRIMARIA}
      >
        {etiquetaConfirmar}
      </button>
      <button type="button" onClick={() => setConfirmando(false)} className={CLASE_ACCION}>
        Cancelar
      </button>
    </div>
  );
}
