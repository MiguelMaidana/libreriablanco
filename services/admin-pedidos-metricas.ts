import type { DatosVentaMetrica, MetricaPedidos, PeriodoPedidos } from "@/types/admin-pedidos";

const ZONA = "America/Argentina/Buenos_Aires";

function partesFecha(fecha: Date): { anio: number; mes: number; dia: number } {
  const partes = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(fecha);
  return {
    anio: Number(partes.find((parte) => parte.type === "year")?.value),
    mes: Number(partes.find((parte) => parte.type === "month")?.value),
    dia: Number(partes.find((parte) => parte.type === "day")?.value),
  };
}

function sumarDias(fecha: { anio: number; mes: number; dia: number }, dias: number) {
  const utc = new Date(Date.UTC(fecha.anio, fecha.mes - 1, fecha.dia + dias));
  return { anio: utc.getUTCFullYear(), mes: utc.getUTCMonth() + 1, dia: utc.getUTCDate() };
}

function fechaIso(fecha: { anio: number; mes: number; dia: number }): string {
  return `${fecha.anio}-${String(fecha.mes).padStart(2, "0")}-${String(fecha.dia).padStart(2, "0")}`;
}

/** Rango inclusivo de calendario de Buenos Aires. La semana empieza el lunes. */
export function rangoPeriodo(periodo: PeriodoPedidos, ahora = new Date()): { desde: string | null; hasta: string | null } {
  const hoy = partesFecha(ahora);
  const isoHoy = fechaIso(hoy);
  if (periodo === "historico") return { desde: null, hasta: null };
  if (periodo === "hoy") return { desde: isoHoy, hasta: isoHoy };
  if (periodo === "mes") return { desde: fechaIso({ ...hoy, dia: 1 }), hasta: isoHoy };
  const diaSemana = new Date(Date.UTC(hoy.anio, hoy.mes - 1, hoy.dia)).getUTCDay();
  const desplazamiento = diaSemana === 0 ? -6 : 1 - diaSemana;
  return { desde: fechaIso(sumarDias(hoy, desplazamiento)), hasta: isoHoy };
}

function fechaLocalIso(valor: string): string {
  const fecha = new Date(valor);
  return Number.isNaN(fecha.valueOf()) ? "" : fechaIso(partesFecha(fecha));
}

/** Calcula indicadores desde snapshots del pedido; null significa costo desconocido, cero es un costo conocido. */
export function calcularMetricasPedidos(pedidos: DatosVentaMetrica[]): MetricaPedidos {
  const vendidos = pedidos.filter((pedido) =>
    (pedido.status === "CONFIRMED" || pedido.status === "COMPLETED") && pedido.paymentConfirmedAt !== null,
  );
  const ranking = new Map<string, { clave: string; nombre: string; sku: string | null; unidades: number; importe: number }>();
  let unidades = 0;
  let gananciaParcial = 0;
  let lineasConCosto = 0;
  let lineasSinCosto = 0;
  let importeSinCosto = 0;
  for (const pedido of vendidos) {
    for (const item of pedido.items) {
      unidades += item.quantity;
      const clave = item.productId ? `id:${item.productId}` : `legacy:${item.sku ?? item.name}`;
      const actual = ranking.get(clave) ?? { clave, nombre: item.name, sku: item.sku, unidades: 0, importe: 0 };
      actual.unidades += item.quantity;
      actual.importe += item.subtotal;
      ranking.set(clave, actual);
      if (item.unitCostSnapshot === null) {
        lineasSinCosto += 1;
        importeSinCosto += item.subtotal;
      } else {
        lineasConCosto += 1;
        gananciaParcial += item.subtotal - item.unitCostSnapshot * item.quantity;
      }
    }
  }
  return {
    ventas: vendidos.length,
    importe: vendidos.reduce((suma, pedido) => suma + pedido.total, 0),
    unidades,
    gananciaParcial,
    lineasConCosto,
    lineasSinCosto,
    importeSinCosto,
    ganancia: lineasConCosto === 0 ? null : gananciaParcial,
    coberturaCostos: vendidos.length === 0 ? "sin-ventas" : lineasConCosto === 0 ? "no-calculable" : lineasSinCosto === 0 ? "completa" : "parcial",
    ranking: [...ranking.values()].sort((a, b) => b.unidades - a.unidades || b.importe - a.importe || a.nombre.localeCompare(b.nombre, "es")).slice(0, 5),
  };
}

/** Filtra por la fecha de pago confirmada en hora local de Buenos Aires; cancelados e históricos sin fecha se excluyen. */
export function filtrarVentasPeriodo(pedidos: DatosVentaMetrica[], periodo: PeriodoPedidos, ahora = new Date()): DatosVentaMetrica[] {
  const rango = rangoPeriodo(periodo, ahora);
  return pedidos.filter((pedido) => {
    if (pedido.status !== "CONFIRMED" && pedido.status !== "COMPLETED") return false;
    if (!pedido.paymentConfirmedAt) return false;
    const dia = fechaLocalIso(pedido.paymentConfirmedAt);
    return (!rango.desde || dia >= rango.desde) && (!rango.hasta || dia <= rango.hasta);
  });
}
