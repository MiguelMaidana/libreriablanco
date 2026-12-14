import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { DatosReceptor } from "@/components/admin/DatosFactura";
import { PrecioNeto } from "@/components/store/PrecioNeto";
import { formatearPrecio } from "@/utils/formato";
import { registrarQueja } from "@/services/legales";
import ImprimirFacturaPage from "@/app/admin/(panel)/facturas/[pedidoId]/imprimir/page";
import type { EmisorComercial } from "@/types/legales";

// QA aislado: sin base, credenciales, Docker ni servicios de correo/fiscales.
const mocks = vi.hoisted(() => ({
  admin: vi.fn(),
  after: vi.fn(),
  permiso: vi.fn(),
  factura: vi.fn(),
  emisor: vi.fn(),
  qr: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({ crearClienteAdmin: mocks.admin }));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/services/constancias", () => ({ despachar: vi.fn() }));
vi.mock("@/lib/auth/sesion", () => ({ exigirPermiso: mocks.permiso }));
vi.mock("@/services/admin-facturas-datos", () => ({ obtenerFacturaPrivada: mocks.factura }));
vi.mock("@/services/legales-datos", () => ({ leerEmisor: mocks.emisor, calendario: vi.fn() }));
vi.mock("@/lib/arca/qr-comprobante", () => ({ generarQrComprobante: mocks.qr }));

afterEach(() => vi.resetAllMocks());

it("H-01: reproducción de 20 altas consecutivas sin compra ni control de frecuencia", async () => {
  const altas: unknown[] = [];
  mocks.admin.mockReturnValue({
    from: () => ({
      upsert: (datos: unknown) => {
        altas.push(datos);
        return { select: () => ({ maybeSingle: async () => ({ data: { id: randomUUID() } }) }) };
      },
    }),
  });
  const resultados: boolean[] = [];
  for (let i = 0; i < 20; i++) {
    const f = new FormData();
    for (const [k, v] of Object.entries({
      full_name: "Persona ficticia QA",
      document: "00000000",
      phone: "1100000000",
      email: "libro-qa@example.com",
      message: "Presentación ficticia QA " + i,
      submission_id: randomUUID(),
    })) f.set(k, v);
    resultados.push(await registrarQueja(f));
  }
  // Caracterización del hueco de abuso, no criterio de aprobación.
  expect(resultados).toEqual(Array(20).fill(true));
  expect(altas).toHaveLength(20);
  expect(mocks.after).toHaveBeenCalledTimes(20);
});

it("H-02: una factura B conserva la condición EXENTO guardada del receptor", () => {
  const html = renderToStaticMarkup(createElement(DatosReceptor, {
    tipo: "B",
    receptor: {
      nombre: "Receptor exento ficticio",
      tipoDocumento: 80,
      numeroDocumento: "30712345678",
      condicion: "EXENTO",
    },
  }));
  expect(html).toContain("CUIT: 30-71234567-8");
  expect(html).toContain("Condición frente al IVA: Exento");
});

it.each([10.49, 110.5])("H-03: precio final y neto de un exento conservan los mismos centavos (%s)", (precio) => {
  // Es la composición que usa tienda/ficha/carrito/checkout. El neto de un exento es el precio final.
  const final = formatearPrecio(precio);
  const neto = renderToStaticMarkup(createElement(PrecioNeto, { neto: precio }));
  const importeVisible = precio.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  expect(neto).toContain(importeVisible);
  expect(final).toContain(importeVisible);
});

it("H-04: reimprimir la misma autorización conserva los datos originales del emisor", async () => {
  mocks.permiso.mockResolvedValue({ permisos: new Set(["INVOICES:VIEW"]) });
  mocks.factura.mockResolvedValue({
    orderNumber: "LB-QA",
    receptor: { nombre: null, tipoDocumento: 99, numeroDocumento: "0", condicion: "CONSUMIDOR_FINAL" },
    factura: {
      estado: "autorizado", tipo: "B", puntoVenta: 1, numero: 1,
      cae: "12345678901234", caeVencimiento: "2026-12-31",
      totalCentavos: 12100, detalles: [{
        orderItemId: "item-qa", descripcion: "Producto ficticio QA", cantidad: 1,
        alicuotaOriginal: 21, alicuotaAplicada: 21,
        subtotalCentavos: 12100, netoCentavos: 10000, ivaCentavos: 2100, exentoCentavos: 0,
      }],
      payload: { date: "20261214", issuerCuit: "20123456789", issuerCondition: "RESPONSABLE_INSCRIPTO" },
    },
  });
  mocks.qr.mockResolvedValue({ dataUrl: "data:image/png;base64,AAAA", url: "https://example.com/qa" });
  const original: EmisorComercial = {
    business_name: "Emisor original QA",
    commercial_address: "Domicilio original QA",
    gross_income_registration: "IIBB-original-QA",
    activity_start: "1995-04-01",
  };
  // Después de la corrección, toda factura emitida trae la copia del emisor tomada al reservar (issuer_snapshot).
  const ficha = await mocks.factura.getMockImplementation()?.();
  mocks.factura.mockResolvedValue({ ...ficha, emisor: { ...original, issuerCuit: "20123456789", issuerCondition: "RESPONSABLE_INSCRIPTO" } });
  mocks.emisor.mockResolvedValue(original);
  const params = Promise.resolve({ pedidoId: "aaba0000-0000-4000-8000-000000000001" });
  const primera = renderToStaticMarkup(await ImprimirFacturaPage({ params }));
  expect(primera).toContain(original.business_name);
  mocks.emisor.mockResolvedValue({ ...original, business_name: "Emisor modificado QA", commercial_address: "Otro domicilio QA" });
  const segunda = renderToStaticMarkup(await ImprimirFacturaPage({ params }));
  // La factura, el payload, el CAE y el QR son los mismos; sólo cambió Configuración.
  expect(segunda).toBe(primera);
});
