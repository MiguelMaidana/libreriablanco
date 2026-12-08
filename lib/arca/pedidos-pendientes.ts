export type EstadoPedidoParaFactura = "NEW" | "CONFIRMED" | "COMPLETED" | "CANCELLED";
export type EstadoFacturaPersistido = "reserved" | "uncertain" | "authorized" | "rejected" | "requires_review" | "absent";
export type EstadoIntentoPersistido = "reserved" | "uncertain" | "authorized" | "rejected" | "absent" | "occupied" | "requires_review";

export type CriterioPendienteFacturacion = {
  estadoPedido: EstadoPedidoParaFactura;
  pagoConfirmadoEn: string | null;
  estadosFactura: readonly EstadoFacturaPersistido[];
  estadosIntento: readonly EstadoIntentoPersistido[];
};

const ESTADOS_PEDIDO_FACTURABLES: readonly EstadoPedidoParaFactura[] = ["CONFIRMED", "COMPLETED"];
const ESTADOS_FISCALES_ACTIVOS = new Set(["reserved", "uncertain", "requires_review"]);

export function esPedidoPendienteDeFacturar(criterio: CriterioPendienteFacturacion): boolean {
  if (!ESTADOS_PEDIDO_FACTURABLES.includes(criterio.estadoPedido) || criterio.pagoConfirmadoEn === null) return false;
  if (criterio.estadosFactura.includes("authorized")) return false;
  if (criterio.estadosFactura.some((estado) => ESTADOS_FISCALES_ACTIVOS.has(estado))) return false;
  if (criterio.estadosIntento.includes("authorized")) return false;
  return !criterio.estadosIntento.some((estado) => ESTADOS_FISCALES_ACTIVOS.has(estado));
}

export function tipoComprobanteEstimado(condicionFiscal: string | null): "A" | "B" | null {
  if (condicionFiscal === "RESPONSABLE_INSCRIPTO" || condicionFiscal === "MONOTRIBUTISTA") return "A";
  if (condicionFiscal === null || condicionFiscal === "CONSUMIDOR_FINAL" || condicionFiscal === "EXENTO") return "B";
  return null;
}
