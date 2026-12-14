import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { AvisoPagoEnCurso } from "@/components/store/AvisoPagoEnCurso";

function aviso(numeroWhatsApp: string | null = "1111111111") {
  const html = renderToStaticMarkup(createElement(AvisoPagoEnCurso, {
    numeroWhatsApp,
    plantillaGeneral: "Hola, tengo una consulta.",
  }));
  return { html, texto: html.replace(/<[^>]+>/g, "") };
}

it("ofrece WhatsApp con la plantilla sin identificar pedidos", () => {
  const { html, texto } = aviso();
  expect(texto).toBe("Hay un pago en curso para este email. Revisá el mail de confirmación. Escribinos por WhatsApp para resolverlo.");
  expect(html).not.toMatch(/compra-exitosa|LB-1015|prueba/);
  expect(html).toContain("https://wa.me/1111111111?text=" + encodeURIComponent("Hola, tengo una consulta."));
});

it("deriva a contacto si falta el número de WhatsApp", () => {
  const { html, texto } = aviso(null);
  expect(html).toContain('href="/contacto"');
  expect(texto).toContain("Contactanos para resolverlo.");
});

it("orienta al correo sin enlace al pedido", () => {
  const { html, texto } = aviso();
  expect(texto).toContain("Revisá el mail de confirmación.");
  expect(html).not.toMatch(/compra-exitosa|LB-1015|prueba/);
});
