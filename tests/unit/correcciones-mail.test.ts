import { expect, it } from "vitest";
import { crearEmailPedido } from "@/lib/notificaciones-mail/plantillas";
import type { ConfiguracionComercialMail, PedidoMail } from "@/types/notificaciones-mail";

const pedido: PedidoMail = {
  id: "11111111-1111-4111-8111-111111111111", token: "22222222-2222-4222-8222-222222222222", numero: "LB-1001",
  total: 2000, medioPago: "BANK_TRANSFER", nombre: "Ana <script>", apellido: "Pérez", email: "ana@example.com", telefono: "1122334455",
  factura: { tipoDocumento: "CUIT", numeroDocumento: "20123456789", condicionFiscal: "MONOTRIBUTISTA", razonSocial: "Ana & Hijos" },
  items: [{ nombre: "Cuaderno <img>", variante: "Tipo: Rayado", cantidad: 2, precioUnitario: 1000, subtotal: 2000 }],
};
const config: ConfiguracionComercialMail = {
  storeName: "Librería Blanco", branchName: "Centro", address: "Local 1", openingHours: "9 a 18", phone: "111",
  whatsappNumber: "541100000000", pickupText: "Coordinar retiro", proofTemplate: "Enviar comprobante",
  shippingTemplate: null, transferAlias: "libreria.alias", transferCbu: null, transferHolder: "Titular",
  transferBank: "Banco", transferInstructions: "Incluir el número de pedido", publicEmail: "contacto@example.com",
};

it("separa instrucciones de pago en texto y HTML", () => {
  const mp = crearEmailPedido({ ...pedido, medioPago: "MERCADO_PAGO" }, { ...config, pickupText: "Transferir antes del retiro" }, "cliente");
  for (const parte of [mp.html, mp.text]) {
    expect(parte).toContain("Mercado Pago procesa el pago");
    expect(parte).not.toMatch(/transfer|comprobante|libreria\.alias|Banco|wa\.me/i);
    expect(parte).toContain("Local 1");
  }
  const banco = crearEmailPedido(pedido, config, "cliente");
  for (const parte of [banco.html, banco.text]) expect(parte).toContain("libreria.alias");
  expect(crearEmailPedido(pedido, config, "interno").text).toContain("Comprador:");
});
