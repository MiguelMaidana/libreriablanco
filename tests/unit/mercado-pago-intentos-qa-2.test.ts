import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { buscarPagoPendienteMercadoPago, conciliarIntentoMercadoPago } from "@/services/mercado-pago";
import { AvisoPagoEnCurso } from "@/components/store/AvisoPagoEnCurso";

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ crearClienteAdmin: () => ({ rpc: mocks.rpc }) }));

const id = "dddddddd-1212-4000-8000-000000000003";
const token = "dddddddd-1212-4000-8000-000000000004";
const intento = {
  id, public_token: token, order_number: "LB-99002", status: "approved" as const,
  payment_id: "990002", cancelled: true,
  created_at: "2020-01-01T00:00:00.000Z", updated_at: "2026-12-12T12:00:00.000Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("MP_TEST_ACCESS_TOKEN", "TEST-ficticio");
  vi.stubEnv("MP_WEBHOOK_SECRET", "ficticio");
  vi.stubEnv("MP_WEBHOOK_URL", "https://tienda.example/webhook");
  vi.stubEnv("MP_RETURN_URL_BASE", "https://tienda.example");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each(["vacio", "error", "approved", "charged_back"])(
  "QA vuelta 2: conserva el dinero y el aviso al consultar aprobado cancelado (%s)",
  async (respuesta) => {
    let abierto = true;
    mocks.rpc.mockImplementation(async (nombre: string, args: Record<string, unknown>) => {
      if (nombre === "mp_pagos_abiertos_por_email") return { data: abierto ? [intento] : [], error: null };
      if (nombre === "mp_registrar_pago") {
        if (args.p_status === "charged_back") abierto = false;
        return { data: null, error: null };
      }
      throw new Error("RPC no esperada: " + nombre);
    });
    const conPago = respuesta === "approved" || respuesta === "charged_back";
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({
      results: conPago ? [{ id: 990002, external_reference: id, status: respuesta }] : [],
      paging: { total: conPago ? 1 : 0, offset: 0, limit: 10 },
    }, { status: respuesta === "error" ? 503 : 200 }));
    if (conPago) fetcher.mockResolvedValueOnce(Response.json({
      id: 990002, external_reference: id, status: respuesta, live_mode: false,
      status_detail: respuesta === "charged_back" ? "reimbursed" : "accredited",
      transaction_amount: 100, currency_id: "ARS",
    }));
    vi.stubGlobal("fetch", fetcher);
    const resultado = await buscarPagoPendienteMercadoPago("qa@example.com");
    expect(fetcher).toHaveBeenCalledTimes(conPago ? 2 : 1);
    expect(mocks.rpc.mock.calls.some(([nombre]) => nombre === "mp_vencer_intento_sin_pago")).toBe(false);
    expect(resultado).toEqual(respuesta === "charged_back" ? null : {
      tipo: "pago-pendiente", numeroPedido: "LB-99002", token, pedidoCancelado: true,
    });
    if (conPago) expect(mocks.rpc).toHaveBeenCalledWith("mp_registrar_pago", expect.objectContaining({
      p_payment_id: "990002", p_status: respuesta,
    }));
  },
);

it.each([null, "990002"])("QA vuelta 2: approved nunca vence aunque sea antiguo y payment_id sea %s", async (payment_id) => {
  const deps = { buscarPagos: vi.fn().mockResolvedValue([]), procesarPago: vi.fn(), vencer: vi.fn() };
  await conciliarIntentoMercadoPago({ ...intento, payment_id }, deps);
  expect(deps.vencer).not.toHaveBeenCalled();
});

it.each([null, "", "javascript:alert(1)", "+54 11 5555 0123"])(
  "QA vuelta 2: WhatsApp inválido (%s) deriva a contacto sin enlace externo",
  (numeroWhatsApp) => {
    const html = renderToStaticMarkup(createElement(AvisoPagoEnCurso, {
      pago: { tipo: "pago-pendiente", numeroPedido: "LB-99002", token, pedidoCancelado: true },
      numeroWhatsApp, plantillaGeneral: "Consulta",
    }));
    expect(html).toContain('href="/contacto"');
    expect(html).not.toContain("https://wa.me/");
    expect(html).not.toContain("Retomalo");
    expect(html).not.toContain("esperá unos minutos");
  },
);

it("QA vuelta 2: codifica la plantilla y el pedido sin enviar el token público por WhatsApp", () => {
  const plantilla = 'Hola & consulta #1?\n<script>alert("prueba")</script>';
  const html = renderToStaticMarkup(createElement(AvisoPagoEnCurso, {
    pago: { tipo: "pago-pendiente", numeroPedido: "LB-99002", token, pedidoCancelado: true },
    numeroWhatsApp: "541155550123", plantillaGeneral: plantilla,
  }));
  const enlaces = [...html.matchAll(/href="([^"]+)"/g)].map((enlace) => enlace[1]);
  const whatsapp = new URL(enlaces.find((enlace) => enlace.startsWith("https://wa.me/"))!);
  expect(whatsapp.hostname).toBe("wa.me");
  expect(whatsapp.pathname).toBe("/541155550123");
  expect(whatsapp.searchParams.get("text")).toBe(plantilla + "\nPedido LB-99002");
  expect(whatsapp.toString()).not.toContain(token);
  expect(html).not.toContain("<script>");
  expect(html).toContain('target="_blank" rel="noopener noreferrer"');
});
