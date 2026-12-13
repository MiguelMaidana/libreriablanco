import { expect, it, vi } from "vitest";
import { conciliarIntentoMercadoPago, crearServicioMercadoPago } from "@/services/mercado-pago";
import { crearClienteMercadoPago } from "@/lib/mercado-pago/cliente";

const intento = {
  id: "intento",
  status: "pending",
  created_at: new Date(Date.now() - 31 * 60_000).toISOString(),
  updated_at: new Date().toISOString(),
  payment_id: null,
} as const;

it("vence un intento abandonado solo después de comprobar que no tiene pagos", async () => {
  const deps = { buscarPagos: vi.fn().mockResolvedValue([]), procesarPago: vi.fn(), vencer: vi.fn() };
  await conciliarIntentoMercadoPago(intento, deps);
  expect(deps.buscarPagos).toHaveBeenCalledWith(intento.id);
  expect(deps.vencer).toHaveBeenCalledWith(intento.id, intento.updated_at);
  expect(deps.buscarPagos.mock.invocationCallOrder[0]).toBeLessThan(deps.vencer.mock.invocationCallOrder[0]);
});

it("reconcilia todos los pagos encontrados y conserva el intento si la búsqueda falla", async () => {
  const deps = { buscarPagos: vi.fn().mockResolvedValue(["123", "456"]), procesarPago: vi.fn(), vencer: vi.fn() };
  await conciliarIntentoMercadoPago(intento, deps);
  expect(deps.procesarPago.mock.calls).toEqual([["123"], ["456"]]);
  deps.buscarPagos.mockRejectedValueOnce(new Error("Proveedor indisponible"));
  await expect(conciliarIntentoMercadoPago(intento, deps)).rejects.toThrow("Proveedor indisponible");
  expect(deps.vencer).not.toHaveBeenCalled();
});

it.each([
  { ...intento, status: "uncertain" as const, created_at: new Date().toISOString() },
  { ...intento, payment_id: "123" },
  { ...intento, created_at: new Date().toISOString() },
])("mantiene los intentos que no cumplen las reglas de vencimiento", async (candidato) => {
  const deps = { buscarPagos: vi.fn().mockResolvedValue([]), procesarPago: vi.fn(), vencer: vi.fn() };
  await conciliarIntentoMercadoPago(candidato, deps);
  expect(deps.vencer).not.toHaveBeenCalled();
});

it.each([
  { cancelled: true, pago: null, falla: false },
  { cancelled: true, pago: "approved", falla: false },
  { cancelled: true, pago: "in_process", falla: false },
  { cancelled: false, pago: null, falla: false },
  { cancelled: false, pago: null, falla: true },
])("concilia un intento incierto %o", async ({ cancelled, pago, falla }) => {
  const results = pago ? [{ id: 123, external_reference: intento.id, status: pago }] : [];
  const fetcher = vi.fn().mockResolvedValue(Response.json(
    { results, paging: { total: results.length, offset: 0, limit: 50 } },
    { status: falla ? 503 : 200 },
  ));
  const cliente = crearClienteMercadoPago({ accessToken: "TEST-ficticio", fetcher });
  const deps = { buscarPagos: cliente.buscarPagosPorReferencia, procesarPago: vi.fn(), vencer: vi.fn() };
  const operacion = conciliarIntentoMercadoPago({
    ...intento, cancelled, status: "uncertain", created_at: cancelled ? new Date().toISOString() : intento.created_at,
  }, deps);
  if (falla) await expect(operacion).rejects.toThrow();
  else await operacion;
  if (pago) expect(deps.procesarPago).toHaveBeenCalledWith("123");
  expect(deps.vencer).toHaveBeenCalledTimes(pago || falla ? 0 : 1);
});

it("una respuesta incompleta del proveedor no equivale a una búsqueda sin pagos", async () => {
  const cliente = crearClienteMercadoPago({
    accessToken: "TEST-ficticio",
    fetcher: vi.fn().mockResolvedValue(Response.json({ results: [], paging: { total: 1, offset: 0 } })),
  });
  await expect(cliente.buscarPagosPorReferencia(intento.id)).rejects.toThrow("quedó incompleta");
});

it("reintenta con el init_point actualizado de la preferencia existente", async () => {
  vi.stubEnv("MP_MODO_PRUEBA", "true");
  try {
    const sandbox = "https://sandbox.mercadopago.com.ar/checkout";
    const enlace = "https://www.mercadopago.com.ar/checkout";
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({
        id: "pref-1", external_reference: intento.id, init_point: enlace, sandbox_init_point: sandbox,
      }))
      .mockResolvedValueOnce(Response.json({ tags: ["test_user"] }));
    const cliente = crearClienteMercadoPago({ accessToken: "APP_USR-ficticio", fetcher });
    const guardarPreferencia = vi.fn();
    const crearPreferencia = vi.fn();
    const servicio = crearServicioMercadoPago({
      reservar: vi.fn().mockResolvedValue({
        attemptId: intento.id, preferenceId: "pref-1", sandboxInitPoint: sandbox, status: "pending",
      }),
      actualizarEnlace: cliente.obtenerPreferencia,
      guardarPreferencia,
      marcarFallido: vi.fn(),
      marcarIncierto: vi.fn(),
      obtenerEstado: vi.fn(),
      registrarPago: vi.fn(),
      registrarIncidencia: vi.fn(),
      buscarPreferencia: vi.fn(),
      crearPreferencia,
      obtenerPago: vi.fn(),
      obtenerIncidencia: vi.fn(),
    });
    await expect(servicio.iniciar("pedido")).resolves.toBe(enlace);
    expect(guardarPreferencia).toHaveBeenCalledWith(intento.id, expect.objectContaining({ sandbox_init_point: enlace }));
    expect(crearPreferencia).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
  }
});
