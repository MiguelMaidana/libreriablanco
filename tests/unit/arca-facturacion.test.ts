import { beforeEach, describe, expect, it, vi } from "vitest";
import { coincideComprobanteConsultado } from "@/lib/arca/comprobante";
import type { ConsultaWsfeArca } from "@/types/arca";

const dependencias = vi.hoisted(() => ({
  leerPedidoParaFactura: vi.fn(), reservarFacturaEnBase: vi.fn(), actualizarIntentoEnBase: vi.fn(),
  leerFacturaEnBase: vi.fn(), consultarComprobante: vi.fn(), fechaArca: vi.fn(),
  interpretarConsultaComprobante: vi.fn(), obtenerUltimoAutorizado: vi.fn(), solicitarCae: vi.fn(), obtenerTicketAcceso: vi.fn(),
}));
vi.mock("@/lib/auth/sesion", () => ({ exigirPermiso: vi.fn(async () => ({
  perfil: { id: "actor-test" }, permisos: new Set(["INVOICES:CREATE"]), esSuperadmin: false,
})) }));

vi.mock("@/services/arca-datos", () => ({
  leerPedidoParaFactura: dependencias.leerPedidoParaFactura,
  reservarFacturaEnBase: dependencias.reservarFacturaEnBase,
  actualizarIntentoEnBase: dependencias.actualizarIntentoEnBase,
  leerFacturaEnBase: dependencias.leerFacturaEnBase,
}));
vi.mock("@/lib/arca/wsaa", () => ({ obtenerTicketAcceso: dependencias.obtenerTicketAcceso }));
vi.mock("@/lib/arca/wsfe", () => ({
  consultarComprobante: dependencias.consultarComprobante,
  fechaArca: dependencias.fechaArca,
  interpretarConsultaComprobante: dependencias.interpretarConsultaComprobante,
  obtenerUltimoAutorizado: dependencias.obtenerUltimoAutorizado,
  solicitarCae: dependencias.solicitarCae,
}));
import { emitirFacturaConActor, prepararFacturaConActor, reconciliarFactura } from "@/services/arca-facturacion";
import type { ActorFacturacionArca, ComprobanteArca, PedidoFacturacionArca } from "@/types/arca";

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

