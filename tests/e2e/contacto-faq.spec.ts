import { expect, test } from "@playwright/test";
import { MENSAJE_CONSULTA_GENERAL, PREGUNTAS_FAQ, SETTINGS_EJEMPLO, textoDeWhatsApp } from "./datos-ejemplo";

test.describe("CA-09 contacto", () => {
  test("muestra los datos de ejemplo, el botón de WhatsApp y el mapa embebido sin clave", async ({ page }) => {
    await page.goto("/contacto");
    const principal = page.getByRole("main");

    await expect(principal.getByRole("heading", { level: 1 })).toHaveText("Contacto");
    await expect(principal).toContainText(SETTINGS_EJEMPLO.address);
    await expect(principal).toContainText(SETTINGS_EJEMPLO.openingHours);
    await expect(principal.getByRole("link", { name: SETTINGS_EJEMPLO.phone })).toHaveAttribute("href", SETTINGS_EJEMPLO.phoneHref);
    await expect(principal.getByRole("link", { name: SETTINGS_EJEMPLO.email })).toHaveAttribute(
      "href",
      `mailto:${SETTINGS_EJEMPLO.email}`,
    );

    const whatsapp = principal.getByRole("link", { name: "Escribinos por WhatsApp" });
    const href = await whatsapp.getAttribute("href");
    expect(href).toMatch(new RegExp(`^https://wa\\.me/${SETTINGS_EJEMPLO.whatsappNumber}\\?text=`));
    expect(textoDeWhatsApp(href)).toBe(MENSAJE_CONSULTA_GENERAL);

    // CA-09: la sucursal central tiene dirección, por lo que hay mapa embebido derivado de ella y sin clave de API.
    const mapas = principal.locator("iframe");
    await expect(mapas.first()).toBeVisible();
    for (const mapa of await mapas.all()) {
      const src = (await mapa.getAttribute("src")) ?? "";
      expect(src).toMatch(/^https:\/\/www\.google\.com\/maps\?q=.+&output=embed$/);
      expect(src).not.toMatch(/[?&]key=/i);
    }
    await expect(principal.getByRole("link", { name: /^Cómo llegar/ }).first()).toBeVisible();
  });
});

test.describe("CA-09 preguntas frecuentes", () => {
  test("7 preguntas con los textos de la task", async ({ page }) => {
    await page.goto("/faq");
    const resumenes = page.locator("summary");
    await expect(resumenes).toHaveCount(7);
    expect((await resumenes.allInnerTexts()).map((texto) => texto.trim())).toEqual([...PREGUNTAS_FAQ]);
  });

  test("el acordeón se abre y se cierra con Enter y con Espacio", async ({ page }) => {
    await page.goto("/faq");
    const detalle = page.locator("details").first();
    const resumen = detalle.locator("summary");

    await resumen.focus();
    await expect(detalle).not.toHaveAttribute("open", "");
    await page.keyboard.press("Enter");
    await expect(detalle).toHaveAttribute("open", "");
    await expect(detalle).toContainText("retirar gratis por nuestro local");
    await page.keyboard.press("Enter");
    await expect(detalle).not.toHaveAttribute("open", "");

    await page.keyboard.press("Space");
    await expect(detalle).toHaveAttribute("open", "");
    await page.keyboard.press("Space");
    await expect(detalle).not.toHaveAttribute("open", "");
  });

  test("las respuestas que remiten a WhatsApp traen un enlace válido (hay número)", async ({ page }) => {
    await page.goto("/faq");
    const detalle = page.locator("details").filter({ hasText: "¿Puedo cambiar o devolver un producto?" });
    await detalle.locator("summary").click();
    const enlace = detalle.getByRole("link", { name: "Consultanos por WhatsApp" });
    expect(await enlace.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/\d+\?text=/);

    const lista = page.locator("details").filter({ hasText: "¿Tienen lista de útiles escolares?" });
    await lista.locator("summary").click();
    expect(textoDeWhatsApp(await lista.getByRole("link").getAttribute("href"))).toContain("lista de útiles");
  });
});
