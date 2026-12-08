import { describe, expect, it } from "vitest";
import { esPedidoPendienteDeFacturar, tipoComprobanteEstimado } from "@/lib/arca/pedidos-pendientes";

const base = {
  pagoConfirmadoEn: "2026-12-08T15:00:00.000Z",
  estadosFactura: [] as const,
  estadosIntento: [] as const,
};

describe("criterio de pedidos pendientes de facturar", () => {
  it("incluye confirmados/finalizados pagos sin factura ni intentos", () => {
    expect(esPedidoPendienteDeFacturar({ ...base, estadoPedido: "CONFIRMED" })).toBe(true);
    expect(esPedidoPendienteDeFacturar({ ...base, estadoPedido: "COMPLETED" })).toBe(true);
  });

  it("excluye pedidos nuevos, cancelados o sin pago confirmado", () => {
    expect(esPedidoPendienteDeFacturar({ ...base, estadoPedido: "NEW" })).toBe(false);
    expect(esPedidoPendienteDeFacturar({ ...base, estadoPedido: "CANCELLED" })).toBe(false);
    expect(esPedidoPendienteDeFacturar({ ...base, estadoPedido: "CONFIRMED", pagoConfirmadoEn: null })).toBe(false);
  });

  it("excluye comprobantes autorizados y facturas/intentos activos", () => {
    for (const estado of ["authorized", "reserved", "uncertain", "requires_review"] as const) {
      expect(esPedidoPendienteDeFacturar({ ...base, estadoPedido: "CONFIRMED", estadosFactura: [estado] })).toBe(false);
    }
    for (const estado of ["reserved", "uncertain", "requires_review"] as const) {
      expect(esPedidoPendienteDeFacturar({ ...base, estadoPedido: "COMPLETED", estadosIntento: [estado] })).toBe(false);
    }
    expect(esPedidoPendienteDeFacturar({ ...base, estadoPedido: "CONFIRMED", estadosIntento: ["authorized"] })).toBe(false);
  });

  it("permite rechazados o ausentes confirmados si no queda intento activo", () => {
    expect(esPedidoPendienteDeFacturar({ ...base, estadoPedido: "CONFIRMED", estadosFactura: ["rejected"], estadosIntento: ["rejected"] })).toBe(true);
    expect(esPedidoPendienteDeFacturar({ ...base, estadoPedido: "COMPLETED", estadosFactura: ["absent"], estadosIntento: ["absent"] })).toBe(true);
  });

  it("estima tipo desde la condición fiscal sin requerir datos de contacto", () => {
    expect(tipoComprobanteEstimado("RESPONSABLE_INSCRIPTO")).toBe("A");
    expect(tipoComprobanteEstimado("MONOTRIBUTISTA")).toBe("A");
    expect(tipoComprobanteEstimado("CONSUMIDOR_FINAL")).toBe("B");
    expect(tipoComprobanteEstimado("EXENTO")).toBe("B");
    expect(tipoComprobanteEstimado(null)).toBe("B");
    expect(tipoComprobanteEstimado("condicion-desconocida")).toBeNull();
  });
});
