import { formatearPrecio } from "./formato";

/** Reemplaza todas las apariciones de `{pedido}` y `{total}` (el total ya viene formateado). */
export function aplicarPlantilla(plantilla: string, valores: { pedido: string; total: string }): string {
  return plantilla.replaceAll("{pedido}", () => valores.pedido).replaceAll("{total}", () => valores.total);
}

/** Mensaje de WhatsApp con el comprobante: número de pedido y total en ARS, sin datos personales. */
export function mensajeComprobante(plantilla: string, numeroPedido: string, total: number): string {
  return aplicarPlantilla(plantilla, { pedido: numeroPedido, total: formatearPrecio(total) });
}

/** Consulta de envío; con número de pedido (en `/compra-exitosa`) agrega " (pedido LB-n)". */
export function mensajeConsultaEnvio(plantilla: string, numeroPedido?: string | null): string {
  return numeroPedido ? `${plantilla} (pedido ${numeroPedido})` : plantilla;
}
