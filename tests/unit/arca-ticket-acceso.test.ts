import { describe, expect, it, vi } from "vitest";
import { obtenerTicketAcceso } from "@/lib/arca/wsaa";

const ahora = Date.parse("2026-12-05T12:00:00Z");

function crearPersistencia() {
  const tickets = new Map<string, { token: string; sign: string; venceEn: number; obtenidoEn: number }>();
  const claveDe = (clave: { cuit: string; servicio: string; huellaCertificado: string }) => `${clave.cuit}:${clave.servicio}:${clave.huellaCertificado}`;
  const reservas = new Map<string, { propietario: string; version: number }>();
  return {
    leer: vi.fn(async (clave: { cuit: string; servicio: string; huellaCertificado: string }) => tickets.get(claveDe(clave)) ?? null),
    reservar: vi.fn(async (clave: { cuit: string; servicio: string; huellaCertificado: string }, propietario: string) => {
      const key = claveDe(clave);
      const reserva = reservas.get(key);
      if (!reserva) reservas.set(key, { propietario, version: 1 });
      const actual = reservas.get(key)!;
      return { ...(tickets.get(key) ?? { token: null, sign: null, venceEn: null, obtenidoEn: null }),
        propietario: actual.propietario, version: actual.version, reservaHasta: ahora + 30_000 };
    }),
    guardar: vi.fn(async (clave: { cuit: string; servicio: string; huellaCertificado: string }, propietario: string, version: number,
      ticket: { token: string; sign: string; venceEn: number }, obtenidoEn: number) => {
      const key = claveDe(clave);
      const reserva = reservas.get(key);
      if (!reserva || reserva.propietario !== propietario || reserva.version !== version) return false;
      tickets.set(key, { ...ticket, obtenidoEn });
      return true;
    }),
    liberar: vi.fn(async (clave: { cuit: string; servicio: string; huellaCertificado: string }, propietario: string) => {
      const key = claveDe(clave);
      if (reservas.get(key)?.propietario === propietario) reservas.delete(key);
    }),
  };
}

function soapTicket(token: string) {
  const inner = `<loginTicketResponse><credentials><token>${token}</token><sign>firma</sign></credentials><header><expirationTime>2026-12-06T02:59:00Z</expirationTime></header></loginTicketResponse>`;
  const escaped = inner.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<soap:Envelope><soap:Body><loginCmsReturn>${escaped}</loginCmsReturn></soap:Body></soap:Envelope>`;
}

describe("persistencia del ticket ARCA", () => {
  it("separa tickets del mismo CUIT cuando cambia el certificado", async () => {
    const persistencia = crearPersistencia();
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(soapTicket("ticket-cert-1"), { status: 200 }))
      .mockResolvedValueOnce(new Response(soapTicket("ticket-cert-2"), { status: 200 }));
    const base = { cuit: "30123456789", clavePrivadaPem: "clave", certificadoPem: "certificado-1" };
    const primero = await obtenerTicketAcceso(base, { ahora, fetcher, persistencia, firmador: () => "cms", idReserva: () => "reserva-1" });
    const segundo = await obtenerTicketAcceso({ ...base, certificadoPem: "certificado-2" }, { ahora, fetcher, persistencia, firmador: () => "cms", idReserva: () => "reserva-2" });
    expect(primero.token).toBe("ticket-cert-1");
    expect(segundo.token).toBe("ticket-cert-2");
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(persistencia.reservar.mock.calls[0]?.[0].huellaCertificado).not.toBe(persistencia.reservar.mock.calls[1]?.[0].huellaCertificado);
  });

  it("coordina dos consumidores concurrentes para realizar una sola solicitud WSAA", async () => {
    const persistencia = crearPersistencia();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(soapTicket("ticket-compartido"), { status: 200 }));
    const credenciales = { cuit: "30123456789", clavePrivadaPem: "clave", certificadoPem: "certificado" };
    const opciones = { ahora, fetcher, persistencia, firmador: () => "cms" };
    const [consumidorUno, consumidorDos] = await Promise.all([
      obtenerTicketAcceso(credenciales, { ...opciones, idReserva: () => "instancia-1", esperar: async () => new Promise((resolve) => setTimeout(resolve, 1)) }),
      obtenerTicketAcceso(credenciales, { ...opciones, idReserva: () => "instancia-2", esperar: async () => new Promise((resolve) => setTimeout(resolve, 1)) }),
    ]);
    expect(consumidorDos).toEqual(consumidorUno);
    expect(fetcher).toHaveBeenCalledOnce();
  });
});
