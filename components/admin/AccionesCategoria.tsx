"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  cambiarEstadoCategoriaAction,
  eliminarCategoriaAction,
  moverCategoriaAction,
} from "@/app/admin/(panel)/categorias/actions";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { BotonConfirmar } from "@/components/admin/BotonConfirmar";
import { CLASE_ACCION, CLASE_ACCIONES_FILA } from "@/components/admin/estilos-acciones";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { textoAvisoDeshabilitarCategoria } from "@/lib/content/catalogo-admin";
import type { ResultadoAdmin } from "@/types/admin";
import type { AccionesCategoria as AccionesCategoriaPermitidas } from "@/utils/catalogo-admin-reglas";

type Props = {
  categoriaId: string;
  nombre: string;
  productos: number;
  productosVisibles?: number;
  acciones: AccionesCategoriaPermitidas;
  /** Posición en la lista: la primera no sube y la última no baja. */
  primera?: boolean;
  ultima?: boolean;
  /** Después de eliminar, adónde ir (la edición vuelve a la lista). */
  alEliminar?: string;
};

/** Subir, bajar, deshabilitar (con "N productos dejarán de verse"), rehabilitar y eliminar una categoría. */
export function AccionesCategoria({ categoriaId, nombre, productos, productosVisibles = productos, acciones, primera = false, ultima = false, alEliminar }: Props) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<ResultadoAdmin | null>(null);

  const hay = acciones.mover || acciones.deshabilitar || acciones.rehabilitar || acciones.eliminar;
  if (!hay) return null;

  function ejecutar(accion: () => Promise<ResultadoAdmin>, destino?: string) {
    setResultado(null);
    iniciar(async () => {
      try {
        const respuesta = await accion();
        if (respuesta.tipo === "redirigir") {
          window.location.assign(respuesta.destino);
          return;
        }
        setResultado(respuesta);
        if (respuesta.tipo === "ok") {
          if (destino) router.push(destino);
          else router.refresh();
        }
      } catch {
        setResultado({ tipo: "error", mensaje: MENSAJE_ERROR_GENERICO });
      }
    });
  }

  return (
    <div className="flex flex-col gap-2" data-testid={`acciones-categoria-${categoriaId}`}>
      <div className={CLASE_ACCIONES_FILA}>
        {acciones.mover ? (
          <>
            <button
              type="button"
              disabled={pendiente || primera}
              onClick={() => ejecutar(() => moverCategoriaAction(categoriaId, "UP"))}
              aria-label={`Subir la categoría ${nombre}`}
              className={CLASE_ACCION}
            >
              Subir
            </button>
            <button
              type="button"
              disabled={pendiente || ultima}
              onClick={() => ejecutar(() => moverCategoriaAction(categoriaId, "DOWN"))}
              aria-label={`Bajar la categoría ${nombre}`}
              className={CLASE_ACCION}
            >
              Bajar
            </button>
          </>
        ) : null}
        {acciones.deshabilitar ? (
          <BotonConfirmar
            etiqueta="Deshabilitar"
            etiquetaConfirmar="Sí, deshabilitar"
            pregunta={textoAvisoDeshabilitarCategoria(productosVisibles)}
            deshabilitado={pendiente}
            onConfirmar={() => ejecutar(() => cambiarEstadoCategoriaAction(categoriaId, false))}
          />
        ) : null}
        {acciones.rehabilitar ? (
          <button
            type="button"
            disabled={pendiente}
            onClick={() => ejecutar(() => cambiarEstadoCategoriaAction(categoriaId, true))}
            aria-label={`Rehabilitar la categoría ${nombre}`}
            className={CLASE_ACCION}
          >
            Rehabilitar
          </button>
        ) : null}
        {acciones.eliminar ? (
          <BotonConfirmar
            etiqueta="Eliminar"
            etiquetaConfirmar="Sí, eliminar"
            pregunta="Se elimina para siempre. ¿Confirmás?"
            deshabilitado={pendiente}
            onConfirmar={() => ejecutar(() => eliminarCategoriaAction(categoriaId), alEliminar)}
          />
        ) : null}
      </div>

      {resultado?.tipo === "ok" ? <AvisoAdmin tipo="exito">{resultado.mensaje}</AvisoAdmin> : null}
      {resultado?.tipo === "error" ? <AvisoAdmin tipo="error">{resultado.mensaje}</AvisoAdmin> : null}
      {resultado?.tipo === "campos" ? <AvisoAdmin tipo="error">{Object.values(resultado.errores)[0] ?? MENSAJE_ERROR_GENERICO}</AvisoAdmin> : null}
    </div>
  );
}
