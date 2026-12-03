import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  BLOQUE_NOVEDADES,
  BLOQUE_OFERTAS,
  CATEGORIAS_VISIBLES,
  MENSAJE_LISTA_UTILES,
  ORDEN_DESTACADOS,
  PRODUCTOS,
  ROJO_PRIMARIO,
  SETTINGS_EJEMPLO,
  VERDE_WHATSAPP,
  textoDeWhatsApp,
} from "./datos-ejemplo";

function bloque(page: Page, nombre: string | RegExp): Locator {
  return page.getByRole("region", { name: nombre });
}

async function nombresEn(contenedor: Locator): Promise<string[]> {
  return (await contenedor.locator("article h3").allInnerTexts()).map((texto) => texto.trim());
}

test.describe("CA-02 inicio", () => {
  test("hero con degradado, textos de configuración e ilustraciones decorativas", async ({ page }) => {
    await page.goto("/");
    const titulo = page.getByRole("heading", { level: 1 });
    await expect(titulo).toHaveText(SETTINGS_EJEMPLO.heroTitle);

    const hero = page.locator("section").filter({ has: titulo });
    await expect(hero).toHaveCSS("background-image", /linear-gradient/);
    await expect(hero).toContainText(SETTINGS_EJEMPLO.heroSubtitle);
    const boton = hero.getByRole("link", { name: SETTINGS_EJEMPLO.heroButtonText });
    await expect(boton).toHaveAttribute("href", "/tienda");

    const ilustraciones = hero.locator('svg[aria-hidden="true"]');
    expect(await ilustraciones.count()).toBeGreaterThanOrEqual(1);
  });

  test("franja con los 3 beneficios del MVP", async ({ page }) => {
    await page.goto("/");
    const franja = bloque(page, "Beneficios");
    await expect(franja.getByRole("listitem")).toHaveCount(3);
    await expect(franja).toContainText("Retiro en el local");
    await expect(franja).toContainText("Envíos a consultar por WhatsApp");
    await expect(franja).toContainText("Pago por transferencia");
    await expect(franja).toContainText("Atención por WhatsApp");
  });

  test("8 categorías con enlace a /tienda?categoria=", async ({ page }) => {
    await page.goto("/");
    const categorias = bloque(page, "Categorías");
    const enlaces = categorias.getByRole("link");
    await expect(enlaces).toHaveCount(CATEGORIAS_VISIBLES.length);
    for (const categoria of CATEGORIAS_VISIBLES) {
      const enlace = categorias.getByRole("link", { name: categoria.nombre, exact: true });
      await expect(enlace).toHaveAttribute("href", `/tienda?categoria=${categoria.slug}`);
    }
  });

  test("bloques Destacados, Ofertas y Novedades con hasta 4 tarjetas y 'Ver todo'", async ({ page }) => {
    await page.goto("/");

    const destacados = bloque(page, "Destacados");
    expect(await nombresEn(destacados)).toEqual(ORDEN_DESTACADOS);
    await expect(destacados.getByRole("link", { name: "Ver todo →" })).toHaveAttribute("href", "/tienda");

    const ofertas = bloque(page, /Ofertas/);
    expect(await nombresEn(ofertas)).toEqual(BLOQUE_OFERTAS);

    const novedades = bloque(page, /Novedades/);
    expect(await nombresEn(novedades)).toEqual(BLOQUE_NOVEDADES);
  });

  test("bloque de lista de útiles con botón de WhatsApp", async ({ page }) => {
    await page.goto("/");
    const lista = bloque(page, "¿Tenés la lista de útiles?");
    await expect(lista).toContainText("Mandala por WhatsApp y te la armamos");
    const boton = lista.getByRole("link", { name: "Mandar la lista por WhatsApp" });
    const href = await boton.getAttribute("href");
    expect(href).toMatch(new RegExp(`^https://wa\\.me/${SETTINGS_EJEMPLO.whatsappNumber}\\?text=`));
    expect(textoDeWhatsApp(href)).toBe(MENSAJE_LISTA_UTILES);
  });
});

