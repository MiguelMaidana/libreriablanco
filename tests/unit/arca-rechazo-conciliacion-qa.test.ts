import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActorFacturacionArca, PedidoFacturacionArca } from "@/types/arca";

const deps = vi.hoisted(() => ({
  leerPedidoParaFactura: vi.fn(), reservarFacturaEnBase: vi.fn(), actualizarIntentoEnBase: vi.fn(),
  leerFacturaEnBase: vi.fn(), consultarComprobante: vi.fn(), interpretarConsultaComprobante: vi.fn(),
  obtenerUltimoAutorizado: vi.fn(), solicitarCae: vi.fn(), obtenerTicketAcceso: vi.fn(),
}));
vi.mock("@/services/arca-datos", () => deps);
vi.mock("@/lib/arca/wsaa", () => ({ obtenerTicketAcceso: deps.obtenerTicketAcceso }));
vi.mock("@/lib/arca/wsfe", () => ({ ...deps, fechaArca: () => "20261214" }));
import { emitirFacturaConActor } from "@/services/arca-facturacion";

const actor: ActorFacturacionArca = { id: "actor-qa", permisos: new Set(["INVOICES:CREATE"]), esSuperadmin: false };
const pedido: PedidoFacturacionArca = {
  id: "pedido-qa", numero: "LB-QA", totalCentavos: 10000, pagoConfirmado: true, estadoPedido: "CONFIRMED",
  tipoDocumento: "CUIT", numeroDocumento: "20123456786", condicionFiscal: "RESPONSABLE_INSCRIPTO",
  razonSocial: "Cliente ficticio", items: [{ id: "item-qa", productoId: null, nombre: "Libro ficticio",
    cantidad: 1, subtotalCentavos: 10000, alicuotaSnapshot: 0 }],
};
const autorizado = { tipo: 1, puntoVenta: 1, numero: 1, fecha: "20261214", documentoTipo: 80,
  documentoNumero: "20123456786", totalCentavos: 10000, netoCentavos: 0, exentoCentavos: 10000,
  ivaCentavos: 0, ivaPorAlicuota: [], cae: "12345678901234", vencimiento: "20261225" };

describe("QA independiente: liberación solo tras rechazo definitivo y ausencia", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("ARCA_CUIT", "20999999999");
    vi.stubEnv("ARCA_PUNTO_VENTA", "1");
    vi.stubEnv("ARCA_EMISOR_CONDICION", "RESPONSABLE_INSCRIPTO");
    vi.stubEnv("ARCA_CERTIFICATE_PEM", "certificado-ficticio");
    vi.stubEnv("ARCA_PRIVATE_KEY_PEM", "clave-ficticia");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    deps.leerPedidoParaFactura.mockResolvedValue(pedido);
    deps.obtenerTicketAcceso.mockResolvedValue({ token: "ficticio", sign: "ficticia" });
    deps.obtenerUltimoAutorizado.mockResolvedValue(0);
    deps.reservarFacturaEnBase.mockResolvedValue({ invoice_id: "factura-qa", attempt_id: "intento-qa", number: 1 });
    deps.solicitarCae.mockResolvedValue({ resultado: "R", cae: null, vencimiento: null,
      errores: [], observaciones: [{ codigo: "10069", mensaje: "CUIT ficticio" }] });
    deps.actualizarIntentoEnBase.mockResolvedValue(undefined);
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });
  const emitir = () => emitirFacturaConActor({ orderId: pedido.id, alicuotas: [] }, actor);
  const estados = () => deps.actualizarIntentoEnBase.mock.calls.map((llamada) => llamada[2]);

  it("rechazo más consulta inconclusa conserva la reserva", async () => {
    deps.interpretarConsultaComprobante.mockReturnValue({ tipo: "inconcluso" });
    expect(await emitir()).toEqual({ ok: false, codigo: "incierto" });
    expect(estados()).toEqual(["uncertain"]);
  });
  it("rechazo más fallo de consulta conserva la reserva", async () => {
    deps.consultarComprobante.mockRejectedValue(new Error("timeout-qa"));
    expect(await emitir()).toEqual({ ok: false, codigo: "incierto" });
    expect(estados()).toEqual(["uncertain"]);
  });
  it("rechazo más comprobante autorizado coincidente recupera el CAE", async () => {
    deps.interpretarConsultaComprobante.mockReturnValue({ tipo: "autorizado", datos: autorizado });
    deps.leerFacturaEnBase.mockResolvedValue({ estado: "autorizado", numero: 1 });
    expect(await emitir()).toMatchObject({ ok: true, data: { estado: "autorizado" } });
    expect(estados()).toEqual(["authorized"]);
  });
  it("rechazo más comprobante de otro receptor conserva el número ocupado", async () => {
    deps.interpretarConsultaComprobante.mockReturnValue({ tipo: "autorizado", datos: { ...autorizado, documentoNumero: "20999999999" } });
    expect(await emitir()).toEqual({ ok: true, data: { requiereNuevaConfirmacion: true, estado: "requiere_revision" } });
    expect(estados()).toEqual(["occupied"]);
  });
  it("rechazo más ausencia confirmada libera el número", async () => {
    deps.interpretarConsultaComprobante.mockReturnValue({ tipo: "ausente" });
    expect(await emitir()).toMatchObject({ ok: false, codigo: "rechazado", motivo: expect.stringContaining("10069") });
    expect(estados()).toEqual(["rejected"]);
  });
});
