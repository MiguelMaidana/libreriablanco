import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { AvisoPagoEnCurso } from "@/components/store/AvisoPagoEnCurso";

function aviso(pedidoCancelado?: true, numeroWhatsApp: string | null = "1111111111") {
  const html = renderToStaticMarkup(createElement(AvisoPagoEnCurso, {
    pago: { tipo: "pago-pendiente", numeroPedido: "LB-1015", token: "prueba", pedidoCancelado },
    numeroWhatsApp,
    plantillaGeneral: "Hola, tengo una consulta.",
  }));
  return { html, texto: html.replace(/<[^>]+>/g, "") };
}

it("ofrece consultar el pedido cancelado y contactar por WhatsApp con la plantilla y el número", () => {
  const { html, texto } = aviso(true);
  expect(texto).toBe("Hay un pago registrado para el pedido LB-1015, que fue cancelado. Escribinos por WhatsApp para resolverlo.");
  expect(html).toContain("/compra-exitosa?token=prueba");
  expect(html).toContain("https://wa.me/1111111111?text=" + encodeURIComponent("Hola, tengo una consulta.\nPedido LB-1015"));
});

it("deriva a contacto si falta el número de WhatsApp", () => {
  const { html, texto } = aviso(true, null);
  expect(html).toContain('href="/contacto"');
  expect(texto).toContain("Contactanos para resolverlo.");
});

it("conserva el mensaje y el enlace para retomar el pago habitual", () => {
  const { html, texto } = aviso();
  expect(texto).toBe("Tenés un pago de Mercado Pago en curso para el pedido LB-1015. Retomalo desde tu pedido o esperá unos minutos.");
  expect(html).toContain("/compra-exitosa?token=prueba");
});