test.describe("CA-03 tarjetas del inicio", () => {
  test("oferta y novedad a la vez: un solo badge OFERTA, precio en rojo y precio anterior tachado", async ({ page }) => {
    await page.goto("/");
    const tarjeta = bloque(page, /Ofertas/).locator("article").filter({ hasText: PRODUCTOS.bic.nombre });
    await expect(tarjeta.getByTestId("badge")).toHaveCount(1);
    await expect(tarjeta.getByTestId("badge")).toHaveText("OFERTA");
    await expect(tarjeta.getByTestId("precio")).toContainText("6.200");
    await expect(tarjeta.getByTestId("precio")).toHaveCSS("color", ROJO_PRIMARIO);
    const anterior = tarjeta.getByTestId("precio-anterior");
    await expect(anterior).toContainText("7.500");
    await expect(anterior).toHaveCSS("text-decoration-line", "line-through");
    await expect(tarjeta).toContainText("BIC");
  });

  test("novedad: badge NUEVO verde, distinto del verde de WhatsApp", async ({ page }) => {
    await page.goto("/");
    const tarjeta = bloque(page, /Novedades/).locator("article").filter({ hasText: PRODUCTOS.resaltadores.nombre });
    const badge = tarjeta.getByTestId("badge");
    await expect(badge).toHaveText("NUEVO");

    const flotante = page.getByTestId("whatsapp-flotante");
    await expect(flotante).toHaveCSS("background-color", VERDE_WHATSAPP);
    const colorBadge = await badge.evaluate((el) => getComputedStyle(el).backgroundColor);
    const colorWhatsApp = await flotante.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(colorBadge).not.toBe(colorWhatsApp);
    expect(colorBadge).not.toBe(ROJO_PRIMARIO);
  });

  test("las tarjetas nunca muestran SKU ni números de stock", async ({ page }) => {
    await page.goto("/");
    const texto = (await page.locator("article").allInnerTexts()).join("\n");
    expect(texto).not.toMatch(/EJ-/);
    expect(texto).not.toMatch(/stock/i);
    expect(texto).not.toMatch(/\d+\s+disponibles/i);
  });
});

test.describe("CA-02 carrito en el inicio (botón de la tarjeta y contador)", () => {
  test("el carrito del encabezado es un enlace a /carrito, sin contador con el carrito vacío", async ({ page }) => {
    await page.goto("/");
    const carrito = page.getByRole("banner").getByRole("link", { name: "Carrito, vacío" });
    await expect(carrito).toBeVisible();
    await expect(carrito).toHaveAttribute("href", "/carrito");
    await expect(page.getByTestId("contador-carrito")).toHaveCount(0);
  });

  test("una tarjeta sin variantes agrega 1 unidad, muestra el aviso y actualiza el contador (también con teclado)", async ({
    page,
  }) => {
    await page.goto("/tienda?q=espiral");
    const tarjeta = page.locator("article").filter({ hasText: PRODUCTOS.ledesmaEspiral.nombre });
    const boton = tarjeta.getByRole("button", { name: `Agregar ${PRODUCTOS.ledesmaEspiral.nombre} al carrito` });
    await expect(boton).toBeEnabled();

    await boton.focus();
    await page.keyboard.press("Enter");

    await expect(page.getByTestId("aviso-carrito")).toContainText(`${PRODUCTOS.ledesmaEspiral.nombre} agregado al carrito`);
    await expect(page.getByTestId("aviso-carrito").getByRole("link", { name: "Ver carrito" })).toHaveAttribute("href", "/carrito");
    await expect(page.getByTestId("contador-carrito")).toHaveText("1");
    await expect(page.getByRole("banner").getByRole("link", { name: "Carrito, 1 unidad" })).toBeVisible();
  });

  test("una tarjeta con variantes lleva al detalle para elegir opciones", async ({ page }) => {
    await page.goto("/tienda?q=rivadavia");
    const tarjeta = page.locator("article").filter({ hasText: PRODUCTOS.rivadavia.nombre });
    const enlace = tarjeta.getByRole("link", { name: `Elegir opciones de ${PRODUCTOS.rivadavia.nombre}` });
    await expect(enlace).toHaveAttribute("href", `/producto/${PRODUCTOS.rivadavia.slug}`);
    await enlace.click();
    await expect(page).toHaveURL(new RegExp(`/producto/${PRODUCTOS.rivadavia.slug}$`));
    await expect(page.getByTestId("contador-carrito")).toHaveCount(0);
  });

  test("una tarjeta sin disponibilidad tiene el botón deshabilitado y no cambia el contador", async ({ page }) => {
    await page.goto("/tienda?q=sobres");
    const tarjeta = page.locator("article").filter({ hasText: PRODUCTOS.sobres.nombre });
    const boton = tarjeta.getByRole("button", { name: `Agregar ${PRODUCTOS.sobres.nombre} al carrito` });
    await expect(boton).toBeDisabled();
    await boton.click({ force: true });
    await expect(page.getByTestId("contador-carrito")).toHaveCount(0);
  });
});
