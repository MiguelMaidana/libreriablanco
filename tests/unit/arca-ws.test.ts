import { afterEach, describe, expect, it, vi } from "vitest";
import forge from "node-forge";
import { armarSolicitudCaeXml, consultarCondicionesIvaReceptor, interpretarConsultaComprobante, solicitarCae } from "@/lib/arca/wsfe";
import { condicionIvaReceptorId } from "@/lib/arca/comprobante";
import { obtenerTicketAcceso } from "@/lib/arca/wsaa";
import type { PedidoFacturacionArca } from "@/types/arca";

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const ahora = Date.parse("2026-12-05T12:00:00Z");
const credenciales = (() => {
  const par = forge.pki.rsa.generateKeyPair(512);
  const certificado = forge.pki.createCertificate();
  certificado.publicKey = par.publicKey;
  certificado.serialNumber = "01";
  certificado.sign(par.privateKey);
  return {
    cuit: "30123456789",
    certificadoPem: forge.pki.certificateToPem(certificado),
    clavePrivadaPem: forge.pki.privateKeyToPem(par.privateKey),
  };
})();
const ticketVigente = { token: "ticket-de-prueba", sign: "firma-de-prueba", venceEn: ahora + 60 * 60_000 };
const respuestaTicket = (token = "token-sanitizado", sign = "firma-sanitizada") => {
  const interno = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><loginTicketResponse version="1.0"><credentials><token>${token}</token><sign>${sign}</sign></credentials><header><expirationTime>2026-12-05T23:59:00.000-03:00</expirationTime></header></loginTicketResponse>`;
  const escapado = interno.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  return `<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body><loginCmsResponse><loginCmsReturn>${escapado}</loginCmsReturn></loginCmsResponse></soapenv:Body></soapenv:Envelope>`;
};
const faultTicketVigente = `<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body><soapenv:Fault><faultcode xmlns:ns1="http://xml.apache.org/axis/">ns1:coe.alreadyAuthenticated</faultcode><faultstring>El CEE ya posee un TA valido para el acceso al WSN solicitado</faultstring></soapenv:Fault></soapenv:Body></soapenv:Envelope>`;

function crearPersistencia(inicial: typeof ticketVigente | null = null) {
  let guardado = inicial ? { ...inicial, obtenidoEn: ahora - 1000 } : null;
  let dueno: string | null = null;
  let version = 0;
  return {
    leer: vi.fn(async () => guardado ? { ...guardado } : null),
    reservar: vi.fn(async (_clave: unknown, propietario: string) => {
      if (!dueno) { dueno = propietario; version += 1; }
      return { ...(guardado ?? { token: null, sign: null, venceEn: null, obtenidoEn: null }), propietario: dueno, version, reservaHasta: ahora + 30_000 };
    }),
    guardar: vi.fn(async (_clave: unknown, propietario: string, versionReserva: number, nuevo: typeof ticketVigente, obtenidoEn: number) => {
      if (dueno !== propietario || version !== versionReserva) return false;
      guardado = { ...nuevo, obtenidoEn };
      return true;
    }),
    liberar: vi.fn(async (_clave: unknown, propietario: string) => { if (dueno === propietario) dueno = null; }),
    obtenerGuardado: () => guardado,
  };
}

describe("clientes de homologación ARCA con respuestas simuladas", () => {
  it.each([
    ["RESPONSABLE_INSCRIPTO", 1],
    ["EXENTO", 4],
    ["CONSUMIDOR_FINAL", 5],
    ["MONOTRIBUTISTA", 6],
  ] as const)("mapea la condición fiscal %s al código oficial %i", (condicion, codigo) => {
    expect(condicionIvaReceptorId(condicion)).toBe(codigo);
  });

  it("espera al renovador si la reserva contiene un ticket vencido", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(ahora);
    const persistencia = crearPersistencia();
    persistencia.reservar.mockImplementation(async (_clave, propietario) => {
      vi.setSystemTime(ahora + 2_000);
      return { token: "ticket-vencido", sign: "firma-vencida", venceEn: ahora + 1_000,
        obtenidoEn: ahora - 1_000, propietario: "otra-instancia", version: 1, reservaHasta: ahora + 30_000 };
    });
    let fila: typeof ticketVigente | null = null;
    persistencia.leer.mockImplementation(async () => fila ? { ...fila, obtenidoEn: ahora } : null);
    const esperar = vi.fn(async (ms: number) => {
      vi.setSystemTime(Date.now() + ms);
      fila = { ...ticketVigente, token: "ticket-renovado", sign: "firma-renovada" };
    });
    await expect(obtenerTicketAcceso(credenciales, { persistencia, esperar }))
      .resolves.toMatchObject({ token: "ticket-renovado", sign: "firma-renovada" });
    expect(esperar).toHaveBeenCalledOnce();
    expect(persistencia.liberar).not.toHaveBeenCalled();
  });

  it("sigue esperando si la relectura descubre que el ticket del otro consumidor venció", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(ahora);
    const persistencia = crearPersistencia();
    persistencia.reservar.mockResolvedValue({ token: null, sign: null, venceEn: null, obtenidoEn: null,
      propietario: "otra-instancia", version: 1, reservaHasta: ahora + 30_000 });
    let lecturas = 0;
    persistencia.leer.mockImplementation(async () => {
      lecturas += 1;
      if (lecturas === 1) return null;
      if (lecturas === 2) {
        vi.setSystemTime(ahora + 2_000);
        return { token: "ticket-vencido", sign: "firma-vencida", venceEn: ahora + 1_000, obtenidoEn: ahora - 1_000 };
      }
      return { ...ticketVigente, token: "ticket-renovado", sign: "firma-renovada", obtenidoEn: Date.now() };
    });
    const esperar = vi.fn(async () => undefined);
    await expect(obtenerTicketAcceso(credenciales, { persistencia, esperar }))
      .resolves.toMatchObject({ token: "ticket-renovado", sign: "firma-renovada" });
    expect(esperar).toHaveBeenCalledOnce();
    expect(persistencia.liberar).not.toHaveBeenCalled();
  });

  it("reutiliza entre consumidores un ticket persistido fuera del margen", async () => {
    const persistencia = crearPersistencia(ticketVigente);
    const fetcher = vi.fn<typeof fetch>();
    const primero = await obtenerTicketAcceso(credenciales, { ahora, persistencia, fetcher });
    const segundo = await obtenerTicketAcceso(credenciales, { ahora, persistencia, fetcher });
    expect(primero).toEqual(segundo);
    expect(fetcher).not.toHaveBeenCalled();
    expect(persistencia.leer).toHaveBeenCalledTimes(2);
  });

  it("lee el ticket escapado dentro de loginCmsReturn y lo persiste", async () => {
    const persistencia = crearPersistencia();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(respuestaTicket(), { status: 200 }));
    const resultado = await obtenerTicketAcceso(credenciales, { ahora, fetcher, persistencia, firmador: () => "cms-simulado", idReserva: () => "reserva-1" });
    expect(fetcher.mock.calls[0][0]).toBe("https://wsaahomo.afip.gov.ar/ws/services/LoginCms");
    expect(resultado).toEqual({ token: "token-sanitizado", sign: "firma-sanitizada", venceEn: Date.parse("2026-12-06T02:59:00Z") });
    expect(persistencia.obtenerGuardado()).toMatchObject(resultado);
    expect(await obtenerTicketAcceso(credenciales, { ahora, persistencia, fetcher })).toEqual(resultado);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("si WSAA responde HTTP 500 coe.alreadyAuthenticated reutiliza el ticket guardado todavía vigente", async () => {
    const persistencia = crearPersistencia({ ...ticketVigente, venceEn: ahora + 5 * 60_000 });
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(faultTicketVigente, { status: 500 }));
    const resultado = await obtenerTicketAcceso(credenciales, { ahora, fetcher, persistencia, firmador: () => "cms", idReserva: () => "reserva-2" });
    expect(resultado).toEqual({ ...ticketVigente, venceEn: ahora + 5 * 60_000 });
    expect(persistencia.guardar).not.toHaveBeenCalled();
  });

  it("devuelve el código específico si WSAA confirma que hay ticket vigente pero no está persistido", async () => {
    const persistencia = crearPersistencia();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(faultTicketVigente, { status: 500 }));
    await expect(obtenerTicketAcceso(credenciales, { ahora, fetcher, persistencia, firmador: () => "cms", idReserva: () => "reserva-3" }))
      .rejects.toThrow("ticket_arca_ya_vigente");
    expect(persistencia.liberar).toHaveBeenCalledOnce();
  });

  it("descarta un ticket vencido o incompleto y solicita otro", async () => {
    const persistencia = crearPersistencia({ token: "", sign: "firma", venceEn: ahora - 1 });
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(respuestaTicket(), { status: 200 }));
    const resultado = await obtenerTicketAcceso(credenciales, { ahora, fetcher, persistencia, firmador: () => "cms", idReserva: () => "reserva-4" });
    expect(resultado.token).toBe("token-sanitizado");
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("frena ante una falla de lectura sin consultar WSAA", async () => {
    const persistencia = crearPersistencia();
    persistencia.leer.mockRejectedValue(new Error("fallo"));
    const fetcher = vi.fn<typeof fetch>();
    await expect(obtenerTicketAcceso(credenciales, { ahora, persistencia, fetcher })).rejects.toThrow("fallo");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("usa el ticket en la solicitud actual si falla el guardado y registra un motivo fijo", async () => {
    const persistencia = crearPersistencia();
    persistencia.guardar.mockRejectedValue(new Error("detalle sensible simulado"));
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(respuestaTicket(), { status: 200 }));
    const resultado = await obtenerTicketAcceso(credenciales, { ahora, fetcher, persistencia, firmador: () => "cms", idReserva: () => "reserva-5" });
    expect(resultado.token).toBe("token-sanitizado");
    expect(errorLog).toHaveBeenCalledWith("[arca.wsaa] Falló el guardado del ticket obtenido");
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain("token-sanitizado");
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain("detalle sensible simulado");
  });

  it("arma el XML escapado y procesa una autorización de WSFE", async () => {
    const pedido: PedidoFacturacionArca = {
      id: "pedido-1", numero: "LB-1001", totalCentavos: 12100, pagoConfirmado: true, estadoPedido: "CONFIRMED",
      tipoDocumento: "CUIT", numeroDocumento: "30123456789", condicionFiscal: "RESPONSABLE_INSCRIPTO", razonSocial: "Librería & Blanco",
      items: [{ id: "item-1", productoId: "p1", nombre: "Cuaderno", cantidad: 1, subtotalCentavos: 12100, alicuotaSnapshot: 21 }],
    };
    const solicitud = {
      pedido, tipo: "A" as const, puntoVenta: 1, numero: 42,
      detalles: [{ orderItemId: "item-1", descripcion: "Cuaderno", cantidad: 1, alicuotaOriginal: 21 as const, alicuotaAplicada: 21 as const, subtotalCentavos: 12100, netoCentavos: 10000, ivaCentavos: 2100, exentoCentavos: 0 }],
      totales: { netoCentavos: 10000, ivaCentavos: 2100, exentoCentavos: 0, totalCentavos: 12100, iva: [{ id: 5, baseCentavos: 10000, importeCentavos: 2100 }] },
    };
    const xml = armarSolicitudCaeXml({ ...ticketVigente, token: "ticket&demo" }, "30123456789", solicitud);
    expect(xml).toContain("<ar:Token>ticket&amp;demo</ar:Token>");
    expect(xml).toContain("<ar:MonCotiz>1.000000</ar:MonCotiz><ar:CondicionIVAReceptorId>1</ar:CondicionIVAReceptorId><ar:Iva>");
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(
      "<soap:Envelope xmlns:soap='urn:soap'><soap:Body><FECAESolicitarResponse><FECAESolicitarResult><FeDetResp><FECAEDetResponse><Resultado>A</Resultado><CAE>12345678901234</CAE><CAEFchVto>20261215</CAEFchVto><Observaciones/></FECAEDetResponse></FeDetResp></FECAESolicitarResult></FECAESolicitarResponse></soap:Body></soap:Envelope>",
      { status: 200 },
    ));
    expect(await solicitarCae(ticketVigente, "30123456789", solicitud, fetcher)).toMatchObject({ resultado: "A", cae: "12345678901234" });
    await expect(solicitarCae(ticketVigente, "30123456789", solicitud,
      async () => new Response("<FECAESolicitarResult><Resultado>P</Resultado></FECAESolicitarResult>")))
      .rejects.toThrow("arca_resultado_inconcluso");
    fetcher.mockResolvedValue(new Response(
      "<soap:Envelope xmlns:soap='urn:soap'><soap:Body><FECAESolicitarResponse><FECAESolicitarResult><FeDetResp><FECAEDetResponse><Resultado>R</Resultado><Observaciones><Obs><Code>1001</Code><Msg>Condición fiscal ficticia no habilitada</Msg></Obs></Observaciones></FECAEDetResponse></FeDetResp></FECAESolicitarResult></FECAESolicitarResponse></soap:Body></soap:Envelope>",
      { status: 200 },
    ));
    await expect(solicitarCae(ticketVigente, "30123456789", solicitud, fetcher)).resolves.toMatchObject({
      resultado: "R", observaciones: [{ codigo: "1001", mensaje: "Condición fiscal ficticia no habilitada" }],
    });
    expect(interpretarConsultaComprobante({ FECompConsultarResult: { Errors: { Err: { Code: "602", Msg: "Sin datos" } } } })).toEqual({ tipo: "ausente" });
  });

  it("consulta las condiciones IVA del receptor sin filtrar por clase", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(
      "<soap:Envelope xmlns:soap='urn:soap'><soap:Body><FEParamGetCondicionIvaReceptorResponse><FEParamGetCondicionIvaReceptorResult><ResultGet><CondicionIvaReceptor><Id>5</Id><Desc>Consumidor Final</Desc><Cmp_Clase>F</Cmp_Clase></CondicionIvaReceptor></ResultGet></FEParamGetCondicionIvaReceptorResult></FEParamGetCondicionIvaReceptorResponse></soap:Body></soap:Envelope>",
      { status: 200 },
    ));
    const condiciones = await consultarCondicionesIvaReceptor(ticketVigente, "30123456789", fetcher);
    expect(condiciones).toEqual([{ id: 5, descripcion: "Consumidor Final", clase: "F" }]);
    const opciones = fetcher.mock.calls[0][1];
    expect(new Headers(opciones?.headers).get("soapaction")).toBe("http://ar.gov.afip.dif.FEV1/FEParamGetCondicionIvaReceptor");
    expect(String(opciones?.body)).not.toContain("Cmp_Clase");
  });
});
