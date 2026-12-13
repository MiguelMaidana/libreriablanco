import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { buscarPagoPendienteMercadoPago } from "@/services/mercado-pago";

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ crearClienteAdmin: () => ({ rpc: mocks.rpc }) }));

const id = "dddddddd-1212-4000-8000-000000000001";
const token = "dddddddd-1212-4000-8000-000000000002";
let estado: string;
let paymentId: string | null;
let cancelled: boolean;
let createdAt: string;

beforeEach(() => {
  vi.clearAllMocks();
  estado = "uncertain";
  paymentId = null;
  cancelled = true;
  createdAt = new Date().toISOString();
  vi.stubEnv("MP_TEST_ACCESS_TOKEN", "TEST-ficticio");
  vi.stubEnv("MP_WEBHOOK_SECRET", "ficticio");
  vi.stubEnv("MP_WEBHOOK_URL", "https://tienda.example/webhook");
  vi.stubEnv("MP_RETURN_URL_BASE", "https://tienda.example");
  mocks.rpc.mockImplementation(async (nombre: string, args: Record<string, unknown>) => {
    if (nombre === "mp_pagos_abiertos_por_email") return { error: null, data:
      ["uncertain", "pending", "approved"].includes(estado) ? [{
        id, public_token: token, order_number: "LB-99001", status: estado,
        payment_id: paymentId, cancelled, created_at: createdAt,
        updated_at: "2026-12-12T12:00:00.000Z",
      }] : [],
    };
    if (nombre === "mp_vencer_intento_sin_pago") estado = "failed";
    else if (nombre === "mp_registrar_pago") {
      estado = String(args.p_status);
      paymentId = String(args.p_payment_id);
    } else throw new Error("RPC inesperada: " + nombre);
    return { data: null, error: null };
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each([
  { cancelado: true, antiguo: false, falla: false, libera: true },
  { cancelado: false, antiguo: true, falla: false, libera: true },
  { cancelado: false, antiguo: true, falla: true, libera: false },
  { cancelado: false, antiguo: false, falla: false, libera: false },
])("QA: lookup completo de uncertain %o", async ({ cancelado, antiguo, falla, libera }) => {
  cancelled = cancelado;
  if (antiguo) createdAt = new Date(Date.now() - 31 * 60_000).toISOString();
  const fetcher = vi.fn().mockResolvedValue(Response.json({
    results: [], paging: { total: 0, offset: 0, limit: 10 },
  }, { status: falla ? 503 : 200 }));
  vi.stubGlobal("fetch", fetcher);
  const resultado = await buscarPagoPendienteMercadoPago("qa@example.com");
  expect(resultado).toEqual(libera ? null : { tipo: "pago-pendiente", numeroPedido: "LB-99001", token });
  expect(mocks.rpc.mock.calls.some(([nombre]) => nombre === "mp_vencer_intento_sin_pago")).toBe(libera);
  expect(fetcher).toHaveBeenCalledTimes(cancelado || antiguo ? 1 : 0);
});

it.each(["pending", "approved"])(
  "QA H-02: concilia cancelado %s y detecta una devolución aunque no llegue el webhook",
  async (inicial) => {
    estado = inicial;
    paymentId = "990001";
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({
        results: [{ id: 990001, external_reference: id, status: "refunded" }],
        paging: { total: 1, offset: 0, limit: 10 },
      }))
      .mockResolvedValueOnce(Response.json({
        id: 990001, external_reference: id, status: "refunded", live_mode: false,
        transaction_amount: 100, currency_id: "ARS",
      }));
    vi.stubGlobal("fetch", fetcher);
    const resultado = await buscarPagoPendienteMercadoPago("qa@example.com");
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(mocks.rpc).toHaveBeenCalledWith("mp_registrar_pago", expect.objectContaining({
      p_payment_id: "990001", p_status: "refunded",
    }));
    expect(resultado).toBeNull();
  },
);
