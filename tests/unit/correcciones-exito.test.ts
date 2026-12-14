import { beforeEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import CompraExitosaPage from "@/app/(store)/compra-exitosa/page";

const mocks = vi.hoisted(() => ({ estado: vi.fn(), banco: vi.fn() }));
vi.mock("@/services/mercado-pago", () => ({
  obtenerEstadoPagoMercadoPago: mocks.estado,
}));
vi.mock("@/services/compra-datos", () => ({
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
  obtenerDatosTransferencia: mocks.banco,
}));
vi.mock("@/app/(store)/compra-exitosa/EstadoPagoMercadoPago", () => ({ EstadoPagoMercadoPago: () => null }));

beforeEach(() => vi.resetAllMocks());

it.each([null, { paymentMethod: "BANK_TRANSFER", orderStatus: "CANCELLED" }, { paymentMethod: "OTRO", orderStatus: "NEW" }])("no solicita dinero con estado %j", async (estado) => {
  mocks.estado.mockResolvedValue(estado);
  mocks.banco.mockResolvedValue({ ok: true, data: {} });
  const html = renderToStaticMarkup(await CompraExitosaPage({ searchParams: Promise.resolve({ token: "prueba" }) }));
  expect(mocks.banco).not.toHaveBeenCalled();
  expect(html).not.toMatch(/transferir|comprobante|CBU/i);
  if (estado?.orderStatus === "CANCELLED") expect(html).toContain("cancelado");
});
