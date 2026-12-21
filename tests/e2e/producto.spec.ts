import { expect, test, type Locator, type Page } from "@playwright/test";
import { PRODUCTOS, SLUGS_OCULTOS, textoDeWhatsApp } from "./datos-ejemplo";

function enlaceWhatsApp(page: Page): Locator {
  return page.getByRole("main").getByRole("link", { name: "Consultar por WhatsApp" });
}

async function mensajeWhatsApp(page: Page): Promise<string | null> {
  return textoDeWhatsApp(await enlaceWhatsApp(page).getAttribute("href"));
}

function variante(page: Page, nombre: string): Locator {
  return page.getByRole("button", { name: nombre, exact: true });
}

test.describe("CA-06 detalle, variantes y WhatsApp", () => {
  test("Rivadavia: viene elegida la primera disponible y el mensaje lleva producto y variante", async ({ page }) => {
    await page.goto(`/producto/${PRODUCTOS.rivadavia.slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(PRODUCTOS.rivadavia.nombre);
    // La marca se ve en mayúsculas (estilo), con el texto original en el DOM.
    const marca = page.getByText("Rivadavia", { exact: true });
    await expect(marca).toBeVisible();
    await expect(marca).toHaveCSS("text-transform", "uppercase");
    await expect(page.getByText("Tipo:")).toBeVisible();

    await expect(variante(page, "Rayado")).toHaveAttribute("aria-pressed", "true");
    await expect(variante(page, "Cuadriculado")).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("disponibilidad")).toHaveText("✓ Disponible");
    expect(await mensajeWhatsApp(page)).toBe("Hola, quería consultar por:\nCuaderno Rivadavia A4 — Rayado");
    await expect(page.getByText("SKU: EJ-CUA-001")).toBeVisible();
    await expect(page.getByTestId("precio")).toContainText("8.500");
    await expect(page.getByTestId("precio-anterior")).toHaveCount(0);
  });

  test("cambiar de variante actualiza la disponibilidad (sin números) y el mensaje", async ({ page }) => {
    await page.goto(`/producto/${PRODUCTOS.rivadavia.slug}`);
    const disponibilidad = page.getByTestId("disponibilidad");

    await variante(page, "Liso").click();
    await expect(variante(page, "Liso")).toHaveAttribute("aria-pressed", "true");
    await expect(disponibilidad).toHaveText("Sin disponibilidad");
    expect(await mensajeWhatsApp(page)).toBe("Hola, quería consultar por:\nCuaderno Rivadavia A4 — Liso");
    // Lo no disponible sigue consultable por WhatsApp.
    await expect(enlaceWhatsApp(page)).toBeVisible();

    await variante(page, "Cuadriculado").click();
    await expect(disponibilidad).toHaveText("✓ Disponible");
    expect(await mensajeWhatsApp(page)).toBe("Hola, quería consultar por:\nCuaderno Rivadavia A4 — Cuadriculado");

    const textoPagina = await page.getByRole("main").innerText();
    expect(textoPagina).not.toMatch(/\d+\s+disponibles/i);
    expect(textoPagina).not.toMatch(/stock/i);
  });

  test("las variantes son operables solo con teclado (Enter y Espacio)", async ({ page }) => {
    await page.goto(`/producto/${PRODUCTOS.rivadavia.slug}`);
    await variante(page, "Liso").focus();
    await page.keyboard.press("Enter");
    await expect(variante(page, "Liso")).toHaveAttribute("aria-pressed", "true");

    await variante(page, "Cuadriculado").focus();
    await page.keyboard.press("Space");
    await expect(variante(page, "Cuadriculado")).toHaveAttribute("aria-pressed", "true");
    await expect(variante(page, "Liso")).toHaveAttribute("aria-pressed", "false");
  });

  test("Éxito: viene elegida la segunda (la primera no está disponible) y es oferta", async ({ page }) => {
    await page.goto(`/producto/${PRODUCTOS.exito.slug}`);
    await expect(variante(page, "Cuadriculado")).toHaveAttribute("aria-pressed", "true");
    await expect(variante(page, "Rayado")).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("disponibilidad")).toHaveText("✓ Disponible");
    await expect(page.getByTestId("precio")).toContainText("5.200");
    await expect(page.getByTestId("precio-anterior")).toContainText("6.200");
    await expect(page.getByTestId("precio-anterior")).toHaveCSS("text-decoration-line", "line-through");
  });

  test("Triunfante: todas las variantes no disponibles, viene elegida la primera", async ({ page }) => {
    await page.goto(`/producto/${PRODUCTOS.triunfante.slug}`);
    await expect(variante(page, "Rayado")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("disponibilidad")).toHaveText("Sin disponibilidad");
    await expect(enlaceWhatsApp(page)).toBeVisible();
  });

  test("producto sin variantes: no muestra el grupo y el mensaje no lleva variante", async ({ page }) => {
    await page.goto(`/producto/${PRODUCTOS.ledesmaEspiral.slug}`);
    await expect(page.locator("[aria-pressed]")).toHaveCount(0);
    await expect(page.getByTestId("disponibilidad")).toHaveText("✓ Disponible");
    expect(await mensajeWhatsApp(page)).toBe("Hola, quería consultar por:\nCuaderno Ledesma espiral A4");
  });

  test("producto sin variantes y no disponible: 'Sin disponibilidad' con WhatsApp activo", async ({ page }) => {
    await page.goto(`/producto/${PRODUCTOS.sobres.slug}`);
    await expect(page.getByTestId("disponibilidad")).toHaveText("Sin disponibilidad");
    await expect(enlaceWhatsApp(page)).toBeVisible();
  });

  test("sin foto muestra la imagen genérica de la categoría y el enlace para volver", async ({ page }) => {
    await page.goto(`/producto/${PRODUCTOS.rivadavia.slug}`);
    await expect(page.getByTestId("imagen-generica")).toBeVisible();
    await expect(page.getByRole("link", { name: "← Volver a la tienda" })).toHaveAttribute("href", "/tienda");
  });

  test("el título de la pestaña lleva el nombre del producto", async ({ page }) => {
    await page.goto(`/producto/${PRODUCTOS.rivadavia.slug}`);
    await expect(page).toHaveTitle("Cuaderno Rivadavia A4 — Cuadernos | Librería Blanco");
  });
});

test.describe("CA-06 selector de cantidad", () => {
  test("empieza en 1, no baja de 1 y no sube de 99", async ({ page }) => {
    await page.goto(`/producto/${PRODUCTOS.rivadavia.slug}`);
    const cantidad = page.getByTestId("cantidad");
    const menos = page.getByRole("button", { name: "Disminuir cantidad" });
    const mas = page.getByRole("button", { name: "Aumentar cantidad" });

    await expect(cantidad).toHaveText("1");
    await expect(menos).toBeDisabled();
    await menos.evaluate((el: HTMLButtonElement) => el.click());
    await expect(cantidad).toHaveText("1");

    await mas.click();
    await expect(cantidad).toHaveText("2");
    await menos.click();
    await expect(cantidad).toHaveText("1");

    // Hasta 99 con clics repetidos
    for (let i = 1; i < 99; i++) await mas.click();
    await expect(cantidad).toHaveText("99");
    await expect(mas).toBeDisabled();
    await mas.evaluate((el: HTMLButtonElement) => el.click());
    await expect(cantidad).toHaveText("99");

    await menos.click();
    await expect(cantidad).toHaveText("98");
  });

  test("no cambia la URL ni el enlace de WhatsApp, y es operable con teclado", async ({ page }) => {
    await page.goto(`/producto/${PRODUCTOS.rivadavia.slug}`);
    const url = page.url();
    const href = await enlaceWhatsApp(page).getAttribute("href");
    const cantidad = page.getByTestId("cantidad");
    const mas = page.getByRole("button", { name: "Aumentar cantidad" });

    await mas.focus();
    await page.keyboard.press("Enter");
    await expect(cantidad).toHaveText("2");
    await page.keyboard.press("Space");
    await expect(cantidad).toHaveText("3");

    expect(page.url()).toBe(url);
    expect(await enlaceWhatsApp(page).getAttribute("href")).toBe(href);
  });
});

test.describe("CA-07 producto no encontrado", () => {
  const casos = ["no-existe-este-producto", ...SLUGS_OCULTOS];
  for (const slug of casos) {
    test(`/producto/${slug} responde 404 con el mensaje y el enlace a la tienda`, async ({ page }) => {
      const respuesta = await page.goto(`/producto/${slug}`);
      expect(respuesta?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Producto no encontrado");
      await expect(page.getByRole("link", { name: "Ir a la tienda" })).toHaveAttribute("href", "/tienda");
      // La estructura común sigue visible.
      await expect(page.getByRole("banner")).toBeVisible();
      await expect(page.getByRole("contentinfo")).toBeVisible();
    });
  }
});

test.describe("CA-01 'Agregar al carrito' en el detalle", () => {
  test("agrega la variante elegida con la cantidad, muestra el aviso y suma al contador", async ({ page }) => {
    await page.goto(`/producto/${PRODUCTOS.rivadavia.slug}`);
    const url = page.url();
    const boton = page.getByRole("main").getByRole("button", { name: "Agregar al carrito", exact: true });

    await variante(page, "Cuadriculado").click();
    const hrefWhatsApp = await enlaceWhatsApp(page).getAttribute("href");
    await page.getByRole("button", { name: "Aumentar cantidad" }).click();
    await expect(page.getByTestId("cantidad")).toHaveText("2");
    await boton.click();

    await expect(page.getByTestId("aviso-carrito")).toContainText(
      `${PRODUCTOS.rivadavia.nombre} (Tipo: Cuadriculado) agregado al carrito`,
    );
    await expect(page.getByTestId("contador-carrito")).toHaveText("2");
    await expect(page.getByRole("banner").getByRole("link", { name: "Carrito, 2 unidades" })).toBeVisible();

    // Agregar de nuevo la misma variante suma a la misma línea; la selección y el enlace de WhatsApp no cambian.
    await boton.click();
    await expect(page.getByTestId("contador-carrito")).toHaveText("4");
    expect(page.url()).toBe(url);
    await expect(variante(page, "Cuadriculado")).toHaveAttribute("aria-pressed", "true");
    expect(await enlaceWhatsApp(page).getAttribute("href")).toBe(hrefWhatsApp);
  });

  test("una variante sin disponibilidad deja el botón deshabilitado y no agrega nada", async ({ page }) => {
    await page.goto(`/producto/${PRODUCTOS.rivadavia.slug}`);
    const boton = page.getByRole("main").getByRole("button", { name: "Agregar al carrito", exact: true });
    await variante(page, "Liso").click();
    await expect(page.getByTestId("disponibilidad")).toHaveText("Sin disponibilidad");
    await expect(boton).toBeDisabled();
    await expect(page.getByTestId("contador-carrito")).toHaveCount(0);

    await page.goto(`/producto/${PRODUCTOS.triunfante.slug}`);
    await expect(page.getByRole("main").getByRole("button", { name: "Agregar al carrito", exact: true })).toBeDisabled();
  });

  test("se puede agregar solo con el teclado", async ({ page }) => {
    await page.goto(`/producto/${PRODUCTOS.rivadavia.slug}`);
    const boton = page.getByRole("main").getByRole("button", { name: "Agregar al carrito", exact: true });
    await boton.focus();
    await expect(boton).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("contador-carrito")).toHaveText("1");
    await expect(page.getByRole("status").filter({ hasText: "agregado al carrito" })).toBeVisible();
  });
});
