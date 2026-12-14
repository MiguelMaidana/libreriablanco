import { afterEach, expect, it, vi } from "vitest";
import { buscarPagoPendienteMercadoPago, conciliarPedidoParaCancelacion } from "@/services/mercado-pago";

const admin = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ crearClienteAdmin: () => admin }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("un cancelado no oculta otro intento activo del mismo email ni errores de lectura", async () => {
  vi.stubEnv("MP_TEST_ACCESS_TOKEN", undefined);
  const cancelado = { cancelled: true, status: "approved" };
  const activo = { cancelled: false, status: "pending" };
  admin.rpc.mockResolvedValueOnce({ data: [cancelado, activo] })
    .mockResolvedValueOnce({ data: [cancelado] })
    .mockResolvedValueOnce({ error: new Error("lectura") });
  await expect(buscarPagoPendienteMercadoPago("qa@example.com")).resolves.toEqual({ tipo: "pago-pendiente" });
  await expect(buscarPagoPendienteMercadoPago("qa@example.com")).resolves.toBeNull();
  await expect(buscarPagoPendienteMercadoPago("qa@example.com")).rejects.toThrow("lectura");
});

it.each(["reciente", "vence", "error", "conocido", "concurrente"])("conciliación antes de cancelar: %s", async (caso) => {
  const ahora = Date.now();
  vi.spyOn(Date, "now").mockReturnValue(ahora);
  vi.stubEnv("MP_TEST_ACCESS_TOKEN", "TEST-ficticio");
  const intento = {
    id: "intento", status: "pending", payment_id: caso === "conocido" ? "123" : null,
    created_at: new Date(ahora - (caso === "reciente" ? 1799 : 1800) * 1000).toISOString(), updated_at: "version",
  };
  const consulta = {
    select: () => consulta, eq: () => consulta, order: () => consulta, returns: () => consulta,
    maybeSingle: () => ({ data: { payment_method: "MERCADO_PAGO" } }),
    get data() { return [{ ...intento }]; },
  };
  admin.from.mockReturnValue(consulta);
  admin.rpc.mockImplementation(async (nombre: string) => {
    if (nombre === "mp_vencer_intento_sin_pago" && caso !== "concurrente") intento.status = "failed";
    if (nombre === "mp_registrar_pago") intento.status = "approved";
    return { error: null };
  });
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json({ results: [], paging: { total: 0 } }, { status: caso === "error" ? 503 : 200 }))
    .mockResolvedValueOnce(Response.json({ id: 123, status: "approved", live_mode: false })));
  const resultado = conciliarPedidoParaCancelacion("pedido");
  if (caso === "vence" || caso === "conocido") {
    await expect(resultado).resolves.toEqual([{ id: "intento", status: caso === "vence" ? "failed" : "approved", payment_id: intento.payment_id }]);
  } else {
    await expect(resultado).rejects.toThrow(caso === "error" ? /503/ : /mp_conciliacion_pendiente/);
  }
  if (caso === "vence" || caso === "concurrente") {
    expect(admin.rpc).toHaveBeenCalledExactlyOnceWith("mp_vencer_intento_sin_pago", { p_attempt_id: "intento", p_updated_at: "version" });
  } else if (caso === "conocido") {
    expect(admin.rpc).toHaveBeenCalledExactlyOnceWith("mp_registrar_pago", expect.objectContaining({ p_payment_id: "123" }));
  } else expect(admin.rpc).not.toHaveBeenCalled();
});
