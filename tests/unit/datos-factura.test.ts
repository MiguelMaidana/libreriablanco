import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { DatosEmisor, DatosReceptor } from "@/components/admin/DatosFactura";
import { FacturaPedido, type FacturaPanelVista } from "@/components/admin/FacturaPedido";
import { cambioLegal } from "@/lib/validations/legales";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/admin/(panel)/facturas/[pedidoId]/actions", () => ({
  emitirFacturaAction: vi.fn(),
  prepararFacturaAction: vi.fn(),
  reconciliarFacturaAction: vi.fn(),
}));

it.each([
  [80, "30712345678", "CUIT: 30-71234567-8"],
  [96, "12345678", "DNI: 12345678"],
  [94, "1234", "Pasaporte: 1234"],
  [99, "0", "Documento: Sin informar"],
] as const)(
  "presenta el documento %i sin códigos internos",
  (tipoDocumento, numeroDocumento, texto) => {
    const html = renderToStaticMarkup(
      createElement(DatosReceptor, {
        tipo: "A",
        receptor: {
          tipoDocumento,
          numeroDocumento,
          nombre: null,
          condicion: "RESPONSABLE_INSCRIPTO",
        },
      }),
    );
    expect(html).toContain(texto);
    expect(html).toContain("Condición frente al IVA: Responsable inscripto");
    expect(html).not.toContain("Domicilio");
  },
);

it.each([
  ["A", "MONOTRIBUTISTA", "Monotributista"],
  ["A", null, "Sin informar"],
  ["B", "EXENTO", "Consumidor final"],
  ["B", null, "Consumidor final"],
] as const)("IVA en %s con condición %s", (tipo, condicion, etiqueta) => {
  const html = renderToStaticMarkup(
    createElement(DatosReceptor, {
      tipo,
      receptor: { tipoDocumento: 99, numeroDocumento: "0", nombre: null, condicion },
    }),
  );
  expect(html).toContain("Condición frente al IVA: " + etiqueta);
});

it("valida el inicio de actividades y muestra la fecha sin cambiar de día", () => {
  const form = new FormData();
  const emisor = {
    business_name: "Prueba",
    commercial_address: "Calle 1",
    gross_income_registration: "IIBB-1",
    activity_start: "1996-02-29",
  };
  for (const [k, v] of Object.entries({
    ...emisor,
    op: "identity",
    address: "Legal",
    area: "Área",
    tax_id: "(ejemplo)",
    activity_start: "29/02/1996",
  }))
    form.set(k, v);
  expect(cambioLegal(form)).toMatchObject(emisor);
  const html = renderToStaticMarkup(createElement(DatosEmisor, { emisor }));
  expect(html).toContain("Domicilio comercial: Calle 1");
  expect(html).toContain("Ingresos brutos: IIBB-1");
  expect(html).toContain("Inicio de actividades: 29/02/1996");
  for (const fecha of ["29/02/1995", "01/01/2999", "1996-02-29", ""]) {
    form.set("activity_start", fecha);
    expect(cambioLegal(form)).toBeNull();
  }
  form.set("activity_start", "(ejemplo)");
  expect(cambioLegal(form)).toMatchObject({ activity_start: "(ejemplo)" });
  expect(
    renderToStaticMarkup(
      createElement(DatosEmisor, { emisor: { ...emisor, activity_start: null } }),
    ),
  ).toContain("Inicio de actividades: (ejemplo)");
  form.set("gross_income_registration", "x".repeat(81));
  expect(cambioLegal(form)).toBeNull();
  form.set("gross_income_registration", "(ejemplo)");
  form.set("commercial_address", " ");
  expect(cambioLegal(form)).toBeNull();
});

function panel(estado: FacturaPanelVista["estado"], puedeEmitir: boolean, numeroOcupado = false) {
  return renderToStaticMarkup(
    createElement(FacturaPedido, {
      pedidoId: "1",
      pedidoNumero: "LB-1",
      total: 100,
      estadoPedido: "CONFIRMED",
      pagoConfirmado: true,
      items: [],
      puedeEmitir,
      qrDisponible: true,
      facturaActual: {
        tipo: "A",
        puntoVenta: 1,
        numero: 1,
        estado,
        numeroOcupado,
        totalCentavos: 10000,
        detalles: [],
        cae: estado === "autorizado" ? "12345678901234" : null,
        caeVencimiento: null,
      },
    }),
  );
}

it("bloquea emisión ante autorización, revisión o marca manual y conserva reintentos conciliados", () => {
  for (const html of [
    panel("autorizado", true),
    panel("requiere_revision", true),
    panel("rechazado", false),
  ]) {
    expect(html).not.toMatch(/Previsualizar factura|Vista previa|checkbox|Confirmar y emitir/);
  }
  expect(panel("autorizado", true)).toContain("Ver comprobante imprimible");
  expect(panel("requiere_revision", true, true)).toContain("Previsualizar factura");
  expect(panel("rechazado", true)).toContain("Previsualizar factura");
});
