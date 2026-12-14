import { beforeEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { confirmarPedidoAction, iniciarPagoMercadoPagoAction } from "@/app/(store)/checkout/actions";
import CompraExitosaPage from "@/app/(store)/compra-exitosa/page";

const mocks = vi.hoisted(() => ({ pendiente: vi.fn(), confirmar: vi.fn(), estado: vi.fn(), iniciar: vi.fn() }));
vi.mock("@/services/mercado-pago", () => ({
  buscarPagoPendienteMercadoPago: mocks.pendiente,
  obtenerEstadoPagoMercadoPago: mocks.estado,
  iniciarPagoMercadoPago: mocks.iniciar,
  mercadoPagoDisponible: () => true,
}));
vi.mock("@/services/pedidos", () => ({ confirmarPedido: mocks.confirmar }));
vi.mock("@/services/compra-datos", () => ({
  depsReales: {},
  obtenerPedidoPorToken: async () => ({ ok: true, data: { numeroPedido: "LB-1015", total: 100 } }),
}));
vi.mock("@/services/configuracion-compra", () => ({
  obtenerConfiguracionCompra: async () => ({
    ok: true,
    data: {
      numeroWhatsApp: null,
      address: "Dirección del local",
      proofTemplate: "",
      shippingTemplate: "",
      pickupText: "Retirás en el local una vez confirmada la transferencia.",
    },
  }),
  obtenerDatosTransferencia: async () => ({ ok: false }),
}));
vi.mock("@/services/notificaciones-mail", () => ({ notificarPedidoNuevo: vi.fn() }));
vi.mock("@/app/(store)/compra-exitosa/EstadoPagoMercadoPago", () => ({ EstadoPagoMercadoPago: () => null }));

const pendiente = { tipo: "pago-pendiente", numeroPedido: "LB-1015", token: "pedido-ficticio" };
beforeEach(() => vi.resetAllMocks());

it.each([confirmarPedidoAction, iniciarPagoMercadoPagoAction])(
  "omite número y token del pago en curso para el email validado",
  async (accion) => {
    mocks.pendiente.mockResolvedValue(pendiente);
    await expect(accion({ email: " CLIENTE@example.com " })).resolves.toEqual({ tipo: "pago-pendiente" });
    expect(mocks.pendiente).toHaveBeenCalledWith("cliente@example.com");
    expect(mocks.confirmar).not.toHaveBeenCalled();
    expect(mocks.iniciar).not.toHaveBeenCalled();
  },
);

it.each([confirmarPedidoAction, iniciarPagoMercadoPagoAction])("oculta el pedido ante conflicto transaccional", async (accion) => {
  mocks.pendiente.mockResolvedValueOnce(null).mockResolvedValueOnce(pendiente);
  mocks.confirmar.mockResolvedValue({ tipo: "error" });
  await expect(accion({ email: "cliente@example.com" })).resolves.toEqual({ tipo: "pago-pendiente" });
});

it("muestra el retiro para un pago aprobado de Mercado Pago sin instrucciones de transferencia", async () => {
  mocks.estado.mockResolvedValue({ paymentMethod: "MERCADO_PAGO", orderStatus: "CONFIRMED" });
  const html = renderToStaticMarkup(await CompraExitosaPage({
    searchParams: Promise.resolve({ token: "pedido-ficticio" }),
  }));
  expect(html).toContain("Retirás en el local una vez aprobado el pago");
  expect(html).toContain("Dirección del local");
  expect(html).not.toMatch(/transferencia|transferir|comprobante/i);
});
