import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import ImprimirFacturaPage from "@/app/admin/(panel)/facturas/[pedidoId]/imprimir/page";
import type { EmisorComercial } from "@/types/legales";

// Datos del emisor en la reimpresión (QA H-04): copia congelada al emitir; facturas previas usan Configuración.
const mocks = vi.hoisted(() => ({ permiso: vi.fn(), factura: vi.fn(), emisor: vi.fn(), qr: vi.fn() }));
vi.mock("@/lib/auth/sesion", () => ({ exigirPermiso: mocks.permiso }));
vi.mock("@/services/admin-facturas-datos", () => ({ obtenerFacturaPrivada: mocks.factura }));
vi.mock("@/services/legales-datos", () => ({ leerEmisor: mocks.emisor, calendario: vi.fn() }));
vi.mock("@/lib/arca/qr-comprobante", () => ({ generarQrComprobante: mocks.qr }));
afterEach(() => vi.resetAllMocks());

const congelado: EmisorComercial = {
  business_name: "Emisor congelado (ejemplo)",
  commercial_address: "Domicilio al emitir (ejemplo)",
  gross_income_registration: "IIBB al emitir (ejemplo)",
  activity_start: "2017-04-04",
};
const vigente: EmisorComercial = {
  business_name: "Emisor vigente (ejemplo)",
  commercial_address: "Domicilio vigente (ejemplo)",
  gross_income_registration: "IIBB vigente (ejemplo)",
  activity_start: null,
};

function ficha(emisor: unknown) {
  return {
    orderNumber: "LB-EJ",
    emisor,
    receptor: { nombre: null, tipoDocumento: 99, numeroDocumento: "0", condicion: "CONSUMIDOR_FINAL" },
    factura: {
      estado: "autorizado", tipo: "B", puntoVenta: 1, numero: 7, cae: "12345678901234", caeVencimiento: "2026-12-31",
      totalCentavos: 12100,
      detalles: [{ codigo: null, orderItemId: "i-1", descripcion: "Producto (ejemplo)", cantidad: 1, alicuotaOriginal: 21,
        alicuotaAplicada: 21, subtotalCentavos: 12100, netoCentavos: 10000, ivaCentavos: 2100, exentoCentavos: 0 }],
      payload: { date: "20261214", issuerCuit: "20123456789", issuerCondition: "RESPONSABLE_INSCRIPTO" },
    },
  };
}
const params = () => Promise.resolve({ pedidoId: "aaba0000-0000-4000-8000-000000000002" });

it("con copia congelada, la reimpresión ignora los cambios de Configuración", async () => {
  mocks.permiso.mockResolvedValue({ permisos: new Set(["INVOICES:VIEW"]) });
  mocks.qr.mockResolvedValue({ dataUrl: "data:image/png;base64,AAAA", url: "https://example.com/ej" });
  mocks.factura.mockResolvedValue(ficha({ ...congelado, issuerCuit: "20123456789", issuerCondition: "RESPONSABLE_INSCRIPTO" }));
  mocks.emisor.mockResolvedValue(vigente);
  const html = renderToStaticMarkup(await ImprimirFacturaPage({ params: params() }));
  expect(html).toContain(congelado.business_name);
  expect(html).toContain(congelado.commercial_address);
  expect(html).not.toContain(vigente.business_name);
  expect(mocks.emisor).not.toHaveBeenCalled();
});

it("una factura previa al cambio (sin copia) usa los datos vigentes de Configuración", async () => {
  mocks.permiso.mockResolvedValue({ permisos: new Set(["INVOICES:VIEW"]) });
  mocks.qr.mockResolvedValue({ dataUrl: "data:image/png;base64,AAAA", url: "https://example.com/ej" });
  mocks.factura.mockResolvedValue(ficha(null));
  mocks.emisor.mockResolvedValue(vigente);
  const html = renderToStaticMarkup(await ImprimirFacturaPage({ params: params() }));
  expect(html).toContain(vigente.business_name);
});
