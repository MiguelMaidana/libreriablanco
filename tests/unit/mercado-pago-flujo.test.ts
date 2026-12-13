import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { crearServicioMercadoPago } from "@/services/mercado-pago";
import type { PreferenciaMercadoPago, ReservaIntentoMercadoPago } from "@/types/mercado-pago";

const TOKEN = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const ID_INTENTO = "11111111-1111-4111-8111-111111111111";
const PREFERENCIA: PreferenciaMercadoPago = {
  id: "pref-1",
  init_point: "https://www.mercadopago.com.ar/checkout",
  sandbox_init_point: "https://sandbox.mercadopago.com.ar/checkout",
};

function crearServicio(cambios: Partial<Parameters<typeof crearServicioMercadoPago>[0]> = {}) {
  const reserva: ReservaIntentoMercadoPago & { sandboxInitPoint: string | null } = {
    attemptId: ID_INTENTO,
    orderNumber: "LB-1001",
    total: 12000,
    status: "creating",
    preferenceId: null,
    sandboxInitPoint: null,
  };
  const deps = {
    reservar: vi.fn(async () => reserva),
    guardarPreferencia: vi.fn(async () => undefined),
    marcarIncierto: vi.fn(async () => undefined),
    marcarFallido: vi.fn(async () => undefined),
    obtenerEstado: vi.fn(async () => null),
    registrarPago: vi.fn(async () => undefined),
    registrarIncidencia: vi.fn(async () => undefined),
    crearPreferencia: vi.fn(async () => PREFERENCIA),
    buscarPreferencia: vi.fn(async () => null),
    obtenerPago: vi.fn(async () => ({
      id: 234,
      status: "approved",
      external_reference: ID_INTENTO,
      transaction_amount: 12000,
      currency_id: "ARS",
      status_detail: "accredited",
    })),
    obtenerIncidencia: vi.fn(async () => ({ id: "inc-2", payment_id: 234, status: "opened" })),
    ...cambios,
  };
  return { servicio: crearServicioMercadoPago(deps), deps, reserva };
}

describe("flujo Mercado Pago con proveedor simulado", () => {
  beforeEach(() => vi.clearAllMocks());

  it("crea la preferencia de prueba y persiste su identificador", async () => {
    const { servicio, deps } = crearServicio();
    await expect(servicio.iniciar(TOKEN)).resolves.toBe(PREFERENCIA.sandbox_init_point);
    expect(deps.crearPreferencia).toHaveBeenCalledWith({
      attemptId: ID_INTENTO,
      orderNumber: "LB-1001",
      total: 12000,
      tokenPedido: TOKEN,
    });
    expect(deps.guardarPreferencia).toHaveBeenCalledWith(ID_INTENTO, PREFERENCIA);
  });

  it("retoma el enlace de la preferencia ya reservada sin pedir otro intento", async () => {
    const { servicio, deps, reserva } = crearServicio();
    reserva.sandboxInitPoint = PREFERENCIA.sandbox_init_point;
    await expect(servicio.iniciar(TOKEN)).resolves.toBe(PREFERENCIA.sandbox_init_point);
    expect(deps.crearPreferencia).not.toHaveBeenCalled();
    expect(deps.reservar).toHaveBeenCalledTimes(1);
  });

  it("recupera la preferencia creada cuando la respuesta anterior quedó incierta", async () => {
    const recuperada = { ...PREFERENCIA, external_reference: ID_INTENTO };
    const { servicio, deps, reserva } = crearServicio({
      buscarPreferencia: vi.fn(async () => recuperada),
    });
    reserva.status = "uncertain";
    await expect(servicio.iniciar(TOKEN)).resolves.toBe(PREFERENCIA.sandbox_init_point);
    expect(deps.buscarPreferencia).toHaveBeenCalledWith(ID_INTENTO);
    expect(deps.guardarPreferencia).toHaveBeenCalledWith(ID_INTENTO, recuperada);
    expect(deps.crearPreferencia).not.toHaveBeenCalled();
  });

  it("mantiene el intento bloqueado si la conciliación no encuentra la preferencia", async () => {
    const { servicio, deps, reserva } = crearServicio();
    reserva.status = "uncertain";
    await expect(servicio.iniciar(TOKEN)).rejects.toThrow("pendiente de conciliación");
    expect(deps.crearPreferencia).not.toHaveBeenCalled();
    expect(deps.marcarIncierto).toHaveBeenCalledWith(ID_INTENTO);
  });

  it("conserva bloqueado un intento cuando la creación queda incierta", async () => {
    const { servicio, deps } = crearServicio({
      crearPreferencia: vi.fn(async () => {
        throw new Error("red");
      }),
    });
    await expect(servicio.iniciar(TOKEN)).rejects.toThrow("red");
    expect(deps.marcarIncierto).toHaveBeenCalledWith(ID_INTENTO);
  });

  it("verifica el recurso consultado y registra las incidencias notificadas", async () => {
    const { servicio, deps } = crearServicio();
    await servicio.procesarWebhook("payment", "234");
    expect(deps.obtenerPago).toHaveBeenCalledWith("234");
    expect(deps.registrarPago).toHaveBeenCalledWith("payment", expect.objectContaining({ status: "approved" }));

    await servicio.procesarWebhook("topic_chargebacks_wh", "inc-2");
    expect(deps.obtenerIncidencia).toHaveBeenCalledWith("chargeback", "inc-2");
    expect(deps.registrarIncidencia).toHaveBeenCalledWith(
      "topic_chargebacks_wh",
      expect.objectContaining({ payment_id: 234 }),
    );
  });

  it.each([
    { status: "approved", status_detail: "accredited" },
    { status: "pending", status_detail: "pending_waiting_payment" },
    { status: "rejected", status_detail: "cc_rejected_other_reason" },
    { status: "refunded", status_detail: "refunded", transaction_amount_refunded: 12000 },
    { status: "charged_back", status_detail: "reimbursed" },
  ])(
    "propaga el pago $status y la evidencia consultada al registro de servicio",
    async ({ status, status_detail, transaction_amount_refunded }) => {
      const pago = {
        id: 234,
        status,
        status_detail,
        external_reference: ID_INTENTO,
        transaction_amount: 12000,
        ...(transaction_amount_refunded === undefined ? {} : { transaction_amount_refunded }),
        currency_id: "ARS",
      };
      const { servicio, deps } = crearServicio({
        obtenerPago: vi.fn(async () => pago),
      });
      await servicio.procesarWebhook("payment", "234");
      expect(deps.registrarPago).toHaveBeenCalledWith("payment", pago);
    },
  );

  it("registra una incidencia de reclamo y una de contracargo con resultados simulados", async () => {
    const recurso = { id: "incident-1", payment_id: 234, status: "opened" };
    const { servicio, deps } = crearServicio({
      obtenerIncidencia: vi.fn(async () => recurso),
    });
    await servicio.procesarWebhook("topic_claims_integration_wh", "incident-1");
    expect(deps.registrarIncidencia).toHaveBeenCalledWith("topic_claims_integration_wh", recurso);
    await servicio.procesarWebhook("topic_chargebacks_wh", "incident-1");
    expect(deps.registrarIncidencia).toHaveBeenCalledWith("topic_chargebacks_wh", recurso);
  });

  it("propaga los fallos del proveedor para que el route handler solicite el reenvío", async () => {
    const { servicio } = crearServicio({
      obtenerPago: vi.fn(async () => {
        throw new Error("Mercado Pago no responde");
      }),
    });
    await expect(servicio.procesarWebhook("payment", "234")).rejects.toThrow("Mercado Pago no responde");
  });
});
