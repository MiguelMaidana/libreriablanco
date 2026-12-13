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
  vi.unstubAllEnvs();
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
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ tags: ["test_user"] }))
      .mockImplementation(async () => Response.json({
        id: "preference-1",
        init_point: "https://www.mercadopago.com.ar/checkout",
        sandbox_init_point: "https://sandbox.mercadopago.com.ar/checkout",
      }));
    const cliente = crearClienteMercadoPago({ fetcher });
    const resultado = await cliente.crearPreferencia({
      attemptId: "11111111-1111-4111-8111-111111111111",
      orderNumber: "LB-1001",
      total: 4500,
      tokenPedido: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    });
    expect(resultado.sandbox_init_point).toBe("https://sandbox.mercadopago.com.ar/checkout");
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[0][0]).toBe("https://api.mercadopago.com/users/me");
    const [url, opciones] = fetcher.mock.calls[1];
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

  it("con credenciales APP_USR- de vendedor de prueba redirige al checkout normal (init_point)", async () => {
    vi.stubEnv("MP_MODO_PRUEBA", "true");
    process.env.MP_WEBHOOK_URL = "https://tienda.example/api/mercado-pago/webhook";
    process.env.MP_RETURN_URL_BASE = "https://tienda.example";
    process.env.MP_TEST_ACCESS_TOKEN = credencialActivaFicticia;
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ tags: ["test_user"] }))
      .mockImplementation(async () => Response.json({
        id: "preference-2",
        init_point: "https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=preference-2",
        sandbox_init_point: "https://sandbox.mercadopago.com.ar/checkout/v1/redirect?pref_id=preference-2",
      }));
    const resultado = await crearClienteMercadoPago({ fetcher }).crearPreferencia({
      attemptId: "22222222-2222-4222-8222-222222222222",
      orderNumber: "LB-1002",
      total: 4500,
      tokenPedido: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    });
    // El checkout de sandbox rechaza el login del comprador de prueba con credenciales del modelo actual.
    expect(resultado.sandbox_init_point).toBe("https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=preference-2");
  });

  it("busca los pagos de un intento por referencia externa y devuelve solo ids válidos de esa referencia", async () => {
    process.env.MP_TEST_ACCESS_TOKEN = credencialSandboxFicticia;
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({
      results: [
        { id: 193048024179, external_reference: "33333333-3333-4333-8333-333333333333" },
        { id: 555, external_reference: "otra-referencia" },
      ],
      paging: { total: 2 },
    }));
    const ids = await crearClienteMercadoPago({ fetcher }).buscarPagosPorReferencia("33333333-3333-4333-8333-333333333333");
    expect(ids).toEqual(["193048024179"]);
    expect(String(fetcher.mock.calls[0][0])).toContain("/v1/payments/search?external_reference=33333333-3333-4333-8333-333333333333");
  });

  it("rechaza credenciales que no están identificadas como prueba", () => {
    vi.stubEnv("MP_MODO_PRUEBA", undefined);
    process.env.MP_TEST_ACCESS_TOKEN = credencialActivaFicticia;
    expect(() => crearClienteMercadoPago()).toThrow(
      "debe ser una credencial de prueba",
    );
  });

  it.each(["cuenta real", "API caída"])("bloquea la preferencia y cachea el resultado ante %s", async (caso) => {
    vi.stubEnv("MP_MODO_PRUEBA", "true");
    vi.stubEnv("MP_WEBHOOK_URL", "https://tienda.example/webhook");
    vi.stubEnv("MP_RETURN_URL_BASE", "https://tienda.example");
    const fetcher = vi.fn<typeof fetch>(async () => caso === "cuenta real"
      ? Response.json({ tags: ["user_info_verified"] })
      : new Response(null, { status: 503 }));
    const datos = { attemptId: "intento", orderNumber: "LB-1", total: 1, tokenPedido: "pedido" };

    for (const resultado of await Promise.allSettled([
      crearClienteMercadoPago({ accessToken: credencialActivaFicticia, fetcher }).crearPreferencia(datos),
      crearClienteMercadoPago({ accessToken: credencialActivaFicticia, fetcher }).crearPreferencia(datos),
    ])) {
      expect(resultado).toMatchObject({ status: "rejected", reason: { name: "ErrorMercadoPago" } });
    }
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toBe("https://api.mercadopago.com/users/me");
  });

  it("recupera solo una preferencia con la referencia externa exacta", async () => {
    process.env.MP_TEST_ACCESS_TOKEN = credencialSandboxFicticia;
    // Formato real de la API: la búsqueda devuelve un resumen ({ elements, total }) y el detalle trae los enlaces.
    const fetcher = vi.fn<typeof fetch>(async (entrada) => String(entrada).includes("/checkout/preferences/search")
      ? Response.json({ elements: [{ id: "preference-recovered", external_reference: "11111111-1111-4111-8111-111111111111" }], total: 1, next_offset: 1 })
      : Response.json({
        id: "preference-recovered",
        external_reference: "11111111-1111-4111-8111-111111111111",
        sandbox_init_point: "https://sandbox.mercadopago.com.ar/checkout/recovered",
      }));
    const cliente = crearClienteMercadoPago({ fetcher });

    await expect(cliente.buscarPreferencia("11111111-1111-4111-8111-111111111111")).resolves.toMatchObject({
      id: "preference-recovered",
      external_reference: "11111111-1111-4111-8111-111111111111",
      sandbox_init_point: "https://sandbox.mercadopago.com.ar/checkout/recovered",
    });
    const [url] = fetcher.mock.calls[0];
    expect(String(url)).toContain("/checkout/preferences/search?");
    expect(String(url)).toContain("external_reference=11111111-1111-4111-8111-111111111111");
    expect(String(fetcher.mock.calls[1][0])).toContain("/checkout/preferences/preference-recovered");
  });

  it("mantiene incertidumbre si la referencia coincide con más de una preferencia", async () => {
    process.env.MP_TEST_ACCESS_TOKEN = credencialSandboxFicticia;
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({
      results: [1, 2].map((n) => ({
        id: "preference-" + n,
        external_reference: "11111111-1111-4111-8111-111111111111",
        sandbox_init_point: "https://sandbox.mercadopago.com.ar/checkout/" + n,
      })),
    }));
    const cliente = crearClienteMercadoPago({ fetcher });

    await expect(cliente.buscarPreferencia("11111111-1111-4111-8111-111111111111"))
      .rejects.toThrow("más de una preferencia");
  });

  it("consulta reclamos en el recurso oficial de post-purchase", async () => {
    process.env.MP_TEST_ACCESS_TOKEN = credencialSandboxFicticia;
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({
      id: 231,
      status: "opened",
      type: "cancel_purchase",
      resource: "payment",
      resource_id: 234,
    }));
    const cliente = crearClienteMercadoPago({ fetcher });

    await expect(cliente.obtenerIncidencia("claim", "231")).resolves.toMatchObject({
      id: 231,
      status: "opened",
      resource: "payment",
      resource_id: 234,
    });
    expect(String(fetcher.mock.calls[0][0])).toContain("/post-purchase/v1/claims/231");
  });

  it("lee solo transaction_amount_refunded y descarta evidencia ausente o malformada", async () => {
    process.env.MP_TEST_ACCESS_TOKEN = credencialSandboxFicticia;
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ id: 234, status: "refunded", status_detail: "refunded", external_reference: "intento", transaction_amount: 12000, transaction_amount_refunded: 12000, currency_id: "ARS" }))
      .mockResolvedValueOnce(Response.json({ id: 235, status: "refunded", external_reference: "intento", transaction_amount: 12000, transaction_amount_refunded: "12000", refunds: [{ amount: 12000 }], currency_id: "ARS" }));
    const cliente = crearClienteMercadoPago({ fetcher });
    await expect(cliente.obtenerPago("234")).resolves.toMatchObject({ transaction_amount_refunded: 12000, status_detail: "refunded" });
    await expect(cliente.obtenerPago("235")).resolves.toMatchObject({ transaction_amount_refunded: undefined, status_detail: undefined });
  });
});
