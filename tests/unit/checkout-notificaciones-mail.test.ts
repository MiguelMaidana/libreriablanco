import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ after: vi.fn(), crearPedido: vi.fn(), confirmar: vi.fn(), notify: vi.fn() }));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("@/services/compra-datos", () => ({ depsReales: { crearPedido: mocks.crearPedido } }));
vi.mock("@/services/pedidos", () => ({ confirmarPedido: mocks.confirmar }));
vi.mock("@/services/notificaciones-mail", () => ({ notificarPedidoNuevo: mocks.notify }));
import { confirmarPedidoAction } from "@/app/(store)/checkout/actions";
import { registrarError } from "@/utils/errores";

vi.mock("@/utils/errores", () => ({ registrarError: vi.fn() }));

describe("adaptador de checkout para notificaciones", () => {
  beforeEach(() => {
    vi.mocked(registrarError).mockClear();
    mocks.after.mockReset().mockImplementation((_callback: () => void | Promise<void>) => undefined);
    mocks.crearPedido.mockReset().mockResolvedValue({ token: "token-nuevo", yaExistia: false });
    mocks.confirmar.mockReset().mockImplementation(async (
      _entrada: unknown,
      deps: { crearPedido: (pedido: unknown) => Promise<{ token: string }> },
    ) => {
      const creado = await deps.crearPedido({});
      return { tipo: "ok", token: creado.token };
    });
    mocks.notify.mockReset().mockResolvedValue(undefined);
  });

  it("programa after solo para un pedido nuevo sin cambiar la respuesta", async () => {
    const resultado = await confirmarPedidoAction({});
    expect(resultado).toEqual({ tipo: "ok", token: "token-nuevo" });
    expect(mocks.after).toHaveBeenCalledTimes(1);
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("no programa correo para un pedido ya existente", async () => {
    mocks.crearPedido.mockResolvedValueOnce({ token: "token-existente", yaExistia: true });
    const resultado = await confirmarPedidoAction({});
    expect(resultado).toEqual({ tipo: "ok", token: "token-existente" });
    expect(mocks.after).not.toHaveBeenCalled();
  });

  it("conserva el pedido y el contrato público si falla el registro de after", async () => {
    mocks.after.mockImplementationOnce(() => { throw new Error("detalle privado"); });
    await expect(confirmarPedidoAction({})).resolves.toEqual({ tipo: "ok", token: "token-nuevo" });
    expect(mocks.crearPedido).toHaveBeenCalledTimes(1);
    expect(mocks.notify).not.toHaveBeenCalled();
    expect(vi.mocked(registrarError).mock.calls).toEqual([
      ["notificaciones-mail", "mail_after_no_programado"],
    ]);
  });

  it("programa una tarea por creación nueva y usa exclusivamente el token persistido", async () => {
    mocks.crearPedido
      .mockResolvedValueOnce({ token: "token-uno", yaExistia: false })
      .mockResolvedValueOnce({ token: "token-uno", yaExistia: true })
      .mockResolvedValueOnce({ token: "token-dos", yaExistia: false });
    const resultados = await Promise.all([
      confirmarPedidoAction({ token: "token-enviado" }),
      confirmarPedidoAction({ token: "token-enviado" }),
      confirmarPedidoAction({}),
    ]);
    expect(resultados.map((resultado) => resultado.tipo)).toEqual(["ok", "ok", "ok"]);
    expect(mocks.after).toHaveBeenCalledTimes(2);
    expect(mocks.notify).not.toHaveBeenCalled();
    await Promise.all(mocks.after.mock.calls.map(([callback]) => callback()));
    expect(mocks.notify.mock.calls).toEqual([["token-uno"], ["token-dos"]]);
  });
});
