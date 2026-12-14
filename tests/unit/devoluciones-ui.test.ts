import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { DialogoConfirmacion } from "@/components/admin/DialogoConfirmacion";
import { BotonCierre, ListaDevoluciones } from "@/components/admin/ListaDevoluciones";
import type { DevolucionListaAdmin } from "@/types/admin-pedidos";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/admin/(panel)/devoluciones/actions", () => ({ marcarDevolucionHechaAction: vi.fn() }));

const item: DevolucionListaAdmin = {
  id: "r1", pedidoId: "p1", numero: "LB-1020", cliente: "Cliente de prueba",
  importe: 1500, medioPago: "BANK_TRANSFER", creadaEn: "2026-12-10T15:00:00Z",
  completadaEn: null, completadaPor: null, origen: null, referencia: null,
};

it("el diálogo vincula título y explicación y ofrece cancelar primero", () => {
  const html = renderToStaticMarkup(createElement(DialogoConfirmacion, {
    titulo: "¿Cancelar pedido?", descripcion: "Se registrará una devolución pendiente.",
    onCancelar: vi.fn(), onConfirmar: vi.fn(), destructiva: true,
  }));
  const titulo = html.match(/aria-labelledby="([^"]+)"/)?.[1];
  const detalle = html.match(/aria-describedby="([^"]+)"/)?.[1];
  expect(html).toContain('<h2 id="' + titulo + '"');
  expect(html).toContain('<p id="' + detalle + '"');
  expect(html).toContain("¿Cancelar pedido?");
  expect(html).toContain("Se registrará una devolución pendiente.");
  expect(html).toMatch(/>Cancelar<.*>Sí, continuar</);
});

it.each([
  ["", false, true], ["   ", false, true], ["OP-1", true, true], ["OP-1", false, false],
] as const)("referencia %s y envío %s", (referencia, pendiente, deshabilitado) => {
  const html = renderToStaticMarkup(createElement(BotonCierre, { pendiente, referencia }));
  expect(html.includes('disabled=""')).toBe(deshabilitado);
});

const props = { pagina: 1, totalPaginas: 2, total: 21, puedeGestionar: true };
it("explica el requisito y reserva el formulario para quienes pueden cerrar", () => {
  const lista = { ...props, items: [item], estado: "PENDING" as const };
  const html = renderToStaticMarkup(createElement(ListaDevoluciones, lista));
  expect(html).toContain("Referencia de devolución (obligatoria)");
  expect(html).toContain("para habilitar el botón");
  expect(renderToStaticMarkup(createElement(ListaDevoluciones, { ...lista, puedeGestionar: false }))).not.toContain("<form");
});

it("muestra cierres manuales y automáticos y pagina sin perder Hechas", () => {
  const cierre = { ...item, completadaEn: "2026-12-12T16:00:00Z", referencia: "OP-123" };
  const html = renderToStaticMarkup(createElement(ListaDevoluciones, {
    ...props, estado: "DONE", items: [
      { ...cierre, origen: "ADMIN", completadaPor: "Operador de prueba" },
      { ...cierre, id: "r2", origen: "MERCADO_PAGO", medioPago: "MERCADO_PAGO" },
    ],
  }));
  const fechaCierre = new Intl.DateTimeFormat("es-AR", {
    dateStyle: "medium", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires",
  }).format(new Date(cierre.completadaEn));
  for (const texto of ["LB-1020", "/admin/pedidos/p1", "Cliente de prueba", "Transferencia",
    "· Operador de prueba", "· Mercado Pago", "OP-123", "estado=hechas&amp;pagina=2", fechaCierre]) {
    expect(html).toContain(texto);
  }
  expect(html).not.toContain("Marcar como hecha");
});
