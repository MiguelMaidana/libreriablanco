import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { EstadoPagoMercadoPago } from "@/app/(store)/compra-exitosa/EstadoPagoMercadoPago";
import { intentoEfectivoMercadoPago } from "@/services/admin-pedidos-datos";
import type { EstadoPagoPublico } from "@/types/mercado-pago";

const dobles = vi.hoisted(() => ({
  consultar: vi.fn().mockResolvedValue(null),
  vaciar: vi.fn(),
  efectos: [] as Array<() => void>,
  lineas: [{ productoId: "producto", varianteId: null, cantidad: 1, precio: 100 }],
}));

// React no ejecuta efectos al renderizar en Node. Los ejecutamos después de cada render.
vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useEffect: (efecto: () => void) => dobles.efectos.push(efecto),
}));
vi.mock("@/app/(store)/checkout/actions", () => ({
  consultarEstadoPagoAction: dobles.consultar, reintentarPagoMercadoPagoAction: vi.fn(),
}));
vi.mock("@/lib/carrito/useCarrito", () => ({ useCarrito: () => ({ cargado: true }) }));
vi.mock("@/lib/carrito/almacen", () => ({
  almacenCarrito: () => ({ obtenerEstado: () => ({ lineas: dobles.lineas }), vaciar: dobles.vaciar }),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const fallido = { numero: 2, estado: "failed", referencia: null, creadoEn: "" } as const;

it.each(["approved", "refunded", "charged_back"] as const)("admin prioriza %s sobre un intento abierto", (estado) => {
  const cobro = { numero: 1, estado, referencia: "9082", creadoEn: "" };
  expect(intentoEfectivoMercadoPago([cobro, { ...fallido, estado: "creating" }])).toEqual(cobro);
});

it("admin desempata por número y conserva el historial", () => {
  const intentos = [fallido, { ...fallido, numero: 1, estado: "rejected" as const }];
  expect(intentoEfectivoMercadoPago(intentos)).toBe(fallido);
  expect(intentos[0]).toBe(fallido);
});

it("consulta mientras A está pendiente y vacía el carrito coincidente al volver aprobado", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("window", { setInterval, clearInterval });
  const storage = { getItem: vi.fn(() => JSON.stringify(dobles.lineas)), removeItem: vi.fn() };
  vi.stubGlobal("sessionStorage", storage);
  function renderizar(paymentStatus: "pending" | "approved") {
    const activo = { numero: 1, estado: paymentStatus, referencia: "9082", creadoEn: "" };
    expect(intentoEfectivoMercadoPago([activo, fallido])).toEqual(activo);
    const inicial: EstadoPagoPublico = {
      token: "pedido", orderNumber: "LB-99708", total: 100, paymentMethod: "MERCADO_PAGO",
      orderStatus: paymentStatus === "pending" ? "NEW" : "CONFIRMED", paymentStatus, canRetry: false,
    };
    renderToStaticMarkup(createElement(EstadoPagoMercadoPago, { inicial }));
    for (const efecto of dobles.efectos.splice(0)) efecto();
  }
  renderizar("pending");
  await vi.advanceTimersByTimeAsync(8000);
  expect(dobles.consultar).toHaveBeenCalledTimes(2);
  expect(dobles.vaciar).not.toHaveBeenCalled();
  vi.clearAllTimers();
  renderizar("approved");
  expect(dobles.vaciar).toHaveBeenCalledOnce();
  expect(storage.removeItem).toHaveBeenCalledWith("lb-mp-carrito-pedido");
  expect(vi.getTimerCount()).toBe(0);
});
