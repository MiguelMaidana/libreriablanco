import { describe, expect, it } from "vitest";
import { validarAtenderArrepentimiento, validarEdicionCliente, validarFiltrosArrepentimientos, validarFiltrosPedidos, validarSeccionConfiguracion, validarTransicionPedido } from "@/lib/validations/admin-pedidos";

const id = "a5e1ed00-31cb-4f89-b9ee-8d2dc05333ab";

describe("validaciones del backoffice de pedidos", () => {
  it("combina filtros, normaliza búsquedas y acepta fechas inclusivas", () => {
    expect(validarFiltrosPedidos({})).toMatchObject({ ok: true, datos: { estado: "NEW", pagina: 1 } });
    expect(validarFiltrosPedidos({ consulta: "  LB-1001 ", estado: "CONFIRMED", desde: "2026-12-01", hasta: "2026-12-31", pagina: "2" })).toEqual({
      ok: true, datos: { consulta: "LB-1001", estado: "CONFIRMED", desde: "2026-12-01", hasta: "2026-12-31", pagina: 2 },
    });
    expect(validarFiltrosPedidos({ desde: "2026-12-31", hasta: "2026-12-01" }).ok).toBe(false);
    expect(validarFiltrosPedidos({ desde: "2026-02-30" }).ok).toBe(false);
    expect(validarFiltrosPedidos({ estado: "PENDING", pagina: 0 }).ok).toBe(false);
  });

  it("requiere motivo para cancelar y rechaza versiones inválidas", () => {
    expect(validarTransicionPedido({ pedidoId: id, version: 4, hacia: "CANCELLED", motivo: "" }).ok).toBe(false);
    expect(validarTransicionPedido({ pedidoId: id, version: 4, hacia: "CANCELLED", motivo: "El cliente lo pidió" })).toMatchObject({
      ok: true, datos: { pedidoId: id, version: 4, hacia: "CANCELLED", motivo: "El cliente lo pidió" },
    });
    expect(validarTransicionPedido({ pedidoId: id, version: -1, hacia: "CONFIRMED", motivo: null }).ok).toBe(false);
    expect(validarTransicionPedido({ pedidoId: id, version: 0, hacia: "CONFIRMED", motivo: null }).ok).toBe(false);
    expect(validarTransicionPedido({ pedidoId: id, version: 4, hacia: "CANCELLED", motivo: "x".repeat(1000) }).ok).toBe(true);
    expect(validarTransicionPedido({ pedidoId: id, version: 4, hacia: "CANCELLED", motivo: "x".repeat(1001) }).ok).toBe(false);
  });

  it("edita contacto y fiscal opcional de cliente con versión, sin aceptar una modificación de email", () => {
    const entrada = { clienteId: id, version: 3, nombre: " Ana ", apellido: "Pérez", telefono: "+54 11 5555-1234", email: "cambio@example.test" };
    expect(validarEdicionCliente(entrada)).toMatchObject({ ok: true, datos: { clienteId: id, version: 3, nombre: "Ana", apellido: "Pérez" } });
    expect(validarEdicionCliente({ ...entrada, telefono: "x" }).ok).toBe(false);
    expect(validarEdicionCliente({ ...entrada, documentType: "CUIT", documentNumber: "20123456789", taxCondition: "RESPONSABLE_INSCRIPTO", businessName: "Librería Test" }))
      .toMatchObject({ ok: true, datos: { documentType: "CUIT", documentNumber: "20123456789", taxCondition: "RESPONSABLE_INSCRIPTO", businessName: "Librería Test" } });
    expect(validarEdicionCliente({ ...entrada, documentType: "DNI", documentNumber: null }).ok).toBe(false);
    expect(validarEdicionCliente({ ...entrada, taxCondition: "REGIMEN_INVENTADO" }).ok).toBe(false);
  });

  it("valida búsqueda paginada de arrepentimientos y nota interna de hasta 1000 caracteres", () => {
    expect(validarFiltrosArrepentimientos({})).toMatchObject({ ok: true, datos: { estado: "PENDING", consulta: "", pagina: 1 } });
    expect(validarFiltrosArrepentimientos({ estado: "ATTENDED", consulta: " ARR-1 ", pagina: "3" }))
      .toMatchObject({ ok: true, datos: { estado: "ATTENDED", consulta: "ARR-1", pagina: 3 } });
    expect(validarFiltrosArrepentimientos({ estado: "INVALID" }).ok).toBe(false);
    expect(validarAtenderArrepentimiento({ solicitudId: id, pedidoId: null, notaInterna: "x".repeat(1000) }).ok).toBe(true);
    expect(validarAtenderArrepentimiento({ solicitudId: id, pedidoId: null, notaInterna: "x".repeat(1001) }).ok).toBe(false);
  });

  it("valida mensajes, marcadores, CBU, URL segura y secciones de compra independientes", () => {
    const base = { version: 2, datos: { storeName: "Librería", branchName: "Centro", address: "Av. Ejemplo 123 (ejemplo)", phone: "", email: "", openingHours: "", facebookUrl: "https://example.test/fb", instagramUrl: "", whatsappNumber: "5491155551234" } };
    expect(validarSeccionConfiguracion({ ...base, seccion: "contacto" }).ok).toBe(true);
    expect(validarSeccionConfiguracion({ ...base, seccion: "contacto", datos: { ...base.datos, facebookUrl: "javascript:alert(1)" } }).ok).toBe(false);
    expect(validarSeccionConfiguracion({ ...base, seccion: "contacto", datos: { ...base.datos, address: "   " } })).toMatchObject({ ok: false, errores: { address: expect.any(String) } });
    expect(validarSeccionConfiguracion({ ...base, seccion: "contacto", datos: { ...base.datos, murguiondoMapsUrl: " HTTPS://WWW.GOOGLE.COM/maps/place/ejemplo " } }))
      .toMatchObject({ ok: true, datos: { datos: { murguiondoMapsUrl: "https://www.google.com/maps/place/ejemplo" } } });
    for (const url of ["https://www.google.com/maps/place/ejemplo", "https://maps.app.goo.gl/codigoEjemplo"]) {
      expect(validarSeccionConfiguracion({ ...base, seccion: "contacto", datos: { ...base.datos, chilavertMapsUrl: url } }).ok).toBe(true);
    }
    for (const url of ["https://nombre@www.google.com/maps/place/ejemplo", "https://www.google.com:444/maps/place/ejemplo", "http://www.google.com/maps/place/ejemplo", "https://www.google.com.evil/maps/place/ejemplo", "https://www.google.com/search?q=ejemplo", "javascript:alert(1)"]) {
      expect(validarSeccionConfiguracion({ ...base, seccion: "contacto", datos: { ...base.datos, murguiondoMapsUrl: url } }).ok, url).toBe(false);
    }
    const mensajes = { whatsappGeneralTemplate: "Hola", pickupText: "Retiro", whatsappProofTemplate: "Pedido {pedido} · {total}", whatsappShippingTemplate: "Consulta" };
    expect(validarSeccionConfiguracion({ version: 1, seccion: "mensajes", datos: mensajes }).ok).toBe(true);
    expect(validarSeccionConfiguracion({ version: 1, seccion: "mensajes", datos: { ...mensajes, whatsappProofTemplate: "{unknown}" } }).ok).toBe(false);
    expect(validarSeccionConfiguracion({ version: 1, seccion: "transferencia", datos: { transferAlias: "libro", transferCbu: "123", transferHolder: null, transferBank: null, transferInstructions: null } }).ok).toBe(false);
    expect(validarSeccionConfiguracion({ version: 1, seccion: "compra", datos: { purchaseEnabled: false } })).toMatchObject({ ok: true, datos: { datos: { purchaseEnabled: false } } });
  });
});
