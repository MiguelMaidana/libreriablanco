import { createHmac, randomUUID } from "node:crypto";
import { POST } from "@/app/api/mercado-pago/webhook/route";
import { afterEach, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin", () => ({ crearClienteAdmin: () => ({ rpc }) }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rpc.mockReset();
});

const caso = "217000061307271001";
function notificar(tema = "topic_chargebacks_wh") {
  const materialHmac = randomUUID();
  vi.stubEnv("MP_WEBHOOK_SECRET", materialHmac);
  vi.stubEnv("MP_TEST_ACCESS_TOKEN", "TEST-ficticio");
  const ts = Date.now();
  const digest = createHmac("sha256", materialHmac).update(`id:${caso};request-id:qa;ts:${ts};`).digest("hex");
  return POST(new Request(`https://tienda.example/webhook?type=${tema}&data.id=${caso}`, {
    method: "POST", headers: { "x-request-id": "qa", "x-signature": `ts=${ts},v1=${digest}` },
    body: JSON.stringify({ data: { payment_id: 777 } }),
  }));
}

it("registra cada pago una sola vez por entrega y conserva las claves tras fallo parcial", async () => {
  const fetcher = vi.fn(async () => Response.json({ id: Number(caso), payments: [123, "123", "456"], amount: 100, currency: "ARS" }));
  vi.stubGlobal("fetch", fetcher);
  rpc.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: new Error("fallo") }).mockResolvedValue({ error: null });
  expect((await notificar()).status).toBe(503);
  expect((await notificar()).status).toBe(200);
  expect(fetcher).toHaveBeenCalledWith(expect.stringContaining("/v1/chargebacks/" + caso), expect.anything());
  const args = rpc.mock.calls.map(([, entrada]) => entrada);
  expect(args.map((a) => a.p_payment_id)).toEqual(["123", "456", "123", "456"]);
  expect(args.slice(0, 2)).toEqual(args.slice(2));
  expect(args[0].p_event_key).not.toBe(args[1].p_event_key);
  for (const a of args) expect(a).toMatchObject({ p_incident_id: caso, p_incident_amount: null, p_currency: null });
});

it("valida todos los identificadores antes de escribir", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ id: caso, payments: [123, "x"] })));
  expect((await notificar()).status).toBe(503);
  expect(rpc).not.toHaveBeenCalled();
});

it.each(["topic_chargebacks_wh", "topic_claims_integration_wh"])("resuelve un único pago para %s", async (tema) => {
  const recurso = tema === "topic_chargebacks_wh" ? { payments: ["321"] } : { resource: "payment", resource_id: 321 };
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ id: caso, ...recurso })));
  rpc.mockResolvedValue({ error: null });
  expect((await notificar(tema)).status).toBe(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith("mp_registrar_incidencia", expect.objectContaining({ p_payment_id: "321" }));
});
