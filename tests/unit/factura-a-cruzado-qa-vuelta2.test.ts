import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { cambiarFiscalAction } from "@/app/admin/(panel)/facturas/[pedidoId]/actions";
import { ControlFiscalPedido } from "@/components/admin/ControlFiscalPedido";
import { FacturaPedido } from "@/components/admin/FacturaPedido";
import { detalleFiscal, resumenFiscal } from "@/services/control-fiscal";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), sesion: vi.fn(), permiso: vi.fn(), refrescar: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refrescar }) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.refrescar }));
vi.mock("@/services/arca-facturacion", () => ({}));
vi.mock("@/lib/auth/sesion", () => ({ exigirAdminAccion: mocks.sesion, exigirPermiso: mocks.permiso }));
vi.mock("@/lib/supabase/admin", () => ({ crearClienteAdmin: () => ({ rpc: mocks.rpc }) }));

const pedido = "11111111-1111-4111-8111-111111111111";
const actor = "22222222-2222-4222-8222-222222222222";
const contexto = { perfil: { id: actor }, permisos: new Set(["INVOICES:VIEW", "INVOICES:CREATE"]) };
const resolver = { pedido, destino: "resolve", version: 12, nota: "Verificado con caja" };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.sesion.mockResolvedValue({ tipo: "contexto", contexto });
  mocks.permiso.mockResolvedValue(contexto);
});

it.each(["", " \t ", "nota\ncon salto", "nota\u0000", "x".repeat(251)])(
  "V2: resolver rechaza nota inválida sin ejecutar RPC (%j)", async nota => {
    expect(await cambiarFiscalAction({ ...resolver, nota })).toContain("Revisá los datos");
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.refrescar).not.toHaveBeenCalled();
  },
);

it("V2: la resolución no recibe CAE, tipo ni actor manipulados y refresca ante versión obsoleta", async () => {
  mocks.rpc.mockResolvedValue({ error: { message: "fiscal_conflict" } });
  expect(await cambiarFiscalAction({ ...resolver, cae: null, tipo: "pending", actor: pedido }))
    .toContain("El estado cambió");
  expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("fiscal_change", {
    p_actor: actor, p_order: pedido, p_state: "resolve", p_version: 12, p_note: resolver.nota,
  });
  for (const path of ["/admin/facturas", "/admin/facturas/" + pedido, "/admin/pedidos/" + pedido]) {
    expect(mocks.refrescar).toHaveBeenCalledWith(path);
  }
});

it("V2: detalle resuelto conserva nota, actor, fecha y evento manual original", async () => {
  mocks.rpc.mockResolvedValue({ data: { state: "B", version: 13, editable: false, events: [
    { previous: "review", state: "B", actorId: actor, actor: "Operador", date: "2031-03-01T14:00:00Z", note: resolver.nota },
    { previous: "counter", state: "review", actorId: actor, actor: "Operador", date: "2031-03-01T13:00:00Z", note: null },
    { previous: "pending", state: "counter", actorId: actor, actor: "Operador", date: "2031-03-01T12:00:00Z", note: "CAJA-123" },
  ] } });
  const detalle = await detalleFiscal(pedido);
  expect(detalle).toMatchObject({ estado: "B", editable: false, version: 13, eventos: [
    { anterior: "review", estado: "B", actorId: actor, fecha: "2031-03-01T14:00:00Z", nota: resolver.nota },
    { anterior: "counter", estado: "review" },
    { anterior: "pending", estado: "counter", nota: "CAJA-123" },
  ] });
});

it("V2: la revisión es visible en solo lectura y exige nota al operador", () => {
  const detalle = { estado: "review" as const, version: 12, eventos: [], editable: false };
  const lector = renderToStaticMarkup(createElement(ControlFiscalPedido, { pedido, detalle }));
  expect(lector).toContain('role="alert"');
  expect(lector).toContain("Requiere revisión: doble comprobante");
  expect(lector).not.toContain("<form");
  const operador = renderToStaticMarkup(createElement(ControlFiscalPedido, { pedido, detalle: { ...detalle, editable: true } }));
  expect(operador).toContain("Nota de resolución (obligatoria)");
  expect(operador).toContain('required=""');
  expect(operador).toContain('maxLength="250"');
  expect(operador).toContain("Resolver revisión");
  expect(operador).not.toContain("Deshacer y volver a Pendiente");
  expect(operador).not.toContain("Registrar estado fiscal");
});

it("V2: revisión mantiene CAE e imprimible sin controles de nueva emisión", () => {
  const html = renderToStaticMarkup(createElement(FacturaPedido, {
    pedidoId: pedido, pedidoNumero: "LB-1234", total: 100, estadoPedido: "CONFIRMED",
    pagoConfirmado: true, items: [], puedeEmitir: false, qrDisponible: true,
    facturaActual: { tipo: "B", puntoVenta: 1, numero: 42, cae: "12345678901234", caeVencimiento: "2031-03-10",
      estado: "autorizado", totalCentavos: 10000, detalles: [] },
  }));
  expect(html).toContain("12345678901234");
  expect(html).toContain("2031-03-10");
  expect(html).toContain(`/admin/facturas/${pedido}/imprimir`);
  expect(html).not.toContain("Previsualizar factura");
  expect(html).not.toContain("Confirmar y emitir");
  expect(html).not.toContain("Conciliar con ARCA");
});

it("V2: el resumen presenta revisión como grupo propio, sin duplicarla en A/B", async () => {
  const totals = Object.fromEntries(["pending", "A", "B", "counter", "unbilled"].map(state => [state, { quantity: 0, amount: 0 }]));
  mocks.rpc.mockResolvedValue({ data: { total: 1, page: 1, totals: { ...totals, review: { quantity: 1, amount: 100 } }, items: [
    { id: pedido, order_number: "LB-1234", payment_confirmed_at: "2031-03-01T12:00:00Z", state: "review", total: 100 },
  ] } });
  const resumen = await resumenFiscal({ desde: "2031-03-01", hasta: "2031-03-31", estadoFiscal: "review", paginaFiscal: 1 });
  if (!resumen || typeof resumen === "string") throw new Error("Falta resumen");
  expect(resumen.grupos.filter(g => g.cantidad > 0)).toEqual([{ estado: "review", cantidad: 1, importe: 100 }]);
  expect(resumen.filas).toMatchObject([{ id: pedido, estado: "review", total: 100 }]);
});
