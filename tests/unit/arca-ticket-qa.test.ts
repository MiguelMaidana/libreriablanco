import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import forge from "node-forge";
import { obtenerTicketAcceso } from "@/lib/arca/wsaa";
import type { ReservaTicketArca, TicketGuardadoArca } from "@/services/arca-ticket-datos";

// Datos ficticios: ninguna prueba consulta WSAA ni Supabase.
const inicio = Date.parse("2026-12-09T12:00:00Z");
const credenciales = { cuit: "30123456789", certificadoPem: "certificado-ficticio", clavePrivadaPem: "clave-ficticia" };
const nuevo = { token: "token-ficticio-nuevo", sign: "firma-ficticia-nueva", venceEn: inicio + 3_600_000 };

function respuesta(ticket = nuevo) {
  const xml = `<loginTicketResponse><credentials><token>${ticket.token}</token><sign>${ticket.sign}</sign></credentials><header><expirationTime>${new Date(ticket.venceEn).toISOString()}</expirationTime></header></loginTicketResponse>`;
  return new Response(`<soap:Envelope><soap:Body><loginCmsReturn>${xml.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</loginCmsReturn></soap:Body></soap:Envelope>`);
}

function escenario(inicial: TicketGuardadoArca | null = null) {
  const reserva: ReservaTicketArca = {
    ...(inicial ?? { token: null, sign: null, venceEn: null, obtenidoEn: null }),
    propietario: "propietario-qa", version: 1, reservaHasta: inicio + 30_000,
  };
  const persistencia = {
    leer: vi.fn(async (): Promise<TicketGuardadoArca | null> => inicial),
    reservar: vi.fn(async () => reserva),
    guardar: vi.fn(async () => true),
    liberar: vi.fn(async () => undefined),
  };
  const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => respuesta());
  return { persistencia, fetcher, reserva, opciones: {
    persistencia, fetcher, firmador: () => "cms-ficticio", idReserva: () => "propietario-qa",
  } };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(inicio);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("QA adversarial del ticket persistente", () => {
  it("renueva y guarda cuando el ticket entra en el margen y WSAA lo concede", async () => {
    const { opciones, fetcher, persistencia } = escenario({ ...nuevo, token: "token-anterior", venceEn: inicio + 600_000, obtenidoEn: inicio - 1000 });
    expect(await obtenerTicketAcceso(credenciales, opciones)).toEqual(nuevo);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(persistencia.guardar).toHaveBeenCalledWith(expect.anything(), "propietario-qa", 1, nuevo, inicio);
    expect(persistencia.liberar).toHaveBeenCalledOnce();
  });

  it("mantiene la identidad del mismo certificado al cambiar LF por CRLF", async () => {
    // Certificado efímero ficticio, generado solo para comprobar equivalencia DER.
    const par = forge.pki.rsa.generateKeyPair(512);
    const certificado = forge.pki.createCertificate();
    certificado.publicKey = par.publicKey;
    certificado.serialNumber = "01";
    certificado.sign(par.privateKey);
    const pemCrLf = forge.pki.certificateToPem(certificado);
    const pemLf = pemCrLf.replace(/\r\n/g, "\n");
    const der = (pem: string) => forge.asn1.toDer(forge.pki.certificateToAsn1(forge.pki.certificateFromPem(pem))).getBytes();
    expect(der(pemLf)).toBe(der(pemCrLf));
    const { opciones, persistencia } = escenario({ ...nuevo, obtenidoEn: inicio });
    await obtenerTicketAcceso({ ...credenciales, certificadoPem: pemCrLf }, opciones);
    await obtenerTicketAcceso({ ...credenciales, certificadoPem: pemLf }, opciones);
    expect(persistencia.leer.mock.calls[0]).toEqual(persistencia.leer.mock.calls[1]);
  });

  it.each([
    ["token vacío", { token: "" }],
    ["firma vacía", { sign: "" }],
    ["fecha inválida", { venceEn: NaN }],
    ["vencido", { venceEn: inicio - 1 }],
    ["token solo espacios", { token: "   " }],
    ["firma solo espacios", { sign: "   " }],
  ])("descarta por separado un ticket corrupto: %s", async (_nombre, cambio) => {
    const { opciones, fetcher } = escenario({ ...nuevo, obtenidoEn: inicio - 1000, ...cambio });
    expect(await obtenerTicketAcceso(credenciales, opciones)).toEqual(nuevo);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("no devuelve un ticket que venció durante la lectura de la reserva", async () => {
    const { opciones, persistencia, reserva } = escenario();
    persistencia.reservar.mockImplementation(async () => {
      vi.setSystemTime(inicio + 2000);
      return { ...reserva, ...nuevo, venceEn: inicio + 1000, propietario: "otro" };
    });
    const resultado = await obtenerTicketAcceso(credenciales, opciones).catch(() => null);
    expect(resultado === null || resultado.venceEn > Date.now()).toBe(true);
  });

  it("no devuelve un ticket que venció durante la espera de otro consumidor", async () => {
    const { opciones, persistencia, reserva } = escenario();
    persistencia.reservar.mockResolvedValue({ ...reserva, propietario: "otro" });
    persistencia.leer.mockResolvedValueOnce(null).mockImplementation(async () => {
      vi.setSystemTime(inicio + 2000);
      return { ...nuevo, venceEn: inicio + 1000, obtenidoEn: inicio };
    });
    const resultado = await obtenerTicketAcceso(credenciales, opciones).catch(() => null);
    expect(resultado === null || resultado.venceEn > Date.now()).toBe(true);
  });

  it("rechaza un ticket ya vencido en la respuesta escapada de WSAA", async () => {
    const { opciones, fetcher, persistencia } = escenario();
    fetcher.mockImplementation(async () => respuesta({ ...nuevo, venceEn: inicio - 1 }));
    await expect(obtenerTicketAcceso(credenciales, opciones)).rejects.toThrow();
    expect(persistencia.guardar).not.toHaveBeenCalled();
  });

  it("agota la espera a los 30 s sin reintentar HTTP ni liberar una reserva ajena", async () => {
    const { opciones, persistencia, fetcher, reserva } = escenario();
    persistencia.reservar.mockResolvedValue({ ...reserva, propietario: "otro" });
    await expect(obtenerTicketAcceso(credenciales, {
      ...opciones, esperar: async (ms) => { vi.setSystemTime(Date.now() + ms); },
    })).rejects.toThrow("arca_ticket_espera_agotada");
    expect(Date.now() - inicio).toBe(30_000);
    expect(fetcher).not.toHaveBeenCalled();
    expect(persistencia.liberar).not.toHaveBeenCalled();
  });

  it("aborta WSAA a los 15 s y libera la reserva sin reintentar", async () => {
    const { opciones, fetcher, persistencia } = escenario();
    fetcher.mockImplementation((_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("abortado_ficticio")));
    }));
    const comprobacion = expect(obtenerTicketAcceso(credenciales, opciones)).rejects.toThrow("abortado_ficticio");
    await vi.advanceTimersByTimeAsync(15_000);
    await comprobacion;
    expect(fetcher).toHaveBeenCalledOnce();
    expect(persistencia.liberar).toHaveBeenCalledOnce();
  });

  it("no clasifica un fault por su texto libre ni filtra el cuerpo SOAP", async () => {
    const { opciones, fetcher, persistencia } = escenario();
    fetcher.mockResolvedValue(new Response("<Fault><faultcode>coe.otro</faultcode><faultstring>coe.alreadyAuthenticated token-ficticio</faultstring></Fault>", { status: 500 }));
    await expect(obtenerTicketAcceso(credenciales, opciones)).rejects.toThrow("arca_wsaa_http_error");
    expect(persistencia.liberar).toHaveBeenCalledOnce();
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("token-ficticio");
  });

  it("un guardado rechazado y una liberación fallida no impiden usar el ticket actual", async () => {
    const { opciones, persistencia } = escenario();
    persistencia.guardar.mockResolvedValue(false);
    persistencia.liberar.mockRejectedValue(new Error("detalle_ficticio_privado"));
    expect(await obtenerTicketAcceso(credenciales, opciones)).toEqual(nuevo);
    expect(console.error).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toMatch(/token-ficticio|firma-ficticia|detalle_ficticio/);
  });

  it("una falla de reserva detiene la consulta antes de WSAA", async () => {
    const { opciones, persistencia, fetcher } = escenario();
    persistencia.reservar.mockRejectedValue(new Error("arca_ticket_reserva_fallida"));
    await expect(obtenerTicketAcceso(credenciales, opciones)).rejects.toThrow("arca_ticket_reserva_fallida");
    expect(fetcher).not.toHaveBeenCalled();
  });
});
