import { expect, test, type Browser } from "@playwright/test";
import { crearAdminConPermisosE2e, limpiarAdminsE2e, loginAdminE2e, type AdminE2e } from "./helpers/admin";
import { compradorPrueba, completarDatos, limpiarDatosDePrueba, lineaDe, pedidoPorToken, sembrarCarrito, tokenDeUrl, type LineaSembrada } from "./helpers/pedidos";
import { exigirSupabaseLocal, rest } from "./helpers/supabase-local";
import { PRODUCTOS } from "./datos-ejemplo";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

type Fila = Record<string, unknown>;
type PedidoPrueba = { id: string; numero: string };
let admin: AdminE2e;

async function crearPedido(browser: Browser): Promise<PedidoPrueba> {
  const lineas: LineaSembrada[] = [await lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Rayado" })];
  const comprador = compradorPrueba("permiso-devolucion");
  const contexto = await browser.newContext({ baseURL: test.info().project.use.baseURL as string });
  const page = await contexto.newPage();
  try {
    await sembrarCarrito(page, lineas);
    await page.goto("/checkout");
    await completarDatos(page, comprador);
    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await page.waitForURL(/\/compra-exitosa\?token=/);
    const pedido = await pedidoPorToken(tokenDeUrl(page.url())) as Fila | undefined;
    expect(pedido?.id).toBeTruthy();
    return { id: String(pedido!.id), numero: String(pedido!.order_number) };
  } finally { await contexto.close(); }
}

test.beforeAll(async () => {
  exigirSupabaseLocal();
  await limpiarDatosDePrueba();
  await limpiarAdminsE2e();
  admin = await crearAdminConPermisosE2e("cancelar-sin-refund", [
    { module: "ORDERS", action: "VIEW" },
    { module: "ORDERS", action: "EDIT" },
    { module: "ORDERS", action: "DELETE" },
  ]);
});

test.afterAll(async () => {
  await limpiarDatosDePrueba();
  await limpiarAdminsE2e();
});

test("un rol con DELETE, sin REFUND, no puede cancelar un pedido pagado", async ({ browser, page }) => {
  const pedido = await crearPedido(browser);
  await loginAdminE2e(page, admin);
  await page.goto(`/admin/pedidos/${pedido.id}`);
  await expect(page.getByRole("heading", { name: `Pedido ${pedido.numero}` })).toBeVisible();
  await page.getByRole("button", { name: "Confirmar pago" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("Confirmado", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancelar pedido" })).toHaveCount(0);
  const respuesta = await rest("servicio", "GET", `orders?select=status,payment_confirmed_at&id=eq.${pedido.id}`);
  expect(respuesta.status).toBe(200);
  expect((respuesta.json as Fila[])[0]).toMatchObject({ status: "CONFIRMED" });
  const devoluciones = await rest("servicio", "GET", `order_refunds?select=id&order_id=eq.${pedido.id}`);
  expect(devoluciones.status).toBe(200);
  expect(devoluciones.json).toEqual([]);
});

test("cancelar un pedido pagado, cerrar la devolución y consultar el historial", async ({ browser, page }) => {
  const responsable = await crearAdminConPermisosE2e("cierre-devolucion", [
    { module: "ORDERS", action: "VIEW" },
    { module: "ORDERS", action: "EDIT" },
    { module: "ORDERS", action: "DELETE" },
    { module: "ORDERS", action: "REFUND" },
  ]);
  const pedido = await crearPedido(browser);
  await loginAdminE2e(page, responsable);
  await page.goto("/admin/pedidos/" + pedido.id);
  const dialogo = page.getByRole("dialog");
  const aceptar = dialogo.getByRole("button", { name: "Sí, continuar" });
  await page.getByRole("button", { name: "Confirmar pago" }).click();
  await aceptar.click();
  await expect(page.getByText("Confirmado", { exact: true })).toBeVisible();
  await page.getByLabel("Motivo de cancelación").selectOption("CUSTOMER_WITHDRAWAL");
  const cancelar = page.getByRole("button", { name: "Cancelar pedido" });
  await cancelar.click();
  await expect(dialogo).toContainText("Se registrará una devolución pendiente");
  await expect(dialogo).toContainText("Transferencia");
  await expect(dialogo.getByRole("button", { name: "Cancelar" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(aceptar).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialogo.getByRole("button", { name: "Cancelar" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(cancelar).toBeFocused();
  await cancelar.click();
  await aceptar.click();
  const detalle = page.getByRole("region", { name: "Devolución", exact: true });
  await expect(detalle).toContainText("Pendiente");
  await page.goto("/admin/devoluciones");
  const fila = page.getByRole("listitem").filter({ hasText: pedido.numero });
  const referencia = fila.getByLabel("Referencia de devolución (obligatoria)");
  const cerrar = fila.getByRole("button", { name: "Marcar como hecha" });
  await expect(cerrar).toBeDisabled();
  await referencia.fill("   ");
  await expect(cerrar).toBeDisabled();
  await referencia.fill("OP-1020");
  await expect(cerrar).toBeEnabled();
  await cerrar.click();
  await expect(fila).toHaveCount(0);
  await page.getByRole("link", { name: "Hechas", exact: true }).click();
  await expect(fila).toContainText("Admin cierre-devolucion");
  await expect(fila).toContainText("OP-1020");
  await fila.getByRole("link").click();
  await expect(detalle).toContainText("Hecha");
  await expect(detalle).toContainText("Admin cierre-devolucion");
  await expect(detalle).toContainText("OP-1020");
});
