import { describe, expect, it, vi } from "vitest";
import { crearEmailPedido, escaparHtml, formatearRemitente } from "@/lib/notificaciones-mail/plantillas";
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

describe("plantillas de notificaciones", () => {
  it("escapa texto dinámico", () => {
    expect(escaparHtml(`<a x="'">&`)).toBe("&lt;a x=&quot;&#39;&quot;&gt;&amp;");
    const mail = crearEmailPedido(pedido, config, "interno");
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain("&lt;script&gt;");
    expect(mail.html).toContain("&lt;img&gt;");
    expect(mail.text).toContain("Cuaderno <img>");
    expect(mail.text).toContain("Razón social:");
    expect(mail.html).not.toContain("https://libreriablanco.example/admin/pedidos/");
  });

  it("limpia controles del nombre usado en el encabezado remitente", () => {
    expect(formatearRemitente("Tienda\r\nBcc: atacante@example.com", "tienda@example.com"))
      .toBe("Tienda Bcc: atacante@example.com <tienda@example.com>");
  });

  it("incluye instrucciones de transferencia, retiro y enlace solo donde corresponde", () => {
    const anterior = process.env.SITE_URL;
    process.env.SITE_URL = "https://libreriablanco.example";
    try {
      const interno = crearEmailPedido(pedido, config, "interno");
      expect(interno.html).toContain("Ir al pedido");
      expect(interno.html).not.toContain("libreria.alias");
      const cliente = crearEmailPedido(pedido, config, "cliente");
      expect(cliente.html).toContain("libreria.alias");
      expect(cliente.html).toContain("Enviar comprobante");
      expect(cliente.html).toContain("Coordinar retiro");
      expect(cliente.html).not.toContain("Datos del comprador");
      expect(cliente.text).toContain("Total:");
    } finally {
      if (anterior === undefined) delete process.env.SITE_URL;
      else process.env.SITE_URL = anterior;
    }
  });

  it("no confía en SITE_URL que venga con origen inseguro", () => {
    const anterior = process.env.SITE_URL;
    process.env.SITE_URL = "http://evil.example";
    try { expect(crearEmailPedido(pedido, config, "interno").html).not.toContain("Ir al pedido"); }
    finally { if (anterior === undefined) delete process.env.SITE_URL; else process.env.SITE_URL = anterior; }
  });

  it("enlaza el comprobante con el mensaje prearmado y da la instrucción al comprador", () => {
    const mail = crearEmailPedido(pedido, {
      ...config,
      proofTemplate: "Hola, hice el pedido {pedido} por {total}. Te envío el comprobante.",
    }, "cliente");
    const enlace = mail.text.match(/https:\/\/wa\.me\/541100000000[^\s]*/)?.[0];
    expect(enlace).toBeDefined();
    expect(new URL(enlace!).searchParams.get("text")).toContain("Hola, hice el pedido LB-1001");
    expect(mail.html).not.toContain("Hola, hice el pedido");
    expect(mail.html).toMatch(/enviá el comprobante/i);
  });

  it("mantiene el aviso interno sin enlace con un origen que contiene credenciales", () => {
    vi.stubEnv("SITE_URL", "https://tienda.example@externo.example.test");
    try {
      const mail = crearEmailPedido(pedido, config, "interno");
      expect(mail.html).toContain("LB-1001");
      expect(mail.html).not.toContain("externo.example.test");
      expect(mail.text).not.toContain("externo.example.test");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

it.each(["BANK_TRANSFER", "MERCADO_PAGO"] as const)("M-01 y M-02 idioma y saludo para %s", medioPago => {
  const datos = Object.freeze({ ...pedido, medioPago, nombre: "maría josé", apellido: "péRez" });
  const cliente = crearEmailPedido(datos, config, "cliente");
  const interno = crearEmailPedido(datos, config, "interno");
  for (const mail of [cliente, interno]) {
    expect(mail.html.match(/<html lang="es">/g)).toHaveLength(1);
    expect(mail.html.endsWith("</body></html>")).toBe(true);
  }
  for (const texto of [cliente.text, cliente.html]) expect(texto).toContain("Gracias por tu compra, María José PéRez");
  expect(interno.text).toContain("maría josé péRez");
  expect(datos.nombre).toBe("maría josé");
});

describe("retiro en Sucursal Murguiondo (correo al cliente)", () => {
  const direccionConHtml = "Calle <b>1</b> & Co (ejemplo)";

  it.each(["BANK_TRANSFER", "MERCADO_PAGO"] as const)("retiro al cliente: texto aprobado y dirección escapada en HTML y texto (%s)", medioPago => {
    const mail = crearEmailPedido({ ...pedido, medioPago }, { ...config, address: direccionConHtml }, "cliente");
    expect(mail.text).toContain(`Retiro en Sucursal Murguiondo — ${direccionConHtml}`);
    expect(mail.html).toContain("Retiro en Sucursal Murguiondo — Calle &lt;b&gt;1&lt;/b&gt; &amp; Co (ejemplo)");
    expect(mail.html).not.toContain("<b>1</b>");
  });

  it.each(["BANK_TRANSFER", "MERCADO_PAGO"] as const)("retiro sin dirección: dice exactamente «Retiro en Sucursal Murguiondo» sin guion colgante (%s)", medioPago => {
    for (const address of [null, "", "   "]) {
      const mail = crearEmailPedido({ ...pedido, medioPago }, { ...config, address }, "cliente");
      for (const salida of [mail.text, mail.html]) {
        expect(salida).toContain("Retiro en Sucursal Murguiondo");
        expect(salida).not.toMatch(/Retiro en Sucursal Murguiondo\s*—/);
      }
    }
  });

  it.each(["BANK_TRANSFER", "MERCADO_PAGO"] as const)("sin Chilavert en el correo al cliente (%s)", medioPago => {
    const mail = crearEmailPedido({ ...pedido, medioPago }, { ...config, address: "Calle Uno 1 (ejemplo)" }, "cliente");
    expect(mail.html).not.toMatch(/chilavert/i);
    expect(mail.text).not.toMatch(/chilavert/i);
  });
});
