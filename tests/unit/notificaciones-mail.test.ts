import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ send: vi.fn(), readSettings: vi.fn(), readOrder: vi.fn() }));
vi.mock("resend", () => ({ Resend: class { emails = { send: mocks.send }; } }));
vi.mock("@/services/notificaciones-mail-datos", () => ({
  leerConfiguracionNotificacionesMail: mocks.readSettings,
  leerPedidoMail: mocks.readOrder,
}));
import { notificarPedidoNuevo } from "@/services/notificaciones-mail";

const configPedido = {
  pedido: { id: "id-1", numero: "LB-101", token: "token", total: 200, medioPago: "BANK_TRANSFER", nombre: "Ana", apellido: "Pérez", email: "ana@example.com", telefono: "1122",
    factura: { tipoDocumento: null, numeroDocumento: null, condicionFiscal: null, razonSocial: null }, items: [{ nombre: "Cuaderno", variante: null, cantidad: 2, precioUnitario: 100, subtotal: 200 }] },
  config: { storeName: "Librería", branchName: null, address: null, openingHours: null, phone: null, whatsappNumber: null, pickupText: null,
    proofTemplate: null, shippingTemplate: null, transferAlias: null, transferCbu: null, transferHolder: null, transferBank: null,
    transferInstructions: null, publicEmail: "contacto@example.com" },
};

describe("notificarPedidoNuevo", () => {
  beforeEach(() => {
    vi.useRealTimers(); vi.restoreAllMocks();
    mocks.send.mockReset().mockResolvedValue({ data: { id: "email-id" }, error: null });
    mocks.readSettings.mockReset().mockResolvedValue({ notificationEmail: "privado@example.com", customerEmailEnabled: false, senderEmail: "onboarding@resend.dev", version: 1 });
    mocks.readOrder.mockReset().mockResolvedValue(configPedido);
    process.env.RESEND_API_KEY = "test-secret";
    process.env.SITE_URL = "https://libreria.example";
  });

  it("no crea el cliente ni intenta envío sin clave", async () => {
    delete process.env.RESEND_API_KEY;
    await notificarPedidoNuevo("token");
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("prefiere el destino privado y no incluye datos de transferencia en mail interno", async () => {
    await notificarPedidoNuevo("token");
    expect(mocks.send).toHaveBeenCalledTimes(1);
    expect(mocks.send.mock.calls[0]![0]).toMatchObject({ to: "privado@example.com", text: expect.stringContaining("ana@example.com") });
  });

  it("usa fallback público solo si la privada está vacía y omite fallback inválido", async () => {
    mocks.readSettings.mockResolvedValue({ notificationEmail: null, customerEmailEnabled: false, senderEmail: "onboarding@resend.dev", version: 1 });
    await notificarPedidoNuevo("token");
    expect(mocks.send.mock.calls[0]![0].to).toBe("contacto@example.com");
    mocks.send.mockClear();
    mocks.readOrder.mockResolvedValueOnce({ ...configPedido, config: { ...configPedido.config, publicEmail: "rota" } });
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await notificarPedidoNuevo("token");
    expect(mocks.send).not.toHaveBeenCalled();
    expect(error.mock.calls.flat().join(" ")).not.toContain("rota");
  });

  it("omite cliente apagado y envía ambas audiencias independientemente cuando está activo", async () => {
    await notificarPedidoNuevo("token");
    expect(mocks.send).toHaveBeenCalledTimes(1);
    mocks.send.mockClear();
    mocks.readSettings.mockResolvedValueOnce({ notificationEmail: "privado@example.com", customerEmailEnabled: true, senderEmail: "tienda@example.com", version: 1 });
    await notificarPedidoNuevo("token");
    expect(mocks.send).toHaveBeenCalledTimes(2);
  });

  it("registra errores de proveedor sin su mensaje, dirección o clave", async () => {
    mocks.send.mockRejectedValueOnce({ message: "private@example.com secret-body" });
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await notificarPedidoNuevo("token");
    const log = error.mock.calls.flat().join(" ");
    expect(log).toContain("mail_excepcion_interno");
    expect(log).not.toContain("private@example.com");
    expect(log).not.toContain("secret-body");
    expect(log).not.toContain("test-secret");
  });

  it("acota un envío lento a cinco segundos y no reintenta", async () => {
    vi.useFakeTimers();
    mocks.readSettings.mockResolvedValueOnce({ notificationEmail: "privado@example.com", customerEmailEnabled: true, senderEmail: "onboarding@resend.dev", version: 1 });
    let resolverEnviosIniciados!: () => void;
    const enviosIniciados = new Promise<void>((resolve) => { resolverEnviosIniciados = resolve; });
    mocks.send.mockResolvedValueOnce({ data: { id: "interno" }, error: null }).mockImplementationOnce(() => {
      resolverEnviosIniciados();
      return new Promise(() => undefined);
    });
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const pendiente = notificarPedidoNuevo("token");
    await enviosIniciados;
    expect(mocks.send).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(5_000);
    await pendiente;
    expect(error.mock.calls.flat().join(" ")).toContain("mail_timeout_cliente");
    expect(mocks.send).toHaveBeenCalledTimes(2);
  });

  it("no usa el fallback tras un rechazo de Resend y conserva el envío al cliente", async () => {
    mocks.readSettings.mockResolvedValueOnce({ notificationEmail: "privado@example.com", customerEmailEnabled: true, senderEmail: "tienda@example.com", version: 1 });
    mocks.send.mockResolvedValueOnce({ data: null, error: { message: "clave de prueba rechazada" } });
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await notificarPedidoNuevo("token");
    expect(mocks.send.mock.calls.map(([envio]) => envio.to)).toEqual(["privado@example.com", "ana@example.com"]);
    expect(log.mock.calls.flat().join(" ")).toContain("mail_fallo_interno");
    expect(log.mock.calls.flat().join(" ")).not.toContain("clave de prueba rechazada");
  });

  it("omite un destino privado con delimitadores inválidos sin recurrir al fallback", async () => {
    mocks.readSettings.mockResolvedValueOnce({ notificationEmail: "avisos<@example.test", customerEmailEnabled: false, senderEmail: "tienda@example.com", version: 1 });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await notificarPedidoNuevo("token");
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("registra la ausencia de SITE_URL sin impedir el aviso interno", async () => {
    vi.stubEnv("SITE_URL", undefined);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      await notificarPedidoNuevo("token");
      expect(mocks.send).toHaveBeenCalledTimes(1);
      expect(mocks.send.mock.calls[0]![0].html).not.toContain("Ir al pedido");
      expect(log).toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
