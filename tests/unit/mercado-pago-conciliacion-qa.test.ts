import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { conciliarPedidoParaCancelacion } from "@/services/mercado-pago";

const mocks = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({
  crearClienteAdmin: () => ({ from: mocks.from, rpc: mocks.rpc }),
}));

const pedidoId = "dddddddd-1212-4000-8000-000000000010";
const intentoId = "dddddddd-1212-4000-8000-000000000011";
const pagoPrincipal = "990010";
const pagoAdicional = "990011";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("MP_TEST_ACCESS_TOKEN", "TEST-ficticio");
  vi.stubEnv("MP_WEBHOOK_SECRET", "secreto-ficticio");
  vi.stubEnv("MP_WEBHOOK_URL", "https://tienda.example/webhook");
  vi.stubEnv("MP_RETURN_URL_BASE", "https://tienda.example");

  const intento = { id: intentoId, status: "approved", payment_id: pagoPrincipal };
  mocks.from.mockImplementation((tabla: string) => {
    if (tabla === "orders") {
      return {
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: { id: pedidoId, payment_method: "MERCADO_PAGO" }, error: null }) }),
        }),
      };
    }
    if (tabla === "mp_payment_attempts") {
      return {
        select: () => ({
          eq: () => ({ order: async () => ({ data: [intento], error: null }) }),
        }),
      };
    }
    throw new Error(`Tabla inesperada: ${tabla}`);
  });
  mocks.rpc.mockResolvedValue({ data: null, error: null });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("QA: descubre y registra un cobro adicional aunque el intento ya tenga el pago principal", async () => {
  const fetcher = vi.fn<typeof fetch>()
    // Forma de /v1/payments/search: los dos pagos tienen el external_reference del intento.
    .mockResolvedValueOnce(Response.json({
      results: [
        { id: Number(pagoPrincipal), external_reference: intentoId, status: "approved" },
        { id: Number(pagoAdicional), external_reference: intentoId, status: "approved" },
      ],
      paging: { total: 2, offset: 0, limit: 10 },
    }))
    // Forma real de /v1/payments/{id}; ambos pagos son cobros completos del mismo pedido.
    .mockResolvedValueOnce(Response.json({
      id: Number(pagoPrincipal), status: "approved", status_detail: "accredited",
      external_reference: intentoId, transaction_amount: 12000, currency_id: "ARS", live_mode: false,
    }))
    .mockResolvedValueOnce(Response.json({
      id: Number(pagoAdicional), status: "approved", status_detail: "accredited",
      external_reference: intentoId, transaction_amount: 12000, currency_id: "ARS", live_mode: false,
    }));
  vi.stubGlobal("fetch", fetcher);

  const snapshot = await conciliarPedidoParaCancelacion(pedidoId);

  expect(fetcher).toHaveBeenCalledTimes(3);
  expect(String(fetcher.mock.calls[0][0])).toContain("/v1/payments/search?");
  expect(String(fetcher.mock.calls[1][0])).toBe(`https://api.mercadopago.com/v1/payments/${pagoPrincipal}`);
  expect(String(fetcher.mock.calls[2][0])).toBe(`https://api.mercadopago.com/v1/payments/${pagoAdicional}`);
  expect(mocks.rpc.mock.calls.filter(([nombre]) => nombre === "mp_registrar_pago").map(([, args]) => args)).toEqual([
    expect.objectContaining({ p_payment_id: pagoPrincipal, p_external_reference: intentoId, p_status: "approved" }),
    expect.objectContaining({ p_payment_id: pagoAdicional, p_external_reference: intentoId, p_status: "approved" }),
  ]);
  // El snapshot conserva el principal; SQL vincula la devolución por historial y registra el segundo pago como incidencia.
  expect(snapshot).toEqual([{ id: intentoId, status: "approved", payment_id: pagoPrincipal }]);
});
