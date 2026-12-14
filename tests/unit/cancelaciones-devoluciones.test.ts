import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { validarCancelacionPedido } from "@/lib/validations/admin-pedidos";
import { normalizarPermisos, esCodigoPermiso, PERMISOS_SUPERADMIN } from "@/utils/permisos";
import { procesarWebhookMercadoPago } from "@/services/mercado-pago";

const mpMocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ crearClienteAdmin: () => ({ rpc: mpMocks.rpc }) }));

const pedidoId = "dddddddd-1212-4000-8000-000000000001";

describe("cancelación administrativa", () => {
  it("acepta motivo del catálogo y confirmación expresa", () => {
    expect(validarCancelacionPedido({ pedidoId, version: 2, motivoCodigo: "CUSTOMER_WITHDRAWAL", confirmar: true })).toMatchObject({
      ok: true, datos: { motivo: "Arrepentimiento del cliente", confirmar: true, solicitudId: null },
    });
  });

  it("requiere texto para Otro y rechaza la ausencia de confirmación", () => {
    expect(validarCancelacionPedido({ pedidoId, version: 1, motivoCodigo: "OTHER", confirmar: true }).ok).toBe(false);
    expect(validarCancelacionPedido({ pedidoId, version: 1, motivoCodigo: "OTHER", motivo: "Duplicado", confirmar: false }).ok).toBe(false);
  });

  it("rechaza códigos fuera del catálogo y vínculos mal formados", () => {
    expect(validarCancelacionPedido({ pedidoId, version: 1, motivoCodigo: "INVENTADO", confirmar: true }).ok).toBe(false);
    expect(validarCancelacionPedido({ pedidoId, version: 1, motivoCodigo: "OTHER", motivo: "Otro", confirmar: true, solicitudId: "mal" }).ok).toBe(false);
  });
});

describe("permiso de devoluciones", () => {
  it("es una acción exclusiva de Pedidos y requiere Ver al normalizar", () => {
    expect(esCodigoPermiso("ORDERS:REFUND")).toBe(true);
    expect(esCodigoPermiso("PRODUCTS:REFUND")).toBe(false);
    expect([...normalizarPermisos(["ORDERS:REFUND"])]).toEqual(["ORDERS:REFUND", "ORDERS:VIEW"]);
    expect(PERMISOS_SUPERADMIN.has("ORDERS:REFUND")).toBe(true);
  });
});

describe("evidencia de devoluciones Mercado Pago", () => {
  const intentoId = "dddddddd-1212-4000-8000-000000000001";

  beforeEach(() => {
    vi.clearAllMocks();
    mpMocks.rpc.mockResolvedValue({ data: null, error: null });
    vi.stubEnv("MP_TEST_ACCESS_TOKEN", "TEST-ficticio");
    vi.stubEnv("MP_WEBHOOK_SECRET", "ficticio");
    vi.stubEnv("MP_WEBHOOK_URL", "https://tienda.example/webhook");
    vi.stubEnv("MP_RETURN_URL_BASE", "https://tienda.example");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each(["in_process", "settled", "reimbursed"])("el detalle de contracargo %s no inventa importe", async (statusDetail) => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({
      id: 234, status: "charged_back", status_detail: statusDetail, external_reference: intentoId,
      transaction_amount: 12000, currency_id: "ARS",
    }));
    vi.stubGlobal("fetch", fetcher);
    await procesarWebhookMercadoPago("payment", "234");
    expect(String(fetcher.mock.calls[0][0])).toBe("https://api.mercadopago.com/v1/payments/234");
    expect(mpMocks.rpc).toHaveBeenCalledExactlyOnceWith("mp_registrar_pago", {
      p_event_key: `payment:234:charged_back:sin-evidencia:ARS:${statusDetail}`,
      p_payment_id: "234", p_external_reference: intentoId, p_status: "charged_back", p_amount: 12000,
      p_currency: "ARS", p_status_detail: statusDetail, p_refunded_amount: null,
    });
  });

  it("un contracargo sin esquema de importe confirmado envía null a la RPC de incidencias", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (input) => Response.json(String(input).endsWith("/users/me")
      ? { id: 991, tags: ["test_user"] } : {
      id: 51, status: "reimbursed", payment_id: 234, amount: 12000, currency_id: "ARS",
    })));
    await procesarWebhookMercadoPago("topic_chargebacks_wh", "51");
    expect(mpMocks.rpc).toHaveBeenCalledExactlyOnceWith("mp_registrar_incidencia", {
      p_event_key: "topic_chargebacks_wh:51:234:reimbursed", p_topic: "topic_chargebacks_wh", p_incident_id: "51",
      p_payment_id: "234", p_status: "reimbursed", p_incident_amount: null, p_currency: null,
    });
  });

  it.each([
    { caso: "total", pago: { id: 234, status: "refunded", status_detail: "refunded", external_reference: intentoId, transaction_amount: 12000, transaction_amount_refunded: 12000, currency_id: "ARS" }, estado: "refunded", detalle: "refunded", monto: 12000, moneda: "ARS" },
    { caso: "parcial", pago: { id: 234, status: "approved", status_detail: "partially_refunded", external_reference: intentoId, transaction_amount: 12000, transaction_amount_refunded: 5000, currency_id: "ARS" }, estado: "approved", detalle: "partially_refunded", monto: 5000, moneda: "ARS" },
    { caso: "evidencia ausente", pago: { id: 234, status: "refunded", external_reference: intentoId, transaction_amount: 12000, currency_id: "ARS" }, estado: "refunded", detalle: null, monto: null, moneda: "ARS" },
    { caso: "pago adicional", pago: { id: 235, status: "refunded", status_detail: "refunded", external_reference: intentoId, transaction_amount: 12000, transaction_amount_refunded: 12000, currency_id: "ARS" }, estado: "refunded", detalle: "refunded", monto: 12000, moneda: "ARS" },
    { caso: "moneda distinta", pago: { id: 234, status: "refunded", status_detail: "refunded", external_reference: intentoId, transaction_amount: 12000, transaction_amount_refunded: 12000, currency_id: "USD" }, estado: "refunded", detalle: "refunded", monto: 12000, moneda: "USD" },
  ])("transmite evidencia exacta a la RPC para $caso", async ({ pago, estado, detalle, monto, moneda }) => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json(pago));
    vi.stubGlobal("fetch", fetcher);
    await procesarWebhookMercadoPago("payment", String(pago.id));
    expect(String(fetcher.mock.calls[0][0])).toBe(`https://api.mercadopago.com/v1/payments/${pago.id}`);
    expect(mpMocks.rpc).toHaveBeenCalledExactlyOnceWith("mp_registrar_pago", {
      p_event_key: `payment:${pago.id}:${pago.status}:${monto ?? "sin-evidencia"}:${moneda}:${detalle ?? ""}`,
      p_payment_id: String(pago.id), p_external_reference: intentoId, p_status: estado,
      p_amount: 12000, p_currency: moneda, p_status_detail: detalle, p_refunded_amount: monto,
    });
  });
});
