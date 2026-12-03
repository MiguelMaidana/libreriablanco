const formatoPrecio = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0,
});

/** Precio en pesos argentinos, sin decimales (por ejemplo "$ 8.500"). */
export function formatearPrecio(valor: number): string {
  return formatoPrecio.format(valor);
}

/** "1 unidad" / "N unidades". */
export function textoUnidades(cantidad: number): string {
  return cantidad === 1 ? "1 unidad" : `${cantidad} unidades`;
}

/** "1 producto" / "N productos". */
export function textoCantidadProductos(cantidad: number): string {
  return cantidad === 1 ? "1 producto" : `${cantidad} productos`;
}
