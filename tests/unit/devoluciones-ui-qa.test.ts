import { beforeEach, expect, it, vi } from "vitest";

const dobles = vi.hoisted(() => {
  const consulta = {
    select: vi.fn(), eq: vi.fn(), order: vi.fn(), range: vi.fn(), in: vi.fn(),
  };
  return { consulta, permiso: vi.fn(), from: vi.fn(), rpc: vi.fn() };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/sesion", () => ({ exigirPermiso: dobles.permiso }));
vi.mock("@/lib/supabase/admin", () => ({
  crearClienteAdmin: () => ({ from: dobles.from, rpc: dobles.rpc }),
}));
vi.mock("@/services/mercado-pago", () => ({ conciliarPedidoParaCancelacion: vi.fn() }));

import { cargarDevoluciones, marcarDevolucionHecha } from "@/services/admin-pedidos";
import { listarDevoluciones } from "@/services/admin-pedidos-datos";

beforeEach(() => {
  vi.resetAllMocks();
  dobles.from.mockReturnValue(dobles.consulta);
  for (const metodo of ["select", "eq", "order"] as const) {
    dobles.consulta[metodo].mockReturnValue(dobles.consulta);
  }
  dobles.consulta.range.mockResolvedValue({ data: [], error: null, count: 21 });
  dobles.permiso.mockResolvedValue({ perfil: { id: "actor-qa" }, permisos: new Set(["ORDERS:VIEW"]) });
});

it("QA: VIEW permite leer Hechas sin REFUND y no ejecuta escrituras", async () => {
  expect(await cargarDevoluciones("DONE", 2)).toMatchObject({
    ok: true, data: { pagina: 2, totalPaginas: 2, total: 21 },
  });
  expect(dobles.permiso).toHaveBeenCalledWith("ORDERS", "VIEW");
  expect(dobles.rpc).not.toHaveBeenCalled();
});

it("QA: sin VIEW no consulta ni expone datos del historial", async () => {
  dobles.permiso.mockResolvedValue(null);
  expect(await cargarDevoluciones("DONE", 1)).toEqual({ ok: false, codigo: "sin_permiso" });
  expect(dobles.from).not.toHaveBeenCalled();
});

it("QA: sin REFUND el cierre no llega al RPC", async () => {
  dobles.permiso.mockResolvedValue(null);
  expect(await marcarDevolucionHecha({
    id: "aaaaaaaa-0000-4000-8000-000000000001", referencia: "OP-QA",
  })).toMatchObject({ ok: false, codigo: "sin_permiso" });
  expect(dobles.permiso).toHaveBeenCalledWith("ORDERS", "REFUND");
  expect(dobles.rpc).not.toHaveBeenCalled();
});

it.each(["DONE", "PENDING"] as const)("QA: orden estable y rango de la segunda página para %s", async estado => {
  await listarDevoluciones(estado, 2);
  expect(dobles.consulta.eq).toHaveBeenCalledWith("status", estado);
  expect(dobles.consulta.order.mock.calls).toEqual([
    [estado === "DONE" ? "completed_at" : "created_at", { ascending: estado === "PENDING" }],
    ["id", { ascending: true }],
  ]);
  expect(dobles.consulta.range).toHaveBeenCalledWith(20, 39);
});

it("QA: resuelve responsables en lote y no devuelve email ni documentos", async () => {
  dobles.consulta.range.mockResolvedValue({ error: null, count: 2, data: [
    { id: "r1", order_id: "p1", amount: "123.50", payment_method: "BANK_TRANSFER",
      created_at: "2026-12-10T10:00:00Z", completed_at: "2026-12-14T10:00:00Z",
      completed_by: "actor-qa", completion_origin: "ADMIN", completion_reference: "OP-QA",
      orders: { order_number: "LB-QA", contact_first_name: "Ana", contact_last_name: "Prueba" } },
    { id: "r2", order_id: "p2", amount: "100", payment_method: "MERCADO_PAGO",
      created_at: "2026-12-10T10:00:00Z", completed_at: "2026-12-13T10:00:00Z",
      completed_by: null, completion_origin: "MERCADO_PAGO", completion_reference: "MP-QA",
      orders: [{ order_number: "LB-QA2", contact_first_name: "Luis", contact_last_name: "Prueba" }] },
  ] });
  dobles.consulta.in.mockResolvedValue({ data: [{ id: "actor-qa", full_name: "Operador QA" }], error: null });
  const resultado = await listarDevoluciones("DONE", 1);
  expect(resultado.items[0]).toMatchObject({ cliente: "Ana Prueba", completadaPor: "Operador QA", importe: 123.5 });
  expect(resultado.items[1]).toMatchObject({ origen: "MERCADO_PAGO", completadaPor: null });
  expect(dobles.consulta.in).toHaveBeenCalledExactlyOnceWith("id", ["actor-qa"]);
  const seleccion = dobles.consulta.select.mock.calls.map(llamada => llamada[0]).join(" ");
  expect(seleccion).not.toMatch(/email|phone|document|billing|\*/i);
});
