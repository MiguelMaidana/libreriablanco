import { createHmac, randomUUID } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/mercado-pago/webhook/route";
import { conciliarPedidoParaCancelacion } from "@/services/mercado-pago";

const admin = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ crearClienteAdmin: () => admin }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

it("H-01: consulta contracargos con el X-Caller-Id requerido por el contrato oficial", async () => {
  const clave = randomUUID();
  const ts = Date.now();
  vi.stubEnv("MP_TEST_ACCESS_TOKEN", "TEST-ficticio-qa-cruzado");
  vi.stubEnv("MP_WEBHOOK_SECRET", clave);
  const peticiones: Headers[] = [];
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (input, init) => {
    const url = String(input);
    if (url.endsWith("/users/me")) return Response.json({ id: 991, tags: ["test_user"] });
    if (url.endsWith("/v1/chargebacks/123")) {
      const headers = new Headers(init?.headers);
      peticiones.push(headers);
      // Contrato publicado: seller ID del dueño de la credencial. Sin cuentas ni llamadas reales.
      if (headers.get("X-Caller-Id") !== "991") {
        return Response.json({ error: "missing_caller_id" }, { status: 400 });
      }
      return Response.json({ id: "123", payments: [456, 789], amount: 100, currency: "ARS" });
    }
    throw new Error("Petición inesperada en el doble del proveedor");
  }));
  admin.rpc.mockResolvedValue({ error: null });
  const digest = createHmac("sha256", clave).update(`id:123;request-id:qa;ts:${ts};`).digest("hex");
  const respuesta = await POST(new Request("https://tienda.example/webhook?type=topic_chargebacks_wh&data.id=123", {
    method: "POST",
    headers: { "x-request-id": "qa", "x-signature": `ts=${ts},v1=${digest}` },
  }));
  expect(peticiones).toHaveLength(1);
  expect.soft(peticiones[0].get("X-Caller-Id")).toBe("991");
  expect.soft(respuesta.status).toBe(200);
  expect.soft(admin.rpc).toHaveBeenCalledTimes(2);
});

it.each(["pending", "in_process"])("C-02: un cobro guardado %s nunca vence ni permite cancelar", async (estado) => {
  vi.stubEnv("MP_TEST_ACCESS_TOKEN", "TEST-ficticio-qa-cruzado");
  const intento = {
    id: "aaaaaaaa-1212-4000-8000-000000000001", status: "pending", payment_id: "456",
    created_at: "2020-01-01T00:00:00Z", updated_at: "2020-01-01T00:00:00Z",
  };
  const consulta = {
    select: () => consulta, eq: () => consulta, order: () => consulta,
    maybeSingle: () => ({ data: { payment_method: "MERCADO_PAGO" } }),
    get data() { return [intento]; },
  };
  admin.from.mockReturnValue(consulta);
  admin.rpc.mockResolvedValue({ error: null });
  vi.stubGlobal("fetch", vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ results: [], paging: { total: 0, offset: 0 } }))
    .mockResolvedValueOnce(Response.json({
      id: 456, external_reference: intento.id, status: estado, live_mode: false,
      transaction_amount: 100, currency_id: "ARS",
    })));
  await expect(conciliarPedidoParaCancelacion("pedido-qa")).rejects.toThrow("mp_conciliacion_pendiente");
  expect(admin.rpc).toHaveBeenCalledExactlyOnceWith("mp_registrar_pago", expect.objectContaining({
    p_payment_id: "456", p_status: estado,
  }));
});
