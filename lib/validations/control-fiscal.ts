import { esUuid } from "@/utils/texto";
import { esObjeto } from "./campos";

export const estados = {
  pending: "Pendiente",
  A: "Factura A emitida",
  B: "Factura B emitida",
  counter: "Comprobante en caja",
  unbilled: "No se factura",
  review: "Requiere revisión: doble comprobante",
};
export type EstadoFiscal = keyof typeof estados;
export const claves = Object.keys(estados) as EstadoFiscal[];
export function esEstado(valor: unknown): valor is EstadoFiscal {
  return typeof valor === "string" && Object.hasOwn(estados, valor);
}
export const zonaFiscal = "America/Argentina/Buenos_Aires";
export type Parametros = Record<string, string | string[] | undefined>;
export type Filtro = { desde: string; hasta: string; estadoFiscal: EstadoFiscal | ""; paginaFiscal: number };

function fechaValida(valor: unknown): valor is string {
  return typeof valor === "string" && /^[1-9]\d{3}-\d\d-\d\d$/.test(valor)
    && Number.isFinite(Date.parse(valor)) && new Date(valor).toISOString().slice(0,10) === valor;
}

export function filtroFiscal(params: Parametros, ahora = new Date()): Filtro | null {
  const mes = new Intl.DateTimeFormat("sv-SE", { timeZone: zonaFiscal }).format(ahora).slice(0,7);
  const desde = params.desde ?? mes + "-01";
  const hasta = params.hasta ?? new Date(Date.UTC(Number(mes.slice(0,4)), Number(mes.slice(5)), 0)).toISOString().slice(0,10);
  const estadoFiscal = params.estadoFiscal ?? "";
  const pagina = params.paginaFiscal ?? "1";
  if (!fechaValida(desde) || !fechaValida(hasta) || desde > hasta || (estadoFiscal !== "" && !esEstado(estadoFiscal))
    || typeof pagina !== "string" || !/^[1-9]\d{0,9}$/.test(pagina) || Number(pagina)>2147483647) return null;
  return { desde, hasta, estadoFiscal, paginaFiscal: Number(pagina) };
}

export function cambioFiscal(input: unknown) {
  if (!esObjeto(input)) return null;
  const { pedido, version, destino, nota } = input;
  if (typeof pedido !== "string" || !esUuid(pedido) || typeof version !== "number" || !Number.isSafeInteger(version) || version < 0
    || (destino !== "pending" && destino !== "counter" && destino !== "unbilled" && destino !== "resolve")
    || typeof nota !== "string" || /\p{Cc}/u.test(nota)
    || (destino === "resolve" && !nota.trim())
    || nota.trim().length > (destino === "counter" ? 64 : destino === "pending" ? 0 : 250)) return null;
  return { pedido, version, destino, nota: nota.trim() || null };
}
