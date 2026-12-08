import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { crearClienteMercadoPago } from "@/lib/mercado-pago/cliente";

const variablesPrevias = {
  webhook: process.env.MP_WEBHOOK_URL,
  retorno: process.env.MP_RETURN_URL_BASE,
  acceso: process.env.MP_TEST_ACCESS_TOKEN,
};
const credencialSandboxFicticia = "TEST-" + "x".repeat(24);
const credencialActivaFicticia = ["APP", "USR"].join("_") + "-" + "x".repeat(24);

afterEach(() => {
  if (variablesPrevias.webhook === undefined) delete process.env.MP_WEBHOOK_URL;
  else process.env.MP_WEBHOOK_URL = variablesPrevias.webhook;
  if (variablesPrevias.retorno === undefined) delete process.env.MP_RETURN_URL_BASE;
  else process.env.MP_RETURN_URL_BASE = variablesPrevias.retorno;
  if (variablesPrevias.acceso === undefined) delete process.env.MP_TEST_ACCESS_TOKEN;
  else process.env.MP_TEST_ACCESS_TOKEN = variablesPrevias.acceso;
});

describe("cliente HTTP de Mercado Pago", () => {
  it("crea una preferencia con referencia, clave idempotente y enlace sandbox", async () => {
    process.env.MP_WEBHOOK_URL = "https://tienda.example/api/mercado-pago/webhook";
    process.env.MP_RETURN_URL_BASE = "https://tienda.example";
    process.env.MP_TEST_ACCESS_TOKEN = credencialSandboxFicticia;
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json({
        id: "preference-1",
        init_point: "https://www.mercadopago.com.ar/checkout",
        sandbox_init_point: "https://sandbox.mercadopago.com.ar/checkout",
      }),
    );
    const cliente = crearClienteMercadoPago({ fetcher });
    const resultado = await cliente.crearPreferencia({
      attemptId: "11111111-1111-4111-8111-111111111111",
      orderNumber: "LB-1001",
      total: 4500,
      tokenPedido: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    });
    expect(resultado.sandbox_init_point).toBe("https://sandbox.mercadopago.com.ar/checkout");
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, opciones] = fetcher.mock.calls[0];
    expect(url).toBe("https://api.mercadopago.com/checkout/preferences");
    expect(opciones?.headers).toMatchObject({
      Authorization: "Bearer " + credencialSandboxFicticia,
      "X-Idempotency-Key": "11111111-1111-4111-8111-111111111111",
    });
    expect(JSON.parse(String(opciones?.body))).toMatchObject({
      external_reference: "11111111-1111-4111-8111-111111111111",
      items: [{ unit_price: 4500, currency_id: "ARS" }],
    });
  });

  it("rechaza credenciales que no están identificadas como prueba", () => {
    process.env.MP_TEST_ACCESS_TOKEN = credencialActivaFicticia;
    expect(() => crearClienteMercadoPago()).toThrow(
      "debe ser una credencial de prueba",
    );
  });
});
