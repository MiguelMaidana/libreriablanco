import { describe, expect, it } from "vitest";
import { construirPayloadQr, generarQrComprobante, validarUrlQr } from "@/lib/arca/qr-comprobante";
import type { ComprobanteArca, TipoComprobanteArca } from "@/types/arca";

function comprobante(tipo: TipoComprobanteArca, documentType = 80, documentNumber = "30712345678"): ComprobanteArca {
  const numero = tipo === "A" ? 7 : tipo === "B" ? 8 : 9;
  return {
    id: "invoice-test", orderId: "order-test", tipo, puntoVenta: 3, numero, cae: "12345678901234", caeVencimiento: "2026-12-20",
    estado: "autorizado", totalCentavos: 10050, detalles: [], payload: {
      issuerCuit: "20123456789", issuerCondition: "RESPONSABLE_INSCRIPTO", pointOfSale: 3, voucherType: tipo,
      voucherNumber: numero, documentType, documentNumber, date: "20261207", total: 100.5,
    },
  };
}

describe("QR fiscal ARCA v1", () => {
  it.each([["A", 1], ["B", 6], ["C", 11]] as const)("construye tipo %s con código oficial %i", (tipo, codigo) => {
    const invoice = comprobante(tipo);
    const payload = construirPayloadQr(invoice);
    expect(payload).toMatchObject({ ver: 1, fecha: "2026-12-07", cuit: 20123456789, ptoVta: 3, tipoCmp: codigo, nroCmp: invoice.numero,
      importe: 100.5, moneda: "PES", ctz: 1, tipoDocRec: 80, nroDocRec: 30712345678, tipoCodAut: "E", codAut: 12345678901234 });
  });

  it("conserva el código y número del documento adicional y rechaza tipos desconocidos", () => {
    expect(construirPayloadQr(comprobante("B", 94, "12345678"))).toMatchObject({ tipoDocRec: 94, nroDocRec: 12345678 });
    expect(() => construirPayloadQr(comprobante("B", 777, "12345678"))).toThrow();
    expect(() => construirPayloadQr(comprobante("B", 94, "ABC123"))).toThrow();
  });

  it("omite receptor consumidor final y construye una URL Base64 exacta de ARCA", () => {
    const invoice = comprobante("C", 99, "0");
    const payload = construirPayloadQr(invoice);
    expect(payload).not.toHaveProperty("tipoDocRec");
    expect(payload).not.toHaveProperty("nroDocRec");
    const url = `https://www.arca.gob.ar/fe/qr/?p=${Buffer.from(JSON.stringify(payload), "utf8").toString("base64")}`;
    expect(url).toMatch(/^https:\/\/www\.arca\.gob\.ar\/fe\/qr\/\?p=/);
    expect(validarUrlQr(url, payload)).toBe(true);
    expect(JSON.parse(Buffer.from(url.split("?p=")[1]!, "base64").toString("utf8"))).toEqual(payload);
  });

  it("rechaza CAE ausente, factura no autorizada e inconsistencias fiscales persistidas", () => {
    const invoice = comprobante("B");
    expect(() => construirPayloadQr({ ...invoice, cae: null })).toThrow();
    expect(() => construirPayloadQr({ ...invoice, estado: "incierto" })).toThrow();
    expect(() => construirPayloadQr({ ...invoice, payload: { ...invoice.payload, total: 2 } })).toThrow();
    expect(() => construirPayloadQr({ ...invoice, payload: { ...invoice.payload, voucherNumber: 200 } })).toThrow();
  });

  it("genera PNG local y valida que su URL contenga el payload fiscal", async () => {
    const qr = await generarQrComprobante(comprobante("A"));
    expect(qr.dataUrl).toMatch(/^data:image\/png;base64,/);
    expect(validarUrlQr(qr.url, qr.payload)).toBe(true);
  });
});
