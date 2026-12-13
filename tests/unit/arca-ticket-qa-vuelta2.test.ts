import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { obtenerTicketAcceso } from "@/lib/arca/wsaa";
import type { ReservaTicketArca, TicketGuardadoArca } from "@/services/arca-ticket-datos";

const datos = vi.hoisted(() => ({
  leerTicketArca: vi.fn(), reservarTicketArca: vi.fn(),
  guardarTicketArca: vi.fn(), liberarReservaTicketArca: vi.fn(),
}));
vi.mock("@/services/arca-ticket-datos", () => datos);

// Solo datos ficticios y funciones simuladas; sin red ni configuración de ambiente.
const ahora = Date.parse("2026-12-12T12:00:00Z");
const credenciales = { cuit: "30123456789", certificadoPem: "pem-ficticio-invalido", clavePrivadaPem: "clave-ficticia" };
const vencido: TicketGuardadoArca = { token: "token-anterior", sign: "firma-anterior", venceEn: ahora - 1, obtenidoEn: ahora - 3_600_000 };
const nuevo = { token: "token-renovado", sign: "firma-renovada", venceEn: ahora + 3_600_000 };

beforeEach(() => { vi.clearAllMocks(); vi.useFakeTimers(); vi.setSystemTime(ahora); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("QA vuelta 2: certificado y renovación concurrente", () => {
  it("rechaza un PEM inválido en el camino productivo antes de consultar la base", async () => {
    await expect(obtenerTicketAcceso(credenciales)).rejects.toThrow("arca_certificado_invalido");
    expect(datos.leerTicketArca).not.toHaveBeenCalled();
    expect(datos.reservarTicketArca).not.toHaveBeenCalled();
  });

  it("inyectar solo fetcher no habilita permitirPemOpaco", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(obtenerTicketAcceso(credenciales, { fetcher })).rejects.toThrow("arca_certificado_invalido");
    expect(fetcher).not.toHaveBeenCalled();
    expect(datos.leerTicketArca).not.toHaveBeenCalled();
  });

  it.each(["reserva", "relectura"] as const)("espera al renovador aunque encuentre el ticket viejo vencido en %s", async (ubicacion) => {
    let fila: TicketGuardadoArca = vencido;
    const reserva: ReservaTicketArca = {
      ...(ubicacion === "reserva" ? vencido : { token: null, sign: null, venceEn: null, obtenidoEn: null }),
      propietario: "otra-instancia", version: 2, reservaHasta: ahora + 30_000,
    };
    const persistencia = {
      leer: vi.fn(async () => fila),
      reservar: vi.fn(async () => reserva),
      guardar: vi.fn(async () => true), liberar: vi.fn(async () => undefined),
    };
    const esperar = vi.fn(async (ms: number) => {
      vi.setSystemTime(Date.now() + ms);
      fila = { ...nuevo, obtenidoEn: Date.now() };
    });
    const fetcher = vi.fn<typeof fetch>();
    await expect(obtenerTicketAcceso(credenciales, {
      persistencia, esperar, fetcher, firmador: () => "cms-ficticio", idReserva: () => "consumidor-qa",
    })).resolves.toEqual(nuevo);
    expect(esperar).toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
    expect(persistencia.liberar).not.toHaveBeenCalled();
  });
});
