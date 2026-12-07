/**
 * Cuentas de precio, costo y margen. RN-11: ganancia = precio - costo; margen sobre venta = ganancia / precio x 100
 * (spec 16), redondeado al entero para mostrar (1000 / 1500 -> ganancia 500 y 33 %).
 */

function redondear(valor: number): number {
  return Math.round(valor * 100) / 100;
}

/** Precio que paga quien compra: la oferta si existe y es menor al precio, y si no, el precio (igual que `catalog_products`). */
export function precioEfectivo(precio: number, oferta: number | null | undefined): number {
  return oferta !== null && oferta !== undefined && oferta < precio ? oferta : precio;
}

/** Ganancia por unidad con el precio dado (puede ser negativa). */
export function calcularGanancia(precio: number, costo: number): number {
  return redondear(precio - costo);
}

/** Margen sobre venta en porcentaje entero. Con precio 0 o negativo no hay margen que mostrar: 0. */
export function calcularMargen(precio: number, costo: number): number {
  if (!(precio > 0)) return 0;
  return Math.round(((precio - costo) / precio) * 100);
}

/**
 * Pérdida por unidad si el precio efectivo (la oferta cuenta, D-16) queda por debajo del costo; 0 si no hay pérdida
 * o no hay costo.
 */
export function perdidaPorUnidad(precio: number, oferta: number | null | undefined, costo: number | null | undefined): number {
  if (costo === null || costo === undefined) return 0;
  const efectivo = precioEfectivo(precio, oferta);
  return efectivo < costo ? redondear(costo - efectivo) : 0;
}
