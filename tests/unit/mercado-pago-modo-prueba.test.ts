import { afterEach, expect, it, vi } from "vitest";
import { crearServicioMercadoPago, mercadoPagoDisponible } from "@/services/mercado-pago";

afterEach(() => vi.unstubAllEnvs());

it.each([
  ["TEST-", undefined, true],
  ["APP_USR-", undefined, false],
  ["APP_USR-", "TRUE", false],
  ["APP_USR-", "true", true],
  ["otro-", "true", false],
])("valida disponibilidad para %s con flag %s", (prefijo, modo, esperado) => {
  vi.stubEnv("MP_TEST_ACCESS_TOKEN", prefijo + "ficticio");
  vi.stubEnv("MP_MODO_PRUEBA", modo);
  vi.stubEnv("MP_WEBHOOK_SECRET", "ficticio");
  vi.stubEnv("MP_WEBHOOK_URL", "https://tienda.example/webhook");
  vi.stubEnv("MP_RETURN_URL_BASE", "https://tienda.example");
  expect(mercadoPagoDisponible()).toBe(esperado);
});

it("registra un pago real aprobado para revisión sin pasar por la confirmación", async () => {
  const pago = {
    id: 123,
    live_mode: true,
    status: "approved",
    external_reference: null,
    transaction_amount: 100,
    currency_id: "ARS",
  };
  const registrarPago = vi.fn();
  const registrarPagoReal = vi.fn();
  const servicio = crearServicioMercadoPago({
    reservar: vi.fn(),
    guardarPreferencia: vi.fn(),
    marcarIncierto: vi.fn(),
    marcarFallido: vi.fn(),
    obtenerEstado: vi.fn(),
    registrarPago,
    registrarPagoReal,
    registrarIncidencia: vi.fn(),
    crearPreferencia: vi.fn(),
    buscarPreferencia: vi.fn(),
    obtenerPago: vi.fn().mockResolvedValue(pago),
    obtenerIncidencia: vi.fn(),
  });

  await servicio.procesarWebhook("payment", "123");
  expect(registrarPagoReal).toHaveBeenCalledWith(pago);
  expect(registrarPago).not.toHaveBeenCalled();
});

it.each([
  [true, "registrarPago"],
  [false, "registrarPagoReal"],
])("con live_mode=true y cuenta vendedora de prueba %s procesa por %s", async (esPrueba, esperado) => {
  const pago = { id: 456, live_mode: true, status: "approved", external_reference: "a", transaction_amount: 100, currency_id: "ARS" };
  const registrarPago = vi.fn();
  const registrarPagoReal = vi.fn();
  const servicio = crearServicioMercadoPago({
    reservar: vi.fn(), guardarPreferencia: vi.fn(), marcarIncierto: vi.fn(), marcarFallido: vi.fn(), obtenerEstado: vi.fn(),
    registrarPago, registrarPagoReal, registrarIncidencia: vi.fn(), crearPreferencia: vi.fn(), buscarPreferencia: vi.fn(),
    obtenerPago: vi.fn().mockResolvedValue(pago), obtenerIncidencia: vi.fn(),
    cuentaVendedoraDePrueba: vi.fn().mockResolvedValue(esPrueba),
  });
  await servicio.procesarWebhook("payment", "456");
  // Con el modelo actual de Mercado Pago, un vendedor test_user informa live_mode=true sin dinero real.
  expect((esperado === "registrarPago" ? registrarPago : registrarPagoReal)).toHaveBeenCalled();
  expect((esperado === "registrarPago" ? registrarPagoReal : registrarPago)).not.toHaveBeenCalled();
});
