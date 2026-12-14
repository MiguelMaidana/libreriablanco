import { expect, test } from "@playwright/test";
import { compradorPrueba, completarDatos, limpiarDatosDePrueba, lineaDe, modificar, pedidoPorToken, sembrarCarrito, tokenDeUrl } from "./helpers/pedidos";
import { exigirSupabaseLocal } from "./helpers/supabase-local";
import { PRODUCTOS } from "./datos-ejemplo";

test.beforeEach(() => exigirSupabaseLocal());
test.afterEach(async () => { await limpiarDatosDePrueba(); });

for (const estado of ["CONFIRMED", "COMPLETED", "CANCELLED"]) {
  test("transferencia deja de pedir pago en " + estado, async ({ page }) => {
    const comprador = compradorPrueba("transferencia");
    const producto = await lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Rayado" });
    await sembrarCarrito(page, [producto]);
    await page.goto("/checkout");
    await completarDatos(page, comprador);
    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await page.waitForURL(/\/compra-exitosa\?token=/);
    const pedido = await pedidoPorToken(tokenDeUrl(page.url()));
    if (!pedido) throw new Error("El checkout no dejó el pedido de prueba.");
    await expect(page.getByTestId("total-pedido")).toBeVisible();
    await modificar(`orders?id=eq.${pedido.id}`, { status: estado });
    await page.reload();
    await expect(page.getByRole("heading", { name: estado === "CANCELLED" ? "Pedido cancelado" : "Pago confirmado" })).toBeVisible();
    await expect(page.locator("body")).not.toContainText(/Total a transferir|CBU|Enviá el comprobante/i);
  });
}
