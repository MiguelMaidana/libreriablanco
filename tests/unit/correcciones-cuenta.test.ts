import { crearClienteMercadoPago } from "@/lib/mercado-pago/cliente";
import { procesarWebhookMercadoPago } from "@/services/mercado-pago";
import { afterEach, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin", () => ({ crearClienteAdmin: () => ({ rpc }) }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rpc.mockReset();
});

it("comparte verificaciones, descarta errores y conserva solo el éxito", async () => {
  const fetcher = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({ tags: ["user_info_verified"] }))
    .mockResolvedValueOnce(Response.json({ tags: ["test_user"] }));
  vi.stubEnv("MP_TEST_ACCESS_TOKEN", "TEST-ficticio");
  const cliente = crearClienteMercadoPago({ fetcher });
  await expect(Promise.all([cliente.esCuentaDePrueba(), cliente.esCuentaDePrueba()])).rejects.toMatchObject({ transitorio: true });
  expect(fetcher).toHaveBeenCalledTimes(1);
  await expect(cliente.esCuentaDePrueba()).rejects.toMatchObject({ transitorio: true });
  expect(await cliente.esCuentaDePrueba()).toBe(false);
  expect(await cliente.esCuentaDePrueba()).toBe(true);
  expect(await cliente.esCuentaDePrueba()).toBe(true);
  expect(fetcher).toHaveBeenCalledTimes(4);
});

it("un error de verificación con live_mode no genera un falso pago real", async () => {
  vi.stubEnv("MP_TEST_ACCESS_TOKEN", "TEST-ficticio");
  const pago = { id: 123, status: "approved", live_mode: true, currency_id: "ARS", transaction_amount: 100 };
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json(pago)).mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json(pago)).mockResolvedValueOnce(Response.json({ tags: ["test_user"] })));
  rpc.mockResolvedValue({ error: null });
  await expect(procesarWebhookMercadoPago("payment", "123")).rejects.toMatchObject({ transitorio: true });
  expect(rpc).not.toHaveBeenCalled();
  await procesarWebhookMercadoPago("payment", "123");
  expect(rpc).toHaveBeenCalledExactlyOnceWith("mp_registrar_pago", expect.objectContaining({ p_payment_id: "123" }));
});
