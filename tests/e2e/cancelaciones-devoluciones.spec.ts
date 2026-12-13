import { expect, test, type Browser, type Page } from "@playwright/test";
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
  await page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Confirmar pago" }).click();
  await expect(page.getByText("Confirmado", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancelar pedido" })).toHaveCount(0);
  const respuesta = await rest("servicio", "GET", `orders?select=status,payment_confirmed_at&id=eq.${pedido.id}`);
  expect(respuesta.status).toBe(200);
  expect((respuesta.json as Fila[])[0]).toMatchObject({ status: "CONFIRMED" });
  const devoluciones = await rest("servicio", "GET", `order_refunds?select=id&order_id=eq.${pedido.id}`);
  expect(devoluciones.status).toBe(200);
  expect(devoluciones.json).toEqual([]);
});
