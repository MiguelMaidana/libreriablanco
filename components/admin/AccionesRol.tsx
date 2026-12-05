"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cambiarEstadoRolAction } from "@/app/admin/(panel)/roles/actions";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { BotonConfirmar } from "@/components/admin/BotonConfirmar";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import type { AccionesRol as AccionesRolPermitidas, ResultadoAdmin } from "@/types/admin";

type Props = {
  rolId: string;
  nombre: string;
  acciones: AccionesRolPermitidas;
};

/**
 * Deshabilitar (con confirmación) y rehabilitar un rol. Si el rol tiene usuarios activos el servidor lo rechaza y se muestra
 * "Primero pasá a estos usuarios a otro rol" con la lista (RF-16). Solo ofrece lo que `accionesSobreRol` habilita.
 */
export function AccionesRol({ rolId, nombre, acciones }: Props) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<ResultadoAdmin | null>(null);

  if (!acciones.deshabilitar && !acciones.rehabilitar) return null;

  function cambiar(activo: boolean) {
    setResultado(null);
    iniciar(async () => {
      try {
        const respuesta = await cambiarEstadoRolAction(rolId, activo);
        if (respuesta.tipo === "redirigir") {
          window.location.assign(respuesta.destino);
          return;
        }
        setResultado(respuesta);
        if (respuesta.tipo === "ok") router.refresh();
      } catch {
        setResultado({ tipo: "error", mensaje: MENSAJE_ERROR_GENERICO });
      }
    });
  }

  return (
    <div className="flex flex-col gap-3" data-testid={`acciones-rol-${rolId}`}>
      <div className="flex flex-wrap items-center gap-2">
        {acciones.deshabilitar ? (
          <BotonConfirmar etiqueta="Deshabilitar" etiquetaConfirmar="Sí, deshabilitar" deshabilitado={pendiente} onConfirmar={() => cambiar(false)} />
        ) : null}
        {acciones.rehabilitar ? (
          <button
            type="button"
            disabled={pendiente}
            onClick={() => cambiar(true)}
            aria-label={`Rehabilitar el rol ${nombre}`}
            className="min-h-11 rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
          >
            Rehabilitar
          </button>
        ) : null}
      </div>

      {resultado?.tipo === "ok" ? <AvisoAdmin tipo="exito">{resultado.mensaje}</AvisoAdmin> : null}
      {resultado?.tipo === "error" ? (
        <AvisoAdmin tipo="error">
          <p>{resultado.mensaje}</p>
          {resultado.usuarios && resultado.usuarios.length > 0 ? (
            <ul className="mt-2 list-disc pl-5 font-normal">
              {resultado.usuarios.map((usuario) => (
                <li key={usuario.id}>
                  {usuario.nombre} ({usuario.email})
                </li>
              ))}
            </ul>
          ) : null}
        </AvisoAdmin>
      ) : null}
      {resultado?.tipo === "campos" ? <AvisoAdmin tipo="error">{MENSAJE_ERROR_GENERICO}</AvisoAdmin> : null}
    </div>
  );
}
