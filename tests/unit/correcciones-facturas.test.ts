import { expect, it, vi } from "vitest";
import { listarFacturas } from "@/services/admin-facturas-datos";

const mocks = vi.hoisted(() => ({ permiso: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/auth/sesion", () => ({ exigirPermiso: mocks.permiso }));
vi.mock("@/lib/supabase/admin", () => ({ crearClienteAdmin: () => ({ from: mocks.from }) }));

function simular(cantidad: number, falla = false) {
  mocks.permiso.mockResolvedValue({});
  const facturas = Array.from({ length: cantidad }, (_, i) => ({
    id: cantidad - i, created_at: "2026-12-10", order_id: String(cantidad - i), status: "authorized", total: "100",
  }));
  mocks.from.mockImplementation((tabla: string) => {
    const orden: string[] = [];
    const query = {
      get data() { return facturas.slice(0, 1000); },
      select() { return query; },
      order(campo: string, opciones: { ascending: boolean }) {
        expect(opciones.ascending).toBe(false);
        orden.push(campo);
        return query;
      },
      range(inicio: number, fin: number) {
        expect(orden).toEqual(["created_at", "id"]);
        return { data: facturas.slice(inicio, Math.min(inicio + 1000, fin + 1)), error: falla && inicio > 0 ? { code: "fallo" } : null };
      },
      in(_: string, ids: string[]) {
        expect(tabla).toBe("orders");
        expect(ids.length).toBeLessThanOrEqual(50);
        return { data: ids.map((id) => ({ id, order_number: "LB-" + id })).reverse(), error: null };
      },
    };
    return query;
  });
}

it("pagina facturas empatadas y mantiene el orden al asociar números", async () => {
  simular(1001);
  const indice = await listarFacturas();
  expect(indice?.map((fila) => fila.orderNumber)).toEqual(Array.from({ length: 1001 }, (_, i) => "LB-" + (1001 - i)));
});

it("verifica permisos y evita resultados parciales", async () => {
  mocks.from.mockClear();
  mocks.permiso.mockResolvedValue(null);
  expect(await listarFacturas()).toBeNull();
  expect(mocks.permiso).toHaveBeenCalledWith("INVOICES", "VIEW");
  expect(mocks.from).not.toHaveBeenCalled();
  simular(0);
  expect(await listarFacturas()).toEqual([]);
  simular(1001, true);
  await expect(listarFacturas()).rejects.toThrow();
});
