import { expect, test } from "@playwright/test";

test("la home muestra Librería Blanco con los tokens y las tipografías de la marca", async ({ page }) => {
  await page.goto("/");

  const titulo = page.locator("h1");
  await expect(titulo).toHaveText("Librería Blanco");

  // --primary: 0 72% 51% -> rgb(220, 40, 40)
  await expect(titulo).toHaveCSS("color", "rgb(220, 40, 40)");

  const familiaTitulo = await titulo.evaluate((el) => getComputedStyle(el).fontFamily);
  expect(familiaTitulo).toContain("Montserrat");

  const familiaCuerpo = await page.locator("body").evaluate((el) => getComputedStyle(el).fontFamily);
  expect(familiaCuerpo).toContain("Open Sans");
});
