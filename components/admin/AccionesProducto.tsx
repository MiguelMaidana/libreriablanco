"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  cambiarEstadoProductoAction,
  cambiarMarcaProductoAction,
  eliminarProductoAction,
} from "@/app/admin/(panel)/productos/actions";
import { AvisoAdmin } from "@/components/admin/AvisoAdmin";
import { BotonConfirmar } from "@/components/admin/BotonConfirmar";
import { DialogoPrecios } from "@/components/admin/DialogoPrecios";
import { CLASE_ACCION, CLASE_ACCIONES_FILA } from "@/components/admin/estilos-acciones";
import { MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import { AVISO_CATEGORIA_DESHABILITADA } from "@/lib/content/catalogo-admin";
import type { ResultadoAdmin } from "@/types/admin";
import type { FilaProducto } from "@/types/catalogo-admin";
import type { AccionesProducto as AccionesProductoPermitidas } from "@/utils/catalogo-admin-reglas";

type Props = {
  producto: FilaProducto;
  acciones: AccionesProductoPermitidas;
};

/**
 * Acciones rápidas de una fila de la lista, solo las que habilitan los permisos y el estado: Editar, disponibilidad,
 * publicación, destacado, cambio de precio, deshabilitar/rehabilitar y eliminar. La base vuelve a verificar todo.
 */
export function AccionesProducto({ producto, acciones }: Props) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<ResultadoAdmin | null>(null);
  const [dialogoAbierto, setDialogoAbierto] = useState(false);

  function ejecutar(accion: () => Promise<ResultadoAdmin>) {
    setResultado(null);
    iniciar(async () => {
      try {
        const respuesta = await accion();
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

  const marca = (nombreMarca: "disponible" | "publicado" | "destacado", valor: boolean, etiqueta: string) => (
    <button
      type="button"
      disabled={pendiente}
      onClick={() => ejecutar(() => cambiarMarcaProductoAction(producto.id, nombreMarca, valor))}
      aria-label={`${etiqueta}: ${producto.nombre}`}
      className={CLASE_ACCION}
    >
      {etiqueta}
    </button>
  );

  return (
    <div className="flex flex-col gap-2" data-testid={`acciones-producto-${producto.id}`}>
      <div className={CLASE_ACCIONES_FILA}>
        <Link href={`/admin/productos/${producto.id}`} className={CLASE_ACCION}>
          {acciones.editar ? "Editar" : "Ver"}
          <span className="sr-only"> el producto {producto.nombre}</span>
        </Link>
        {acciones.alternarDisponible ? marca("disponible", !producto.disponible, producto.disponible ? "Marcar no disponible" : "Marcar disponible") : null}
        {acciones.elegirVariantes ? (
          <Link href={`/admin/productos/${producto.id}#variantes`} className={CLASE_ACCION}>
            Elegir variantes disponibles
            <span className="sr-only"> de {producto.nombre}</span>
          </Link>
        ) : null}
        {acciones.alternarPublicado ? marca("publicado", !producto.publicado, producto.publicado ? "Despublicar" : "Publicar") : null}
        {acciones.alternarDestacado ? marca("destacado", !producto.destacado, producto.destacado ? "Quitar destacado" : "Destacar") : null}
        {acciones.cambiarPrecio ? (
          <button type="button" disabled={pendiente} onClick={() => setDialogoAbierto(true)} aria-label={`Cambiar precio: ${producto.nombre}`} className={CLASE_ACCION}>
            Cambiar precio
          </button>
        ) : null}
        {acciones.deshabilitar ? (
          <BotonConfirmar
            etiqueta="Deshabilitar"
            etiquetaConfirmar="Sí, deshabilitar"
            pregunta="Deja de verse en la tienda. ¿Confirmás?"
            deshabilitado={pendiente}
            onConfirmar={() => ejecutar(() => cambiarEstadoProductoAction(producto.id, false))}
          />
        ) : null}
        {acciones.rehabilitar ? (
          <button
            type="button"
            disabled={pendiente}
            onClick={() => ejecutar(() => cambiarEstadoProductoAction(producto.id, true))}
            aria-label={`Rehabilitar: ${producto.nombre}`}
            className={CLASE_ACCION}
          >
            Rehabilitar
          </button>
        ) : null}
        {acciones.eliminar ? (
          <BotonConfirmar
            etiqueta="Eliminar definitivamente"
            etiquetaConfirmar="Sí, eliminar"
            pregunta="Se elimina para siempre. ¿Confirmás?"
            deshabilitado={pendiente}
            onConfirmar={() => ejecutar(() => eliminarProductoAction(producto.id))}
          />
        ) : null}
      </div>

      {acciones.avisoCategoria ? (
        <p className="text-sm text-muted-foreground" data-testid="aviso-categoria">
          Su categoría está deshabilitada. {AVISO_CATEGORIA_DESHABILITADA}
        </p>
      ) : null}

      {resultado?.tipo === "ok" ? (
        <AvisoAdmin tipo="exito">
          <p>{resultado.mensaje}</p>
          {resultado.aviso ? <p className="font-normal">{resultado.aviso}</p> : null}
        </AvisoAdmin>
      ) : null}
      {resultado?.tipo === "error" ? <AvisoAdmin tipo="error">{resultado.mensaje}</AvisoAdmin> : null}
      {resultado?.tipo === "campos" ? <AvisoAdmin tipo="error">{Object.values(resultado.errores)[0] ?? MENSAJE_ERROR_GENERICO}</AvisoAdmin> : null}

      {acciones.cambiarPrecio ? (
        <DialogoPrecios
          productoId={producto.id}
          nombre={producto.nombre}
          precio={producto.precio}
          oferta={producto.oferta}
          abierto={dialogoAbierto}
          onCerrar={() => setDialogoAbierto(false)}
          onGuardado={(mensaje) => {
            setResultado({ tipo: "ok", mensaje });
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