describe("orquestación de emisión fiscal", () => {
  const actor: ActorFacturacionArca = { id: "actor-test", permisos: new Set(["INVOICES:CREATE"]), esSuperadmin: false };
  const actorVista: ActorFacturacionArca = { id: "actor-test", permisos: new Set(["INVOICES:VIEW"]), esSuperadmin: false };
  const pedido: PedidoFacturacionArca = {
    id: "pedido-test", numero: "LB-1001", totalCentavos: 10000, pagoConfirmado: true, estadoPedido: "CONFIRMED",
    tipoDocumento: "DNI", numeroDocumento: "12345678", condicionFiscal: "CONSUMIDOR_FINAL", razonSocial: null,
    items: [{ id: "item-test", productoId: "producto-test", nombre: "Libro ficticio", cantidad: 1, subtotalCentavos: 10000, alicuotaSnapshot: 21 }],
  };
  const factura = {
    id: "invoice-test", orderId: pedido.id, tipo: "B", puntoVenta: 3, numero: 42, cae: "12345678901234",
    caeVencimiento: "2026-12-20", estado: "autorizado", totalCentavos: 10000, detalles: [],
  } as ComprobanteArca;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("ARCA_CUIT", "20123456789");
    vi.stubEnv("ARCA_PUNTO_VENTA", "3");
    vi.stubEnv("ARCA_EMISOR_CONDICION", "RESPONSABLE_INSCRIPTO");
    vi.stubEnv("ARCA_CERTIFICATE_PEM", "fixture-certificate");
    vi.stubEnv("ARCA_PRIVATE_KEY_PEM", "fixture-private-key");
    dependencias.leerPedidoParaFactura.mockResolvedValue(pedido);
    dependencias.obtenerTicketAcceso.mockResolvedValue({ token: "fixture-token", sign: "fixture-sign", expirationTime: Date.now() + 60_000 });
    dependencias.fechaArca.mockReturnValue("20261207");
    dependencias.obtenerUltimoAutorizado.mockResolvedValue(41);
    dependencias.reservarFacturaEnBase.mockResolvedValue({ invoice_id: "invoice-test", attempt_id: "attempt-test", number: 42 });
    dependencias.solicitarCae.mockResolvedValue({ resultado: "A", cae: "12345678901234", vencimiento: "20261220", errores: [] });
    dependencias.actualizarIntentoEnBase.mockResolvedValue(undefined);
    dependencias.leerFacturaEnBase.mockResolvedValue(factura);
  });

  it("reserva antes de solicitar CAE y persiste la autorización antes de devolverla", async () => {
    const resultado = await emitirFacturaConActor({ orderId: pedido.id, alicuotas: [] }, actor);
    expect(resultado).toEqual({ ok: true, data: factura });
    expect(dependencias.reservarFacturaEnBase).toHaveBeenCalledOnce();
    expect(dependencias.reservarFacturaEnBase.mock.invocationCallOrder[0]).toBeLessThan(dependencias.solicitarCae.mock.invocationCallOrder[0]!);
    expect(dependencias.actualizarIntentoEnBase).toHaveBeenCalledWith(actor.id, "attempt-test", "authorized", {
      cae: "12345678901234", cae_expires_on: "2026-12-20",
    });
    expect(dependencias.leerFacturaEnBase).toHaveBeenCalledWith(actor.id, pedido.id);
  });

  it("CA-03 bloquea caja antes de WSAA y WSFE incluso por acción directa", async () => {
    dependencias.leerPedidoParaFactura.mockResolvedValue({ ...pedido, resueltoManualmente: true });
    const entrada = { orderId: pedido.id, alicuotas: [] };
    expect(await prepararFacturaConActor(entrada, actorVista)).toEqual({ ok: false, codigo: "invalido" });
    expect(await emitirFacturaConActor(entrada, actor)).toEqual({ ok: false, codigo: "invalido" });
    expect(dependencias.obtenerTicketAcceso).not.toHaveBeenCalled();
    expect(dependencias.solicitarCae).not.toHaveBeenCalled();
  });

  it.each(["MONOTRIBUTISTA","RESPONSABLE_INSCRIPTO"])("CA-03 calcula A para %s y conserva el total", async condicionFiscal => {
    dependencias.leerPedidoParaFactura.mockResolvedValue({ ...pedido, condicionFiscal, tipoDocumento: "CUIT", numeroDocumento: "20123456786" });
    expect(await prepararFacturaConActor({ orderId: pedido.id, alicuotas: [] }, actorVista))
      .toMatchObject({ ok: true, data: { tipo: "A", totalCentavos: 10000, ivaCentavos: 1736 } });
  });

  it("CA-03 conserva la discriminación de IVA en el payload de A", async () => {
    const items = [21, 10.5, 0].map((alicuotaSnapshot, i) => ({
      ...pedido.items[0], id: "item-" + i, alicuotaSnapshot, subtotalCentavos: [12100,11050,500][i],
    }));
    dependencias.leerPedidoParaFactura.mockResolvedValue({
      ...pedido, items, totalCentavos: 23650, tipoDocumento: "CUIT", numeroDocumento: "20123456786",
      condicionFiscal: "RESPONSABLE_INSCRIPTO", razonSocial: "Prueba",
    });
    dependencias.leerFacturaEnBase.mockResolvedValue({ ...factura, tipo: "A", totalCentavos: 23650 });
    expect(await emitirFacturaConActor({ orderId: pedido.id, alicuotas: [] }, actor)).toMatchObject({ ok: true });
    expect(dependencias.reservarFacturaEnBase.mock.calls[0][6]).toMatchObject({
      documentType: 80, voucherType: "A", condition: "RESPONSABLE_INSCRIPTO",
      totalCentavos: 23650, netoCentavos: 20000, ivaCentavos: 3150, exentoCentavos: 500,
    });
  });

  it("rechaza estados no facturables sin ticket, reserva ni llamada WSFE", async () => {
    dependencias.leerPedidoParaFactura.mockResolvedValue({ ...pedido, estadoPedido: "CANCELLED" });
    const resultado = await emitirFacturaConActor({ orderId: pedido.id, alicuotas: [] }, actor);
    expect(resultado).toEqual({ ok: false, codigo: "invalido" });
    expect(dependencias.obtenerTicketAcceso).not.toHaveBeenCalled();
    expect(dependencias.reservarFacturaEnBase).not.toHaveBeenCalled();
    expect(dependencias.solicitarCae).not.toHaveBeenCalled();
  });

  it("previsualizar devuelve sin_configuracion cuando falta el CUIT del emisor", async () => {
    vi.stubEnv("ARCA_CUIT", "");
    const resultado = await prepararFacturaConActor({ orderId: pedido.id, alicuotas: [] }, actorVista);
    expect(resultado).toEqual({ ok: false, codigo: "sin_configuracion" });
    expect(dependencias.obtenerTicketAcceso).not.toHaveBeenCalled();
    expect(dependencias.reservarFacturaEnBase).not.toHaveBeenCalled();
    expect(dependencias.solicitarCae).not.toHaveBeenCalled();
  });

  it("emitir devuelve sin_configuracion si falta el punto de venta, antes de ticket o reserva", async () => {
    vi.stubEnv("ARCA_PUNTO_VENTA", "");
    const resultado = await emitirFacturaConActor({ orderId: pedido.id, alicuotas: [] }, actor);
    expect(resultado).toEqual({ ok: false, codigo: "sin_configuracion" });
    expect(dependencias.obtenerTicketAcceso).not.toHaveBeenCalled();
    expect(dependencias.obtenerUltimoAutorizado).not.toHaveBeenCalled();
    expect(dependencias.reservarFacturaEnBase).not.toHaveBeenCalled();
    expect(dependencias.solicitarCae).not.toHaveBeenCalled();
  });

  it("mantiene invalido para datos fiscales inválidos del pedido y no contacta ARCA", async () => {
    const pedidoInvalido: PedidoFacturacionArca = { ...pedido, condicionFiscal: "RESPONSABLE_INSCRIPTO" };
    dependencias.leerPedidoParaFactura.mockResolvedValue(pedidoInvalido);
    const vista = await prepararFacturaConActor({ orderId: pedido.id, alicuotas: [] }, actorVista);
    const emision = await emitirFacturaConActor({ orderId: pedido.id, alicuotas: [] }, actor);
    expect(vista).toEqual({ ok: false, codigo: "invalido" });
    expect(emision).toEqual({ ok: false, codigo: "invalido" });
    expect(dependencias.obtenerTicketAcceso).not.toHaveBeenCalled();
    expect(dependencias.obtenerUltimoAutorizado).not.toHaveBeenCalled();
    expect(dependencias.reservarFacturaEnBase).not.toHaveBeenCalled();
    expect(dependencias.solicitarCae).not.toHaveBeenCalled();
  });

  it("marca incierto si el transporte WSFE falla y no devuelve comprobante incompleto", async () => {
    dependencias.solicitarCae.mockRejectedValue(new Error("transporte ficticio"));
    const resultado = await emitirFacturaConActor({ orderId: pedido.id, alicuotas: [] }, actor);
    expect(resultado).toEqual({ ok: false, codigo: "incierto" });
    expect(dependencias.actualizarIntentoEnBase).toHaveBeenCalledWith(actor.id, "attempt-test", "uncertain");
    expect(dependencias.leerFacturaEnBase).not.toHaveBeenCalled();
  });

  it("propaga el código de ticket vigente sin filtrar detalles sensibles en emisión ni reconciliación", async () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    dependencias.obtenerTicketAcceso.mockRejectedValue(new Error("ticket_arca_ya_vigente"));
    const emision = await emitirFacturaConActor({ orderId: pedido.id, alicuotas: [] }, actor);
    expect(emision).toEqual({ ok: false, codigo: "ticket_arca_ya_vigente" });

    dependencias.leerFacturaEnBase.mockResolvedValue({
      ...factura, estado: "incierto", attemptId: "attempt-test", payload: { total: 100 },
    });
    const reconciliacion = await reconciliarFactura(pedido.id);
    expect(reconciliacion).toEqual({ ok: false, codigo: "ticket_arca_ya_vigente" });
    expect(errorLog).toHaveBeenCalledWith("[arca.emitir] Falla antes de solicitar el CAE:", "ticket_arca_ya_vigente");
    expect(errorLog).toHaveBeenCalledWith("[arca.reconciliar] Falla al consultar el comprobante:", "ticket_arca_ya_vigente");
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain("fixture-token");
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain("fixture-sign");
  });
});
