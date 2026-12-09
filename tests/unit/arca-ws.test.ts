import { afterEach, describe, expect, it, vi } from "vitest";
import { armarSolicitudCaeXml, interpretarConsultaComprobante, solicitarCae } from "@/lib/arca/wsfe";
import { limpiarTicketAccesoParaTests, obtenerTicketAcceso } from "@/lib/arca/wsaa";
import type { PedidoFacturacionArca } from "@/types/arca";

afterEach(() => {
  limpiarTicketAccesoParaTests();
  vi.restoreAllMocks();
});

const ticket = { token: "ticket-de-prueba", sign: "firma-de-prueba", venceEn: Date.now() + 60_000 };

describe("clientes de homologación ARCA con respuestas simuladas", () => {
  it("firma el TRA mediante el adaptador y obtiene el ticket temporal de WSAA", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(
      "<loginTicketResponse><credentials><token>token-sanitizado</token><sign>firma-sanitizada</sign></credentials><header><expirationTime>2026-12-05T22:00:00Z</expirationTime></header></loginTicketResponse>",
      { status: 200 },
    ));
    const firmador = vi.fn(() => "cms-simulado");
    const resultado = await obtenerTicketAcceso(
      { cuit: "30123456789", certificadoPem: "", clavePrivadaPem: "" },
      { ahora: Date.parse("2026-12-05T12:00:00Z"), fetcher, firmador },
    );
    expect(firmador).toHaveBeenCalledWith(expect.stringContaining("<service>wsfe</service>"));
    expect(fetcher.mock.calls[0][0]).toBe("https://wsaahomo.afip.gov.ar/ws/services/LoginCms");
    expect(resultado).toMatchObject({ token: "token-sanitizado", sign: "firma-sanitizada" });
  });

  it("lee el ticket escapado dentro del sobre SOAP, como responde WSAA de homologación", async () => {
    // Forma real observada el 2026-12-09: loginTicketResponse escapado como texto en <loginCmsReturn>.
    const interno = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><loginTicketResponse version="1.0"><header><source>CN=wsaahomo, O=AFIP, C=AR</source><expirationTime>2026-12-05T23:59:00.000-03:00</expirationTime></header><credentials><token>PD94bWwgdG9rZW4=</token><sign>c2lnbg==</sign></credentials></loginTicketResponse>';
    const escapado = interno.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const sobre = `<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body><loginCmsResponse xmlns="http://wsaa.view.sua.dvadac.desein.afip.gov"><loginCmsReturn>${escapado}</loginCmsReturn></loginCmsResponse></soapenv:Body></soapenv:Envelope>`;
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(sobre, { status: 200 }));
    const resultado = await obtenerTicketAcceso(
      { cuit: "30123456789", certificadoPem: "", clavePrivadaPem: "" },
      { ahora: Date.parse("2026-12-05T12:00:00Z"), fetcher, firmador: () => "cms-simulado" },
    );
    expect(resultado).toMatchObject({ token: "PD94bWwgdG9rZW4=", sign: "c2lnbg==", venceEn: Date.parse("2026-12-05T23:59:00.000-03:00") });
  });

  it("incluye el motivo del fault de WSAA en el error (p. ej. ticket todavía vigente)", async () => {
    const fault = '<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body><soapenv:Fault><faultcode xmlns:ns1="http://xml.apache.org/axis/">ns1:coe.alreadyAuthenticated</faultcode><faultstring>El CEE ya posee un TA valido para el acceso al WSN solicitado</faultstring></soapenv:Fault></soapenv:Body></soapenv:Envelope>';
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(fault, { status: 500 }));
    await expect(obtenerTicketAcceso(
      { cuit: "30123456789", certificadoPem: "", clavePrivadaPem: "" },
      { fetcher, firmador: () => "cms-simulado" },
    )).rejects.toThrow("WSAA respondió HTTP 500: El CEE ya posee un TA valido para el acceso al WSN solicitado");
  });

  it("arma el XML escapado y procesa una respuesta de autorización sanitizada de WSFEv1", async () => {
    const pedido: PedidoFacturacionArca = {
      id: "pedido-1", numero: "LB-1001", totalCentavos: 12100, pagoConfirmado: true,
      estadoPedido: "CONFIRMED",
      tipoDocumento: "CUIT", numeroDocumento: "30123456789", condicionFiscal: "RESPONSABLE_INSCRIPTO", razonSocial: "Librería & Blanco",
      items: [{ id: "item-1", productoId: "p1", nombre: "Cuaderno", cantidad: 1, subtotalCentavos: 12100, alicuotaSnapshot: 21 }],
    };
    const solicitud = {
      pedido, tipo: "A" as const, puntoVenta: 1, numero: 42,
      detalles: [{ orderItemId: "item-1", descripcion: "Cuaderno", cantidad: 1, alicuotaOriginal: 21 as const, alicuotaAplicada: 21 as const, subtotalCentavos: 12100, netoCentavos: 10000, ivaCentavos: 2100, exentoCentavos: 0 }],
      totales: { netoCentavos: 10000, ivaCentavos: 2100, exentoCentavos: 0, totalCentavos: 12100, iva: [{ id: 5, baseCentavos: 10000, importeCentavos: 2100 }] },
    };
    const ticketConCaracterXml = { ...ticket, token: "ticket&demo" };
    const solicitudXml = armarSolicitudCaeXml(ticketConCaracterXml, "30123456789", solicitud);
    expect(solicitudXml).toContain("<ar:CbteTipo>1</ar:CbteTipo>");
    expect(solicitudXml).toContain("<ar:FECAEDetRequest>");
    expect(solicitudXml).toContain("<ar:Concepto>1</ar:Concepto>");
    expect(solicitudXml).toContain("<ar:ImpTotal>121.00</ar:ImpTotal>");
    expect(solicitudXml).toContain("<ar:Iva><ar:AlicIva><ar:Id>5</ar:Id>");
    expect(solicitudXml).toContain('<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ar="http://ar.gov.afip.dif.FEV1/">');
    expect(solicitudXml).toContain("<ar:Token>ticket&amp;demo</ar:Token>");

    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(
      "<soap:Envelope xmlns:soap='urn:soap'><soap:Body><FECAESolicitarResponse><FECAESolicitarResult><FeDetResp><FECAEDetResponse><Resultado>A</Resultado><CAE>12345678901234</CAE><CAEFchVto>20261215</CAEFchVto><Observaciones/></FECAEDetResponse></FeDetResp></FECAESolicitarResult></FECAESolicitarResponse></soap:Body></soap:Envelope>",
      { status: 200 },
    ));
    const respuesta = await solicitarCae(ticket, "30123456789", solicitud, fetcher);
    expect(respuesta).toEqual({ resultado: "A", cae: "12345678901234", vencimiento: "20261215", errores: [], observaciones: [] });
  });

  it("trata la ausencia confirmada como ausente y los resultados incompletos como inconclusos", () => {
    expect(interpretarConsultaComprobante({ FECompConsultarResult: { Errors: { Err: { Code: "602", Msg: "Sin datos" } } } })).toEqual({ tipo: "ausente" });
    expect(interpretarConsultaComprobante({ FECompConsultarResult: { Errors: { Err: { Code: "500", Msg: "Error transitorio" } } } })).toEqual({ tipo: "inconcluso" });
    expect(interpretarConsultaComprobante({ FECompConsultarResult: { ResultGet: { CbteNro: "42" } } })).toEqual({ tipo: "inconcluso" });
  });
});
