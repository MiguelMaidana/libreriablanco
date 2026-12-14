import { expect, test } from "@playwright/test";
import { crearAdminConPermisosE2e, limpiarAdminsE2e, loginAdminE2e } from "../../helpers/admin";
import { compradorPrueba, completarDatos, limpiarDatosDePrueba, lineaDe, pedidoPorToken, sembrarCarrito, tokenDeUrl } from "../../helpers/pedidos";
import { PRODUCTOS } from "../../datos-ejemplo";

// Se ejecuta en mutaciones-cancelaciones-devoluciones, con --workers=1 para
// serializar también los archivos que comparten la limpieza de datos locales.
test.afterEach(async () => {
  await limpiarDatosDePrueba();
  await limpiarAdminsE2e();
});

test("QA cruzado: cancelar y Escape no mutan; el envío bloquea acciones y no se duplica", async ({ page }) => {
  test.setTimeout(120_000);
  const admin = await crearAdminConPermisosE2e("dialogo-qa", [
    { module: "ORDERS", action: "VIEW" },
    { module: "ORDERS", action: "EDIT" },
    { module: "ORDERS", action: "DELETE" },
  ]);
  await sembrarCarrito(page, [await lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Rayado" })]);
  await page.goto("/checkout");
  await completarDatos(page, compradorPrueba("dialogo-qa"));
  await page.getByRole("button", { name: "Confirmar pedido" }).click();
  await page.waitForURL(/\/compra-exitosa\?token=/);
  const pedido = await pedidoPorToken(tokenDeUrl(page.url()));
  expect(pedido?.id).toBeTruthy();
  await loginAdminE2e(page, admin);
  await page.goto(`/admin/pedidos/${String(pedido!.id)}`);
  const abrir = page.getByRole("button", { name: "Confirmar pago" });
  const dialogo = page.getByRole("dialog", { name: "¿Confirmar pago?" });
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await abrir.click();
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByRole("button", { name: "Cancelar", exact: true })).toBeFocused();
    const caja = await dialogo.boundingBox();
    expect(caja).not.toBeNull();
    expect(caja!.x).toBeGreaterThanOrEqual(0);
    expect(caja!.x + caja!.width).toBeLessThanOrEqual(width);
    await page.keyboard.press("Escape");
    await expect(dialogo).toHaveCount(0);
    await expect(abrir).toBeFocused();
  }
  await abrir.click();
  await dialogo.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(abrir).toBeFocused();
  await expect(page.getByText("Nuevo", { exact: true })).toBeVisible();

  let envios = 0;
  let liberar: () => void = () => {};
  const espera = new Promise<void>(resolve => { liberar = resolve; });
  await page.route("**/admin/pedidos/**", async ruta => {
    if (ruta.request().method() === "POST" && ruta.request().headers()["next-action"]) {
      envios++;
      await espera;
    }
    await ruta.continue();
  });
  try {
    await abrir.click();
    await dialogo.getByRole("button", { name: "Sí, continuar" }).click();
    await expect.poll(() => envios).toBe(1);
    await expect(abrir).toBeDisabled();
    await expect(dialogo).toHaveCount(0);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    expect(envios).toBe(1);
  } finally {
    liberar();
  }
  await expect(page.getByText("Confirmado", { exact: true })).toBeVisible();
  expect(envios).toBe(1);
});
