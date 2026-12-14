import { expect, test, type Page } from "@playwright/test";
import { PRODUCTOS } from "./datos-ejemplo";
import { crearAdminConPermisosE2e, limpiarAdminsE2e, loginAdminE2e } from "./helpers/admin";
import { compradorPrueba, completarDatos, limpiarDatosDePrueba, lineaDe, pedidoPorToken, sembrarCarrito, tokenDeUrl } from "./helpers/pedidos";
import { exigirSupabaseLocal, rest } from "./helpers/supabase-local";

test.setTimeout(120_000);

test.beforeEach(() => {
  exigirSupabaseLocal();
});

test.afterEach(async () => {
  try {
    await limpiarDatosDePrueba();
  } finally {
    await limpiarAdminsE2e();
  }
});

async function comprar(page: Page, etiqueta: string) {
  const comprador = compradorPrueba(etiqueta);
  const producto = await lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Rayado" });
  await sembrarCarrito(page, [producto]);
  await page.goto("/checkout");
  await completarDatos(page, comprador);
  await page.getByRole("button", { name: "Confirmar pedido" }).click();
  await page.waitForURL(/\/compra-exitosa\?token=/);
  const pedido = await pedidoPorToken(tokenDeUrl(page.url()));
  if (!pedido) throw new Error("El checkout no dejó un pedido de prueba.");
  return pedido;
}

async function avanzarPedido(page: Page, accion: string, estado: string) {
  await page.getByRole("button", { name: accion }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText(estado, { exact: true })).toBeVisible();
}

test("QA-AP-01: comprar, confirmar y finalizar no genera factura aunque el operador pueda emitir", async ({ page }) => {
  const pedido = await comprar(page, "qa-factura-opcional");
  const comprobarSinFactura = async () => {
    const respuesta = await rest("servicio", "GET", `arca_invoices?select=id&order_id=eq.${pedido.id}`);
    expect(respuesta.status).toBe(200);
    expect(respuesta.json).toEqual([]);
  };
  await comprobarSinFactura();
  const operador = await crearAdminConPermisosE2e("qa-factura-opcional", [
    { module: "ORDERS", action: "VIEW" }, { module: "ORDERS", action: "EDIT" },
    { module: "INVOICES", action: "VIEW" }, { module: "INVOICES", action: "CREATE" },
  ]);
  await loginAdminE2e(page, operador);
  await page.goto(`/admin/pedidos/${pedido.id}`);
  await avanzarPedido(page, "Confirmar pago", "Confirmado");
  await comprobarSinFactura();
  await avanzarPedido(page, "Marcar como finalizado", "Finalizado");
  await comprobarSinFactura();
});

test("QA-AP-02: Clientes Ver permite ver resumen e historial sin abrir el detalle del pedido", async ({ page }) => {
  const pedido = await comprar(page, "qa-cliente-solo-ver");
  const lector = await crearAdminConPermisosE2e("qa-cliente-solo-ver", [
    { module: "CUSTOMERS", action: "VIEW" },
  ]);
  await loginAdminE2e(page, lector);
  await page.goto(`/admin/clientes/${pedido.customer_id}`);
  await expect.soft(page.getByRole("heading", { name: "Resumen de compras" })).toBeVisible();
  await expect.soft(page.getByText(/^Compras confirmadas: 0 · total:/)).toBeVisible();
  await expect.soft(page.getByText("Los pedidos nuevos o cancelados no suman al resumen.")).toBeVisible();
  await expect.soft(page.getByRole("list", { name: "Pedidos del cliente" })).toContainText(String(pedido.order_number));
  await expect(page.locator(`a[href="/admin/pedidos/${pedido.id}"]`)).toHaveCount(0);
  await page.goto(`/admin/pedidos/${pedido.id}`);
  await expect(page.getByRole("heading", { name: "No tenés permiso para ver esta sección" })).toBeVisible();
});

test("QA-AP-03: Pedidos busca por teléfono histórico aunque se omitan los separadores", async ({ page }) => {
  const pedido = await comprar(page, "qa-telefono-snapshot");
  const cambio = await rest("servicio", "PATCH", `orders?id=eq.${pedido.id}`, { contact_phone: "11 8765-4321" });
  expect(cambio.status).toBe(200);
  const lector = await crearAdminConPermisosE2e("qa-telefono-snapshot", [
    { module: "ORDERS", action: "VIEW" },
  ]);
  await loginAdminE2e(page, lector);
  await page.goto("/admin/pedidos?consulta=qa-telefono-snapshot&estado=NEW");
  const enlace = page.getByRole("link", { name: String(pedido.order_number), exact: true });
  await expect(enlace).toBeVisible();
  await page.goto("/admin/pedidos?consulta=1187654321&estado=NEW");
  await expect(enlace).toBeVisible();
});

test("QA-AP-04: confirmar y cancelar simultáneamente desde la misma versión deja una sola transición", async ({ page, context }) => {
  const pedido = await comprar(page, "qa-version-simultanea");
  const operador = await crearAdminConPermisosE2e("qa-version-simultanea", [
    { module: "ORDERS", action: "VIEW" }, { module: "ORDERS", action: "EDIT" },
    { module: "ORDERS", action: "DELETE" },
  ]);
  await loginAdminE2e(page, operador);
  const otraPestana = await context.newPage();
  const ruta = `/admin/pedidos/${pedido.id}`;
  await Promise.all([page.goto(ruta), otraPestana.goto(ruta)]);
  const confirmar = page.getByRole("button", { name: "Confirmar pago" });
  const cancelar = otraPestana.getByRole("button", { name: "Cancelar pedido" });
  await expect(confirmar).toBeEnabled();
  await otraPestana.getByLabel("Motivo de cancelación").selectOption("ORDER_ERROR");
  await expect(cancelar).toBeEnabled();
  await Promise.all([confirmar.click(), cancelar.click()]);
  await Promise.all([page, otraPestana].map(pestana => pestana.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click()));

  const mensaje = "La información cambió mientras la editabas. Actualizá la página e intentá nuevamente.";
  await expect.poll(async () => (
    (await page.getByText(mensaje).count()) + (await otraPestana.getByText(mensaje).count())
  ), { timeout: 15_000 }).toBe(1);
  const persistido = await rest("servicio", "GET", `orders?select=status,version,payment_confirmed_at&id=eq.${pedido.id}`);
  expect(persistido.status).toBe(200);
  expect(persistido.json).toMatchObject([{ status: expect.stringMatching(/^(CONFIRMED|CANCELLED)$/), version: 2 }]);
  const [actual] = persistido.json as { status: "CONFIRMED" | "CANCELLED"; payment_confirmed_at: string | null }[];
  expect(actual.payment_confirmed_at !== null).toBe(actual.status === "CONFIRMED");
  const historial = await rest("servicio", "GET", `order_status_history?select=from_status,to_status,actor_id&order_id=eq.${pedido.id}`);
  expect(historial.status).toBe(200);
  expect(historial.json).toEqual([{ from_status: "NEW", to_status: actual.status, actor_id: operador.id }]);
});
