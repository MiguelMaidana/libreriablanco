"use client";
import { useEffect, useState } from "react";
import { preciosVigentes } from "@/app/(store)/carrito/actions";
import type { LineaCarrito } from "@/types/pedidos";

type Consulta = { seleccion: string; filas: Awaited<ReturnType<typeof preciosVigentes>> };
export function useNetos(lineas: readonly LineaCarrito[]) {
  // Las cantidades no cambian el precio unitario. Un precio actualizado sí requiere otra lectura.
  const ids = Array.from(new Set(lineas.map((l) => l.productoId)))
    .sort()
    .join(",");
  const seleccion = JSON.stringify(lineas.map((l) => [l.productoId, l.precio]));
  const [consulta, setConsulta] = useState<Consulta>();
  useEffect(() => {
    let activa = true;
    if (ids)
      void preciosVigentes(ids.split(","))
        .catch(() => [])
        .then((filas) => {
          if (activa) setConsulta({ seleccion, filas });
        });
    return () => {
      activa = false;
    };
  }, [seleccion, ids]);
  return (linea: LineaCarrito) => {
    if (consulta?.seleccion !== seleccion) return undefined;
    const p = consulta.filas.find((item) => item.id === linea.productoId);
    return p && p.effective_price === linea.precio ? p.national_net_price : null;
  };
}
