import { describe, expect, it } from "vitest";
import { calcularMetricasPedidos, filtrarVentasPeriodo, rangoPeriodo } from "@/services/admin-pedidos-metricas";
import type { DatosVentaMetrica } from "@/types/admin-pedidos";

function pedido(cambios: Partial<DatosVentaMetrica> = {}): DatosVentaMetrica {
  return { id: "pedido-1", orderNumber: "LB-1001", status: "CONFIRMED", paymentConfirmedAt: "2026-12-07T12:00:00-03:00", total: 250,
    items: [{ productId: "producto-1", sku: "A", name: "Cuaderno", quantity: 1, subtotal: 250, unitCostSnapshot: 80 }], ...cambios };
}

describe("métricas administrativas de pedidos", () => {
  it("calcula rangos calendario de Buenos Aires, semana lunes-domingo y fin de mes", () => {
    const ahora = new Date("2026-12-07T02:00:00.000Z"); // domingo 23:00 en Buenos Aires
    expect(rangoPeriodo("hoy", ahora)).toEqual({ desde: "2026-12-06", hasta: "2026-12-06" });
    expect(rangoPeriodo("semana", ahora)).toEqual({ desde: "2026-11-30", hasta: "2026-12-06" });
    expect(rangoPeriodo("mes", ahora)).toEqual({ desde: "2026-12-01", hasta: "2026-12-06" });
    expect(rangoPeriodo("historico", ahora)).toEqual({ desde: null, hasta: null });
  });

  it("filtra con la fecha de pago local, incluye los extremos y excluye cancelados o históricos sin fecha", () => {
    const pagos = [
      pedido({ id: "limite-inicial", paymentConfirmedAt: "2026-12-07T03:00:00Z" }),
      pedido({ id: "antes", paymentConfirmedAt: "2026-12-07T02:59:59Z" }),
      pedido({ id: "cancelado", status: "CANCELLED" }),
      pedido({ id: "sin-fecha", paymentConfirmedAt: null, status: "COMPLETED" }),
    ];
    expect(filtrarVentasPeriodo(pagos, "hoy", new Date("2026-12-07T15:00:00Z")).map((item) => item.id)).toEqual(["limite-inicial"]);
    expect(filtrarVentasPeriodo(pagos, "historico").map((item) => item.id)).toEqual(["limite-inicial", "antes"]);
  });

  it("calcula ganancia parcial con snapshot, mantiene cero conocido, pérdida y costo desconocido", () => {
    const actual = pedido({ items: [
      { productId: "a", sku: "A", name: "Producto A", quantity: 2, subtotal: 250, unitCostSnapshot: 80 },
      { productId: "b", sku: "B", name: "Producto B", quantity: 1, subtotal: 50, unitCostSnapshot: 0 },
      { productId: "c", sku: "C", name: "Producto C", quantity: 1, subtotal: 40, unitCostSnapshot: 50 },
      { productId: "d", sku: "D", name: "Producto D", quantity: 1, subtotal: 30, unitCostSnapshot: null },
    ] });
    expect(calcularMetricasPedidos([actual])).toMatchObject({ ventas: 1, unidades: 5, gananciaParcial: 130, lineasConCosto: 3, lineasSinCosto: 1, importeSinCosto: 30 });
  });

  it("distingue ganancia completa, parcial, no calculable y períodos sin ventas", () => {
    const parcial = pedido({ items: [
      { productId: "a", sku: null, name: "A", quantity: 1, subtotal: 100, unitCostSnapshot: 60 },
      { productId: "b", sku: null, name: "B", quantity: 1, subtotal: 50, unitCostSnapshot: null },
    ] });
    const completa = pedido({ items: [{ productId: "a", sku: null, name: "A", quantity: 1, subtotal: 100, unitCostSnapshot: 60 }] });
    const noCalculable = pedido({ items: [{ productId: "a", sku: null, name: "A", quantity: 1, subtotal: 100, unitCostSnapshot: null }] });
    const sinVentas = pedido({ status: "CANCELLED" });
    expect(calcularMetricasPedidos([parcial])).toMatchObject({ coberturaCostos: "parcial", ganancia: 40 });
    expect(calcularMetricasPedidos([completa])).toMatchObject({ coberturaCostos: "completa", ganancia: 40 });
    expect(calcularMetricasPedidos([noCalculable])).toMatchObject({ coberturaCostos: "no-calculable", ganancia: null });
    expect(calcularMetricasPedidos([sinVentas])).toMatchObject({ coberturaCostos: "sin-ventas", ganancia: null });
  });

  it("agrupa variantes por producto, hereda huérfanos por SKU y desempata por unidades, importe y nombre", () => {
    const base = pedido({ items: [
      { productId: "vivo", sku: "S1", name: "Zeta", quantity: 1, subtotal: 100, unitCostSnapshot: null },
      { productId: "vivo", sku: "S1", name: "Zeta variante", quantity: 1, subtotal: 80, unitCostSnapshot: null },
      { productId: null, sku: "BORRADO", name: "A histórico", quantity: 1, subtotal: 100, unitCostSnapshot: null },
      { productId: null, sku: "BORRADO", name: "A histórico", quantity: 1, subtotal: 100, unitCostSnapshot: null },
      { productId: null, sku: null, name: "B huérfano", quantity: 2, subtotal: 250, unitCostSnapshot: null },
    ] });
    const metricas = calcularMetricasPedidos([base]);
    expect(metricas.ranking).toEqual([
      { clave: "legacy:B huérfano", nombre: "B huérfano", sku: null, unidades: 2, importe: 250 },
      { clave: "legacy:BORRADO", nombre: "A histórico", sku: "BORRADO", unidades: 2, importe: 200 },
      { clave: "id:vivo", nombre: "Zeta", sku: "S1", unidades: 2, importe: 180 },
    ]);
  });

  it("limita el ranking a cinco y no infiere costo para pedidos cancelados o sin fecha", () => {
    const pedidos = Array.from({ length: 8 }, (_, indice) => pedido({ id: `p-${indice}`, items: [{ productId: `x-${indice}`, sku: null, name: `Producto ${indice}`, quantity: 1, subtotal: 10, unitCostSnapshot: null }] }));
    const metricas = calcularMetricasPedidos([...pedidos, pedido({ id: "cancelado", status: "CANCELLED" }), pedido({ id: "sin-pago", status: "COMPLETED", paymentConfirmedAt: null })]);
    expect(metricas.ventas).toBe(8);
    expect(metricas.ranking).toHaveLength(5);
    expect(metricas.lineasSinCosto).toBe(8);
  });
});
