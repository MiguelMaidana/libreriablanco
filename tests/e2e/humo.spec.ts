import { expect, test } from "@playwright/test";
import { ROJO_PRIMARIO, SETTINGS_EJEMPLO } from "./datos-ejemplo";

test("el inicio muestra el hero de Librería Blanco con las tipografías y los tokens de la marca", async ({ page }) => {
  await page.goto("/");

  const titulo = page.locator("h1");
  await expect(titulo).toHaveCount(1);
  await expect(titulo).toHaveText(SETTINGS_EJEMPLO.heroTitle);

  const familiaTitulo = await titulo.evaluate((el) => getComputedStyle(el).fontFamily);
  expect(familiaTitulo).toContain("Montserrat");

  const familiaCuerpo = await page.locator("body").evaluate((el) => getComputedStyle(el).fontFamily);
  expect(familiaCuerpo).toContain("Open Sans");

  // El h1 va en --primary-foreground sobre el degradado: el hero se verifica con background-image.
  const hero = page.locator("section").filter({ has: titulo });
  await expect(hero).toHaveCSS("background-image", /linear-gradient/);

  // El rojo principal (--primary: 0 72% 51% -> rgb(220, 40, 40)) se verifica en el ítem activo del menú.
  const inicio = page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Inicio" });
  await expect(inicio).toHaveCSS("color", ROJO_PRIMARIO);
});
