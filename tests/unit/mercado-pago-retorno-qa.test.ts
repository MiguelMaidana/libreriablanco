import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/(store)/checkout/actions", () => ({
  consultarEstadoPagoAction: vi.fn(), reintentarPagoMercadoPagoAction: vi.fn(),
}));
vi.mock("@/lib/carrito/useCarrito", () => ({ useCarrito: () => ({ cargado: true }) }));
import { EstadoPagoMercadoPago } from "@/app/(store)/compra-exitosa/EstadoPagoMercadoPago";
import type { EstadoPagoPublico } from "@/types/mercado-pago";

function representar(cambios: Partial<EstadoPagoPublico> = {}) {
  return renderToStaticMarkup(createElement(EstadoPagoMercadoPago, { inicial: {
    token: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", orderNumber: "LB-98001", total: 100,
    paymentMethod: "MERCADO_PAGO", orderStatus: "NEW", paymentStatus: "pending", canRetry: false,
    ...cambios,
  } }));
}

describe("QA del estado visible al retornar de Mercado Pago", () => {
  it("muestra pendiente sin ofrecer otro intento", () => {
    const html = representar();
    expect(html).toContain("Estamos verificando tu pago");
    expect(html).not.toContain("Reintentar pago");
  });

  it.each([
    ["refunded", "devolución"], ["charged_back", "contracargo"],
  ] as const)("hace visible %s aunque el pedido conserve Confirmado", (paymentStatus, texto) => {
    const html = representar({ orderStatus: "CONFIRMED", paymentStatus });
    expect(html).toContain(texto);
    expect(html).not.toContain("Pago aprobado");
  });

  it("un pedido Finalizado con pago aprobado no aparece pendiente de verificación", () => {
    const html = representar({ orderStatus: "COMPLETED", paymentStatus: "approved" });
    expect(html).not.toContain("Estamos verificando tu pago");
  });

  it("un pedido Cancelado conserva su estado visible ante una aprobación tardía", () => {
    const html = representar({ orderStatus: "CANCELLED", paymentStatus: "approved" });
    expect(html).toMatch(/cancelado/i);
    expect(html).not.toContain("Estamos verificando tu pago");
  });
});
