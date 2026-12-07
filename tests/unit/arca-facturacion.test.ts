import { describe, expect, it } from "vitest";
import { coincideComprobanteConsultado } from "@/lib/arca/comprobante";
import type { ConsultaWsfeArca } from "@/types/arca";

const payload = {
  voucherType: "A", voucherNumber: 42, pointOfSale: 3, documentType: 80, documentNumber: "30123456789",
  date: "20261210", totalCentavos: 12100, netoCentavos: 10000, exentoCentavos: 0, ivaCentavos: 2100,
  items: [{ applied_vat_rate: 21, taxable_base: 100, vat_amount: 21 }],
};
const consultado: NonNullable<ConsultaWsfeArca["comprobante"]> = {
  tipo: 1, puntoVenta: 3, numero: 42, fecha: "20261210", documentoTipo: 80, documentoNumero: "30123456789",
  totalCentavos: 12100, netoCentavos: 10000, exentoCentavos: 0, ivaCentavos: 2100, cae: "12345678901234", vencimiento: "20261220",
  ivaPorAlicuota: [{ id: 5, baseCentavos: 10000, importeCentavos: 2100 }],
};

describe("reconciliación de emisión incierta", () => {
  it("recupera un comprobante autorizado solo si coincide con el payload persistido", () => {
    expect(coincideComprobanteConsultado(payload, consultado)).toBe(true);
    expect(coincideComprobanteConsultado(payload, { ...consultado, totalCentavos: 12200 })).toBe(false);
    expect(coincideComprobanteConsultado(payload, { ...consultado, documentoNumero: "20123456789" })).toBe(false);
    expect(coincideComprobanteConsultado(payload, { ...consultado, fecha: "20261211" })).toBe(false);
    expect(coincideComprobanteConsultado(payload, { ...consultado, tipo: 6 })).toBe(false);
    expect(coincideComprobanteConsultado(payload, { ...consultado, ivaPorAlicuota: [{ id: 4, baseCentavos: 10000, importeCentavos: 2100 }] })).toBe(false);
  });
});
