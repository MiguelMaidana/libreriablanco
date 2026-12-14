import { expect, it, vi } from "vitest";
import { obtenerMetricasPedidos } from "@/services/admin-pedidos-datos";

const from = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin", () => ({ crearClienteAdmin: () => ({ from }) }));

function simular(cantidad: number, falla = false) {
  const pedidos = Array.from({ length: cantidad }, (_, i) => ({
    id: String(i), order_number: "LB-" + i, status: "CONFIRMED", total: "2", payment_confirmed_at: "2026-12-10",
  }));
  const lineas = Array.from({ length: 1002 }, (_, i) => ({
    order_id: i === 1001 ? "1000" : "0", product_id: null, sku_snapshot: null, product_name_snapshot: "Papel",
    subtotal: "2", quantity: 2, unit_cost_snapshot: "0.5",
  }));
  const campos: string[] = [];
  const fechas: string[] = [];
  const consultas = vi.fn();
  from.mockImplementation((tabla: string) => {
    let ids: string[] = [];
    const query = {
      get data() { return pedidos.slice(0, 1000); },
      eq(_: string, id: string) { return { data: lineas.filter((fila) => fila.order_id === id).slice(0, 1000) }; },
      select(valor: string) { if (tabla === "order_items") campos.push(valor); return query; },
      in(campo: string, valores: string[]) {
        if (campo === "order_id") {
          expect(valores.length).toBeLessThanOrEqual(50);
          ids = valores;
        }
        return query;
      },
      order(campo: string) { expect(campo).toBe("id"); return query; },
      gte(_: string, fecha: string) { fechas.push(fecha); return query; },
      lt(_: string, fecha: string) { fechas.push(fecha); return query; },
      range(inicio: number, fin: number) {
        consultas();
        const filas = tabla === "orders" ? pedidos : lineas.filter((fila) => ids.includes(fila.order_id));
        return { data: filas.slice(inicio, Math.min(inicio + 1000, fin + 1)), error: falla && inicio > 0 ? { code: "fallo" } : null };
      },
    };
    return query;
  });
  return { campos, fechas, consultas };
}

it.each([true, false])("pagina pedidos y líneas con costo autorizado=%s", async (conCosto) => {
  const { campos, fechas, consultas } = simular(1001);
  const ventas = await obtenerMetricasPedidos("2026-12-01", "2026-12-31", conCosto);
  expect(ventas).toHaveLength(1001);
  expect(ventas.reduce((total, venta) => total + venta.total, 0)).toBe(2002);
  expect(ventas[0].items).toHaveLength(1001);
  expect(ventas[1].items).toEqual([]);
  expect(ventas[1000].items[0]).toMatchObject({ quantity: 2, unitCostSnapshot: conCosto ? 0.5 : null });
  expect(campos.every((campo) => campo.includes("unit_cost_snapshot") === conCosto)).toBe(true);
  expect(fechas).toContain("2026-12-01T00:00:00-03:00");
  expect(fechas).toContain("2027-01-01T00:00:00-03:00");
  expect(consultas.mock.calls.length).toBeLessThan(60);
});

it("distingue una lectura vacía de una incompleta", async () => {
  simular(0);
  expect(await obtenerMetricasPedidos(null, null, false)).toEqual([]);
  simular(1001, true);
  await expect(obtenerMetricasPedidos(null, null, true)).rejects.toThrow();
});
