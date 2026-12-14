import { beforeEach, describe, expect, it, vi } from "vitest";
import { motivoRechazo } from "@/lib/arca/rechazo";
import { solicitarCae, type SolicitudCae } from "@/lib/arca/wsfe";
import { validarCheckout } from "@/lib/validations/checkout";
import type { PedidoFacturacionArca } from "@/types/arca";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin", () => ({ crearClienteAdmin: () => ({ rpc }) }));
import { reservarFacturaEnBase } from "@/services/arca-datos";

const pedido: PedidoFacturacionArca = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", numero: "LB-QA", totalCentavos: 10000,
  pagoConfirmado: true, estadoPedido: "CONFIRMED", tipoDocumento: "CUIT",
  numeroDocumento: "20123456786", condicionFiscal: "RESPONSABLE_INSCRIPTO", razonSocial: "Cliente ficticio",
  items: [],
};
const solicitud: SolicitudCae = {
  pedido, tipo: "A", puntoVenta: 1, numero: 1, detalles: [],
  totales: { totalCentavos: 10000, netoCentavos: 0, ivaCentavos: 0, exentoCentavos: 10000, iva: [] },
};
const ticket = { token: "token-qa-ficticio", sign: "firma-qa-ficticia", venceEn: Date.now() + 60000 };

describe("QA independiente: rechazo definitivo y respuestas ambiguas", () => {
  it.each(["", "<Resultado>P</Resultado>", "<Resultado>?</Resultado>"])("no interpreta como rechazo una respuesta ambigua: %s", async (contenido) => {
    await expect(solicitarCae(ticket, "20999999999", solicitud,
      async () => new Response(`<FECAESolicitarResult>${contenido}</FECAESolicitarResult>`)))
      .rejects.toThrow("arca_resultado_inconcluso");
  });

  it("un rechazo con CAE se considera contradictorio, sin liberar el número", async () => {
    await expect(solicitarCae(ticket, "20999999999", solicitud, async () => new Response(
      "<FECAESolicitarResult><Resultado>R</Resultado><CAE>12345678901234</CAE></FECAESolicitarResult>")))
      .rejects.toThrow("arca_resultado_contradictorio");
  });

  it("traduce el rechazo desde XML sin publicar el mensaje externo", async () => {
    const respuesta = await solicitarCae(ticket, "20999999999", solicitud, async () => new Response(
      "<FECAESolicitarResult><Resultado>R</Resultado><CAE/><Observaciones><Obs><Code>10069</Code><Msg>CUIT 20123456786 token-qa-ficticio</Msg></Obs></Observaciones></FECAESolicitarResult>"));
    const mensaje = motivoRechazo({ observations: respuesta.observaciones });
    expect(mensaje).toBe("ARCA 10069 · El CUIT del comprador no puede ser el de la librería.");
    expect(mensaje).not.toMatch(/20123456786|token-qa/);
  });

  it.each([null, undefined, 3, {}, { errors: null }, { errors: [null, {}, "10069"] },
    { errors: [{ codigo: "99999", mensaje: "CUIT 20123456786" }] }])("no publica resoluciones desconocidas: %j", (resolucion) => {
    expect(motivoRechazo(resolucion)).toBeUndefined();
  });
});

describe("QA independiente: diagnóstico controlado de reserva", () => {
  beforeEach(() => rpc.mockReset());
  const reservar = () => reservarFacturaEnBase("actor-qa", pedido, "20999999999", 1, "A", 0, {}, false);

  it.each(["arca_serie_ocupada", "arca_reconciliacion_pendiente", "arca_ya_autorizada", "fiscal_conflict"])("conserva el motivo seguro %s", async (message) => {
    rpc.mockResolvedValue({ error: { code: "P0001", message }, data: null });
    await expect(reservar()).rejects.toThrow(new RegExp(`^${message}$`));
  });

  it("oculta el detalle de PostgreSQL al chocar con una numeración activa", async () => {
    rpc.mockResolvedValue({ error: { code: "23505", message: "duplicate issuer_cuit 20999999999" }, data: null });
    await expect(reservar()).rejects.toThrow(/^arca_reserva_conflicto_unico$/);
  });

  it("oculta errores RPC que contienen datos fiscales", async () => {
    rpc.mockResolvedValue({ error: { code: "P0001", message: "CUIT 20999999999" }, data: null });
    await expect(reservar()).rejects.toThrow(/^arca_reserva_error_rpc$/);
  });

  it("distingue una respuesta vacía de un conflicto de numeración", async () => {
    rpc.mockResolvedValue({ error: null, data: null });
    await expect(reservar()).rejects.toThrow(/^arca_reserva_sin_datos$/);
  });
});

describe("QA independiente: CUIT del emisor en checkout", () => {
  const entrada = {
    nombre: "Ana", apellido: "Prueba", email: "qa@example.com", telefono: "1112345678",
    claveSolicitud: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", facturaAbierta: true,
    tipoDocumento: "CUIT", numeroDocumento: "20-12345678-6", razonSocial: "Cliente ficticio",
  };
  it.each(["RESPONSABLE_INSCRIPTO", "MONOTRIBUTISTA"])("bloquea el emisor para %s y acepta otro CUIT emisor", (condicionFiscal) => {
    expect(validarCheckout({ ...entrada, condicionFiscal }, "20123456786")).toMatchObject({
      ok: false, errores: { numeroDocumento: "El CUIT del comprador no puede ser el de la librería." },
    });
    expect(validarCheckout({ ...entrada, condicionFiscal }, "20999999999").ok).toBe(true);
  });
  it("la compra sin A ignora datos fiscales residuales iguales al emisor", () => {
    expect(validarCheckout({ ...entrada, facturaAbierta: false }, "20123456786")).toMatchObject({
      ok: true, datos: { factura: null },
    });
  });
});
