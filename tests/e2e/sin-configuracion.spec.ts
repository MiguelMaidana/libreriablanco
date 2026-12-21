import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { PRODUCTOS } from "./datos-ejemplo";

// CA-13: solo corre con E2E_SIN_CONFIG=1, contra un servidor NUEVO (`next start`) levantado sin `.env.local`
// y sin las variables de Supabase (ver "Verificación de CA-13" en el design.md y docs/desarrollo.md).
test.skip(process.env.E2E_SIN_CONFIG !== "1", "Solo con E2E_SIN_CONFIG=1 (copia limpia, servidor nuevo)");

const RUTAS = [
  "/",
  "/tienda",
  `/producto/${PRODUCTOS.rivadavia.slug}`,
  "/contacto",
  "/faq",
  "/carrito",
  "/checkout",
  "/arrepentimiento",
  "/compra-exitosa",
  "/admin",
  "/admin/login",
];

test("precondición: no hay .env.local ni variables de Supabase en el entorno", () => {
  // existsSync no abre el archivo; las variables se comprueban por nombre, sin imprimir valores.
  expect(existsSync(".env.local")).toBe(false);
  expect(process.env.NEXT_PUBLIC_SUPABASE_URL).toBeUndefined();
  expect(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBeUndefined();
  expect(process.env.SUPABASE_SERVICE_ROLE_KEY).toBeUndefined();
});

for (const ruta of RUTAS) {
  test(`${ruta}: mensaje amigable, estructura común visible y sin errores crudos`, async ({ page }) => {
    const respuesta = await page.goto(ruta);
    expect(respuesta?.status()).toBe(200);

    if (ruta.startsWith("/admin")) {
      const texto = await page.locator("body").innerText();
      expect(texto).toMatch(/No pudimos (?:cargar el panel|verificar tu acceso)/);
      expect(texto).not.toContain("NEXT_PUBLIC_");
      expect(texto).not.toContain("Falta la variable");
      expect(texto).not.toMatch(/Error:/);
      expect(texto).not.toMatch(/\bat\s+\S+\s+\(/);
      return;
    }

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("No pudimos cargar esta página");
    await expect(page.locator('head meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByTestId("barra-informativa")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();

    // Sin datos del comercio no hay enlaces de contacto ni de WhatsApp.
    await expect(page.locator('a[href*="wa.me"]')).toHaveCount(0);
    await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
    await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
    await expect(page.getByTestId("whatsapp-flotante")).toHaveCount(0);

    // El footer solo tiene lo fijo de marca.
    const pie = page.getByRole("contentinfo");
    await expect(pie).toContainText("Librería Blanco");
    await expect(pie).not.toContainText("Murguiondo");

    // Ningún error crudo en la página.
    const texto = await page.locator("body").innerText();
    expect(texto).not.toContain("NEXT_PUBLIC_");
    expect(texto).not.toContain("Falta la variable");
    expect(texto).not.toMatch(/Error:/);
    expect(texto).not.toMatch(/\bat\s+\S+\s+\(/);
  });
}

test("inicio mobile sin configuración conserva arrepentimiento y barra de cuatro ítems", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("No pudimos cargar esta página");
  await expect(page.locator('head meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  const nav = page.getByTestId("navegacion-inferior");
  await expect(nav).toBeVisible();
  await expect(nav.locator("a,button")).toHaveCount(4);
  await expect(nav.getByRole("link", { name: "WhatsApp" })).toHaveCount(0);
  const legal = page.getByTestId("revocacion-inicial");
  await expect(legal).toHaveAttribute("href", "/arrepentimiento");
  await expect(page.getByRole("contentinfo")).toBeVisible();
});
