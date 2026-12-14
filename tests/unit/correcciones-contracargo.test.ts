import { createHmac, randomUUID } from "node:crypto";
import { POST } from "@/app/api/mercado-pago/webhook/route";
import { crearClienteMercadoPago } from "@/lib/mercado-pago/cliente";
import { afterEach, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin", () => ({ crearClienteAdmin: () => ({ rpc }) }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rpc.mockReset();
});

const caso = "217000061307271001";
function proveedor(recurso: object) {
  return vi.fn<typeof fetch>(async (input) => Response.json(
    String(input).endsWith("/users/me") ? { id: 991, tags: ["test_user"] } : recurso,
  ));
}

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

it("reutiliza el vendedor verificado y lo envía solo para contracargos", async () => {
  const fetcher = proveedor({ id: caso, payments: [123], payment_id: 123 });
  vi.stubGlobal("fetch", fetcher);
  vi.stubEnv("MP_TEST_ACCESS_TOKEN", "TEST-ficticio");
  rpc.mockResolvedValue({ error: null });
  expect(await crearClienteMercadoPago().esCuentaDePrueba()).toBe(true);
  expect((await notificar()).status).toBe(200);
  expect((await notificar("topic_claims_integration_wh")).status).toBe(200);
  expect(fetcher).toHaveBeenCalledTimes(3);
  expect(new Headers(fetcher.mock.calls[1][1]?.headers).get("X-Caller-Id")).toBe("991");
  expect(new Headers(fetcher.mock.calls[2][1]?.headers).has("X-Caller-Id")).toBe(false);
});

it.each([undefined, "inválido", 0, Number.MAX_SAFE_INTEGER + 1])("reintenta sin escrituras si el vendedor es %s", async (id) => {
  const fetcher = proveedor({ id: caso, payments: [123] })
    .mockResolvedValueOnce(Response.json({ id, tags: ["test_user"] }));
  vi.stubGlobal("fetch", fetcher);
  rpc.mockResolvedValue({ error: null });
  expect((await notificar()).status).toBe(503);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(rpc).not.toHaveBeenCalled();
  expect((await notificar()).status).toBe(200);
  expect(fetcher).toHaveBeenCalledTimes(3);
  expect(rpc).toHaveBeenCalledTimes(1);
});

it("registra cada pago una sola vez por entrega y conserva las claves tras fallo parcial", async () => {
  const fetcher = proveedor({ id: Number(caso), payments: [123, "123", "456"], amount: 100, currency: "ARS" });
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
  vi.stubGlobal("fetch", proveedor({ id: caso, payments: [123, "x"] }));
  expect((await notificar()).status).toBe(503);
  expect(rpc).not.toHaveBeenCalled();
});

it.each(["topic_chargebacks_wh", "topic_claims_integration_wh"])("resuelve un único pago para %s", async (tema) => {
  const recurso = tema === "topic_chargebacks_wh" ? { payments: ["321"] } : { resource: "payment", resource_id: 321 };
  vi.stubGlobal("fetch", proveedor({ id: caso, ...recurso }));
  rpc.mockResolvedValue({ error: null });
  expect((await notificar(tema)).status).toBe(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith("mp_registrar_incidencia", expect.objectContaining({ p_payment_id: "321" }));
});
