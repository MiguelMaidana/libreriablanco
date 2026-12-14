"use client";

import { useLayoutEffect, useId, useRef } from "react";
import { CLASE_ACCION, CLASE_ACCION_PRIMARIA } from "./estilos-acciones";

type Props = {
  titulo: string;
  descripcion: string;
  destructiva?: boolean;
  onCancelar: () => void;
  onConfirmar: () => void;
};

export function DialogoConfirmacion({ titulo, descripcion, destructiva, onCancelar, onConfirmar }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const cancelar = useRef<HTMLButtonElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    const dialogo = ref.current!;
    dialogo.showModal();
    cancelar.current?.focus();
    return () => dialogo.close();
  }, []);

  return (
    <dialog ref={ref} aria-labelledby={id} aria-describedby={id + "-detalle"}
      onCancel={onCancelar}
      onKeyDown={event => {
        if (event.key !== "Tab") return;
        const botones = event.currentTarget.querySelectorAll("button");
        event.preventDefault();
        (event.target === botones[0] ? botones[1] : botones[0]).focus();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-border bg-card p-5 text-foreground shadow-lg backdrop:bg-black/50">
      <h2 id={id} className="font-heading text-lg font-bold">{titulo}</h2>
      <p id={id + "-detalle"} className="my-4 break-words">{descripcion}</p>
      <div className="flex flex-wrap justify-end gap-3">
        <button ref={cancelar} type="button" className={CLASE_ACCION} onClick={onCancelar}>Cancelar</button>
        <button type="button" className={destructiva ? CLASE_ACCION + " border-destructive! text-red-700" : CLASE_ACCION_PRIMARIA}
          onClick={onConfirmar}>Sí, continuar</button>
      </div>
    </dialog>
  );
}
