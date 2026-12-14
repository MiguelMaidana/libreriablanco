import { expect, test } from "@playwright/test";
import { RUTAS_TIENDA, SETTINGS_EJEMPLO, TAMANO_PAGINA, textoDeWhatsApp, MENSAJE_CONSULTA_GENERAL } from "./datos-ejemplo";

// CA-14 (enlace "Botón de arrepentimiento" en el footer) y CA-16 (pendientes heredados de tienda-publica).
// Proyecto "chromium": solo lecturas.

const RUTAS_CON_FOOTER = [
  ...RUTAS_TIENDA.map((ruta) => ruta.ruta),
  "/carrito",
  "/checkout",
  "/arrepentimiento",
  "/ruta-que-no-existe",
] as const;

test.describe("CA-14 enlace del botón de arrepentimiento en el footer", () => {
  for (const ruta of RUTAS_CON_FOOTER) {
    test(`${ruta}: el footer lleva a /arrepentimiento`, async ({ page }) => {
      await page.goto(ruta);
      const enlace = page.getByRole("contentinfo").getByRole("link", { name: "BOTÓN DE ARREPENTIMIENTO", exact: true });
      await expect(enlace).toHaveAttribute("href", "/arrepentimiento");
    });
  }

  test("el enlace del footer abre la página del botón de arrepentimiento", async ({ page }) => {
    await page.goto("/faq");
    await page.getByRole("contentinfo").getByRole("link", { name: "BOTÓN DE ARREPENTIMIENTO", exact: true }).click();
    await expect(page).toHaveURL(/\/arrepentimiento$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Botón de arrepentimiento");
  });
});

test.describe("CA-16 pendientes técnicos", () => {
  test("/tienda?q=%00 responde 200 como una búsqueda vacía", async ({ page }) => {
    const respuesta = await page.goto("/tienda?q=%00");
    expect(respuesta?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tienda");
    await expect(page.locator("article")).toHaveCount(TAMANO_PAGINA);
  });

  test("una ruta inexistente responde 404 con la estructura de la tienda y enlace a /tienda", async ({ page }) => {
    const respuesta = await page.goto("/ruta-que-no-existe");
    expect(respuesta?.status()).toBe(404);

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Página no encontrada");
    await expect(page.getByTestId("barra-informativa")).toBeVisible();
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toContainText(SETTINGS_EJEMPLO.address);
    await expect(page.getByRole("main").getByRole("link", { name: "Ir a la tienda" })).toHaveAttribute("href", "/tienda");

    // El botón flotante lleva el número de ejemplo: el 404 no quedó horneado con la configuración vacía.
    const flotante = page.getByTestId("whatsapp-flotante");
    await expect(flotante).toBeVisible();
    const href = await flotante.getAttribute("href");
    expect(href).toContain(`https://wa.me/${SETTINGS_EJEMPLO.whatsappNumber}`);
    expect(textoDeWhatsApp(href)).toBe(MENSAJE_CONSULTA_GENERAL);
  });

  test("con 1440 px de ancho el contenedor de la tienda mide 1280 px y contacto y faq mantienen max-w-3xl", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    async function anchoDe(selector: string): Promise<number> {
      const caja = await page.locator(selector).first().boundingBox();
      expect(caja, selector).not.toBeNull();
      return Math.round(caja!.width);
    }

    await page.goto("/tienda");
    expect(await anchoDe('header [class*="max-w-7xl"]')).toBe(1280);
    expect(await anchoDe('footer [class*="max-w-7xl"]')).toBe(1280);
    expect(await anchoDe('main [class*="max-w-7xl"]')).toBe(1280);

    for (const ruta of ["/contacto", "/faq"]) {
      await page.goto(ruta);
      expect(await anchoDe('main [class*="max-w-3xl"]'), ruta).toBe(768);
    }
  });
});
