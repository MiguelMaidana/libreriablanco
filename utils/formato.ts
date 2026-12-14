const formatoPrecio = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0,
});

const precioConCentavos = new Intl.NumberFormat("es-AR", {
  style: "currency", currency: "ARS", minimumFractionDigits: 2, maximumFractionDigits: 2,
});

/** Conserva los centavos y omite el sufijo ,00 en precios enteros. */
export function formatearPrecio(valor: number): string {
  const pesos = Math.round(valor * 100) / 100;
  return (Number.isInteger(pesos) ? formatoPrecio : precioConCentavos).format(pesos);
}

/** "1 unidad" / "N unidades". */
export function textoUnidades(cantidad: number): string {
  return cantidad === 1 ? "1 unidad" : `${cantidad} unidades`;
}

/** "1 producto" / "N productos". */
export function textoCantidadProductos(cantidad: number): string {
  return cantidad === 1 ? "1 producto" : `${cantidad} productos`;
}
