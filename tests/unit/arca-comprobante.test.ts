import { describe, expect, it } from "vitest";
import { adaptarDetalleSegunTipo, armarDetalleFiscal, construirTotalesWsfe, seleccionarTipoComprobante, validarPedidoFacturable } from "@/lib/arca/comprobante";
import type { PedidoFacturacionArca } from "@/types/arca";

const emisor = { cuit: "30123456789", condicion: "RESPONSABLE_INSCRIPTO" as const, puntoVenta: 1 };

function pedido(): PedidoFacturacionArca {
  return {
    id: "pedido-1",
    numero: "LB-1001",
    totalCentavos: 10000,
    pagoConfirmado: true,
    estadoPedido: "CONFIRMED",
    tipoDocumento: "DNI",
    numeroDocumento: "12345678",
    condicionFiscal: "CONSUMIDOR_FINAL",
    razonSocial: null,
    items: [
      { id: "item-21", productoId: "p1", nombre: "Útil", cantidad: 1, subtotalCentavos: 6050, alicuotaSnapshot: 21 },
      { id: "item-exento", productoId: "p2", nombre: "Libro", cantidad: 1, subtotalCentavos: 3950, alicuotaSnapshot: 0 },
    ],
  };
}

describe("comprobante ARCA", () => {
  it("selecciona A/B/C según emisor y receptor", () => {
    expect(seleccionarTipoComprobante(emisor, "RESPONSABLE_INSCRIPTO")).toBe("A");
    expect(seleccionarTipoComprobante(emisor, "MONOTRIBUTISTA")).toBe("A");
    expect(seleccionarTipoComprobante(emisor, "EXENTO")).toBe("B");
    expect(seleccionarTipoComprobante({ ...emisor, condicion: "MONOTRIBUTISTA" }, "RESPONSABLE_INSCRIPTO")).toBe("C");
  });

  it("desglosa precios finales y conserva el total al ajustar una alícuota por ítem", () => {
    const datos = pedido();
    validarPedidoFacturable(datos);
    const detalles = armarDetalleFiscal(datos.items, new Map([["item-21", 10.5]]));
    const totales = construirTotalesWsfe(detalles, "A");
    expect(totales.totalCentavos).toBe(datos.totalCentavos);
    expect(totales.netoCentavos + totales.ivaCentavos + totales.exentoCentavos).toBe(datos.totalCentavos);
    expect(detalles[0]).toMatchObject({ alicuotaOriginal: 21, alicuotaAplicada: 10.5 });
    expect(detalles[1]).toMatchObject({ exentoCentavos: 3950, ivaCentavos: 0 });
    expect(totales.iva).toEqual([{ id: 4, baseCentavos: 5475, importeCentavos: 575 }]);
  });

  it("para factura C no informa IVA discriminado", () => {
    const datos = pedido();
    const detalle = adaptarDetalleSegunTipo(armarDetalleFiscal(datos.items, new Map()), "C");
    const totales = construirTotalesWsfe(detalle, "C");
    expect(totales).toMatchObject({ netoCentavos: 10000, ivaCentavos: 0, exentoCentavos: 0, totalCentavos: 10000, iva: [] });
  });

  it("bloquea pedidos impagos, con snapshot faltante o total inconsistente", () => {
    expect(() => validarPedidoFacturable({ ...pedido(), pagoConfirmado: false })).toThrow(/pago confirmado/);
    expect(() => validarPedidoFacturable({ ...pedido(), items: [{ ...pedido().items[0], alicuotaSnapshot: null }] })).toThrow(/sin alícuota/);
    expect(() => validarPedidoFacturable({ ...pedido(), totalCentavos: 1 })).toThrow(/no coincide/);
  });
});
