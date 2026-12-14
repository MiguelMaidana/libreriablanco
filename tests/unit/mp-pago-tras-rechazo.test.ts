import { afterEach, expect, it, vi } from "vitest";
import { procesarWebhookMercadoPago } from "@/services/mercado-pago";

const rpc = vi.hoisted(() => vi.fn().mockResolvedValue({ error: null }));
vi.mock("@/lib/supabase/admin", () => ({ crearClienteAdmin: () => ({ rpc }) }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("procesa dos IDs de pago del mismo checkout con claves independientes y estables", async () => {
  const intento = "11111111-1111-4111-8111-111111111111";
  const pagos = [
    { id: 900001, status: "rejected", status_detail: "cc_rejected_other_reason" },
    { id: 900002, status: "approved", status_detail: "accredited" },
  ];
  vi.stubEnv("MP_TEST_ACCESS_TOKEN", "TEST-ficticio");
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const pago = pagos.find(({ id }) => url === `https://api.mercadopago.com/v1/payments/${id}`);
    if (!pago) throw new Error("Consulta inesperada");
    return Response.json({
      ...pago, external_reference: intento, live_mode: false, currency_id: "ARS",
      transaction_amount: 100, transaction_amount_refunded: 0, refunds: [],
    });
  }));
  for (const id of ["900001", "900002", "900002"]) await procesarWebhookMercadoPago("payment", id);
  expect(rpc.mock.calls).toEqual([pagos[0], pagos[1], pagos[1]].map(({ id, status, status_detail }) => [
    "mp_registrar_pago", {
      p_event_key: `payment:${id}:${status}:0:ARS:${status_detail}`,
      p_payment_id: String(id), p_external_reference: intento, p_status: status,
      p_status_detail: status_detail, p_amount: 100, p_currency: "ARS", p_refunded_amount: 0,
    },
  ]));
});
