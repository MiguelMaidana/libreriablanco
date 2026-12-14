import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActorFacturacionArca, PedidoFacturacionArca } from "@/types/arca";

const dependencias = vi.hoisted(() => ({
  leerPedidoParaFactura: vi.fn(), reservarFacturaEnBase: vi.fn(), actualizarIntentoEnBase: vi.fn(),
  leerFacturaEnBase: vi.fn(), consultarComprobante: vi.fn(), fechaArca: vi.fn(),
  interpretarConsultaComprobante: vi.fn(), obtenerUltimoAutorizado: vi.fn(), solicitarCae: vi.fn(), obtenerTicketAcceso: vi.fn(),
}));

vi.mock("@/services/arca-datos", () => ({
  leerPedidoParaFactura: dependencias.leerPedidoParaFactura,
  reservarFacturaEnBase: dependencias.reservarFacturaEnBase,
  actualizarIntentoEnBase: dependencias.actualizarIntentoEnBase,
  leerFacturaEnBase: dependencias.leerFacturaEnBase,
}));
vi.mock("@/services/arca-ticket-datos", () => ({}));
vi.mock("@/lib/arca/wsaa", () => ({ obtenerTicketAcceso: dependencias.obtenerTicketAcceso }));
vi.mock("@/lib/arca/wsfe", () => ({
  consultarComprobante: dependencias.consultarComprobante,
  fechaArca: dependencias.fechaArca,
  interpretarConsultaComprobante: dependencias.interpretarConsultaComprobante,
  obtenerUltimoAutorizado: dependencias.obtenerUltimoAutorizado,
  solicitarCae: dependencias.solicitarCae,
}));

import { emitirFacturaConActor } from "@/services/arca-facturacion";

const actor: ActorFacturacionArca = { id: "actor-ficticio", permisos: new Set(["INVOICES:CREATE"]), esSuperadmin: false };
const pedido: PedidoFacturacionArca = {
  id: "pedido-ficticio", numero: "LB-1013", totalCentavos: 10000, pagoConfirmado: true,
  estadoPedido: "CONFIRMED", tipoDocumento: "DNI", numeroDocumento: "12345678",
  condicionFiscal: "CONSUMIDOR_FINAL", razonSocial: null,
  items: [{ id: "item-ficticio", productoId: "producto-ficticio", nombre: "Libro de prueba", cantidad: 1,
    subtotalCentavos: 10000, alicuotaSnapshot: 0 }],
};

