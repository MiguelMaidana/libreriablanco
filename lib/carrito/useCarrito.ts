"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { almacenCarrito, type AvisoCarrito, type EstadoCarrito } from "./almacen";

/** Antes de hidratar no se conoce el carrito: así no se muestra "carrito vacío" por un instante. */
export type EstadoCarritoCliente = { cargado: false } | EstadoCarrito;

const NO_CARGADO: EstadoCarritoCliente = { cargado: false };

const suscribir = (escucha: () => void) => almacenCarrito().suscribir(escucha);
const instantanea = (): EstadoCarritoCliente => almacenCarrito().obtenerEstado();
const instantaneaServidor = (): EstadoCarritoCliente => NO_CARGADO;

/** Carrito del navegador (localStorage), sincronizado entre componentes y pestañas. */
export function useCarrito(): EstadoCarritoCliente {
  return useSyncExternalStore(suscribir, instantanea, instantaneaServidor);
}

const MILISEGUNDOS_AVISO = 5000;

/** Último aviso "agregado al carrito" (se limpia solo a los pocos segundos). */
export function useAvisoCarrito(): AvisoCarrito | null {
  const [aviso, setAviso] = useState<AvisoCarrito | null>(null);

  useEffect(() => {
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    const baja = almacenCarrito().suscribirAviso((nuevo) => {
      setAviso(nuevo);
      if (temporizador) clearTimeout(temporizador);
      temporizador = setTimeout(() => setAviso(null), MILISEGUNDOS_AVISO);
    });
    return () => {
      baja();
      if (temporizador) clearTimeout(temporizador);
    };
  }, []);

  return aviso;
}