describe("rechazos de emisión de WSFE", () => {
  afterEach(() => vi.restoreAllMocks());
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("ARCA_CUIT", "30123456789");
    vi.stubEnv("ARCA_PUNTO_VENTA", "3");
    vi.stubEnv("ARCA_EMISOR_CONDICION", "RESPONSABLE_INSCRIPTO");
    vi.stubEnv("ARCA_CERTIFICATE_PEM", "certificado-ficticio");
    vi.stubEnv("ARCA_PRIVATE_KEY_PEM", "clave-ficticia");
    dependencias.leerPedidoParaFactura.mockResolvedValue(pedido);
    dependencias.obtenerTicketAcceso.mockResolvedValue({ token: "token-ficticio", sign: "firma-ficticia", venceEn: Date.now() + 60_000 });
    dependencias.obtenerUltimoAutorizado.mockResolvedValue(12);
    dependencias.fechaArca.mockReturnValue("20261212");
    dependencias.reservarFacturaEnBase.mockResolvedValue({ invoice_id: "factura-ficticia", attempt_id: "intento-ficticio", number: 13 });
    dependencias.solicitarCae.mockResolvedValue({
      resultado: "R", cae: null, vencimiento: null, errores: [{ codigo: "1002", mensaje: "Monto ficticio no válido" }],
      observaciones: [{ codigo: "1001", mensaje: "Condición IVA del receptor inválida para 12345678" }],
    });
    dependencias.consultarComprobante.mockResolvedValue({});
    dependencias.interpretarConsultaComprobante.mockReturnValue({ tipo: "ausente" });
    dependencias.actualizarIntentoEnBase.mockResolvedValue(undefined);
  });

  it.each(["errores", "observaciones"])("traduce 10069 en %s sin publicar el mensaje fiscal", async (campo) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    dependencias.solicitarCae.mockResolvedValueOnce({
      resultado: "R", errores: [], observaciones: [], [campo]: [{ codigo: "10069", mensaje: "DocNro 12345678" }],
    });
    expect(await emitirFacturaConActor({ orderId: pedido.id, alicuotas: [] }, actor)).toEqual({
      ok: false, codigo: "rechazado", motivo: "ARCA 10069 · El CUIT del comprador no puede ser el de la librería.",
    });
  });

  it("una aprobación incompleta sin comprobante consultable sigue bloqueando la serie", async () => {
    dependencias.solicitarCae.mockResolvedValueOnce({ resultado: "A", cae: null, vencimiento: null });
    expect(await emitirFacturaConActor({ orderId: pedido.id, alicuotas: [] }, actor)).toEqual({ ok: false, codigo: "incierto" });
    expect(dependencias.actualizarIntentoEnBase).toHaveBeenCalledWith(actor.id, "intento-ficticio", "uncertain");
  });

  it("registra el conflicto de reserva antes de solicitar CAE", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    dependencias.reservarFacturaEnBase.mockRejectedValueOnce(new Error("arca_reserva_conflicto_unico"));
    await emitirFacturaConActor({ orderId: pedido.id, alicuotas: [] }, actor);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("antes de solicitar"), "arca_reserva_conflicto_unico");
    expect(dependencias.solicitarCae).not.toHaveBeenCalled();
  });

  it("persiste y registra los códigos y mensajes de observaciones sin datos sensibles", async () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const resultado = await emitirFacturaConActor({ orderId: pedido.id, alicuotas: [] }, actor);

    expect(resultado).toEqual({ ok: false, codigo: "rechazado" });
    const resolucion = dependencias.actualizarIntentoEnBase.mock.calls.find((llamada) => llamada[2] === "rejected")?.[3];
    expect(resolucion).toEqual({
      errors: [{ codigo: "1002", mensaje: "Monto ficticio no válido" }],
      observations: [{ codigo: "1001", mensaje: "Condición IVA del receptor inválida para 12345678" }],
    });
    expect(errorLog).toHaveBeenCalledWith("[arca.emitir] ARCA rechazó el comprobante:", JSON.stringify({
      errores: [{ codigo: "1002", mensaje: "Monto ficticio no válido" }],
      observaciones: [{ codigo: "1001", mensaje: "Condición IVA del receptor inválida para [redactado]" }],
    }));
    expect(JSON.stringify(errorLog.mock.calls)).not.toMatch(/token-ficticio|firma-ficticia|12345678/);
  });

  it("valida una condición no mapeada antes de pedir ticket o consultar numeración", async () => {
    const pedidoInvalido = { ...pedido, condicionFiscal: "CONDICION_FICTICIA" } as unknown as PedidoFacturacionArca;
    dependencias.leerPedidoParaFactura.mockResolvedValue(pedidoInvalido);

    const resultado = await emitirFacturaConActor({ orderId: pedido.id, alicuotas: [] }, actor);

    expect(resultado).toEqual({ ok: false, codigo: "error" });
    expect(dependencias.obtenerTicketAcceso).not.toHaveBeenCalled();
    expect(dependencias.obtenerUltimoAutorizado).not.toHaveBeenCalled();
    expect(dependencias.solicitarCae).not.toHaveBeenCalled();
  });

  it("no registra el documento completo aunque WSFE lo devuelva con separadores", async () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    dependencias.solicitarCae.mockResolvedValue({
      resultado: "R", cae: null, vencimiento: null, errores: [],
      observaciones: [{ codigo: "1001", mensaje: "Documento del receptor 12.345.678 no válido" }],
    });
    expect(await emitirFacturaConActor({ orderId: pedido.id, alicuotas: [] }, actor))
      .toEqual({ ok: false, codigo: "rechazado" });
    const log = JSON.stringify(errorLog.mock.calls);
    expect(log).not.toContain("12.345.678");
    expect(log).not.toContain("12345678");
  });
});
