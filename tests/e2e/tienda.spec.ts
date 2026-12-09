import { expect, test, type Page } from "@playwright/test";
import {
  MENSAJE_CONSULTA_GENERAL,
  ORDEN_DESTACADOS,
  ORDEN_NOVEDADES,
  PRODUCTOS,
  SETTINGS_EJEMPLO,
  TAMANO_PAGINA,
  TOTAL_VISIBLES,
  textoDeWhatsApp,
} from "./datos-ejemplo";

async function nombres(page: Page): Promise<string[]> {
  return (await page.locator("article h3").allInnerTexts()).map((texto) => texto.trim());
}

async function precios(page: Page): Promise<number[]> {
  const textos = await page.locator("article").getByTestId("precio").allInnerTexts();
  return textos.map((texto) => Number(texto.replace(/\D/g, "")));
}

function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

async function contador(page: Page): Promise<string> {
  return (await page.getByTestId("contador").innerText()).trim();
}

test.describe("CA-04 búsqueda, filtro, órdenes y URL", () => {
  test("'rivadavia' y 'RIVADAVÍA' devuelven exactamente los 2 productos Rivadavia", async ({ page }) => {
    for (const q of ["rivadavia", "RIVADAVÍA"]) {
      await page.goto(`/tienda?q=${encodeURIComponent(q)}`);
      expect(await contador(page)).toBe("2 productos");
      expect((await nombres(page)).sort()).toEqual([PRODUCTOS.rivadavia.nombre, PRODUCTOS.repuesto.nombre].sort());
    }
  });

  test("la búsqueda funciona escribiendo en el formulario", async ({ page }) => {
    await page.goto("/tienda");
    await page.getByRole("searchbox", { name: "Buscar productos" }).fill("RIVADAVÍA");
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(page).toHaveURL(/q=RIVADAV/);
    expect(await contador(page)).toBe("2 productos");
  });

  test("busca por nombre de categoría, por SKU y con varias palabras", async ({ page }) => {
    await page.goto("/tienda?q=cuadernos");
    expect(await contador(page)).toBe("4 productos");
    expect((await nombres(page)).every((nombre) => nombre.startsWith("Cuaderno"))).toBe(true);

    await page.goto("/tienda?q=EJ-CUA-001");
    expect(await nombres(page)).toEqual([PRODUCTOS.rivadavia.nombre]);

    await page.goto("/tienda?q=cuaderno%20rivadavia");
    expect(await nombres(page)).toEqual([PRODUCTOS.rivadavia.nombre]);

    // Sin acentos ni ñ: "Emecé" se encuentra como "emece".
    await page.goto("/tienda?q=emece");
    expect(await nombres(page)).toEqual([PRODUCTOS.principito.nombre]);
  });

  test("los comodines de la búsqueda se tratan como texto", async ({ page }) => {
    await page.goto(`/tienda?q=${encodeURIComponent("%")}`);
    expect(await contador(page)).toBe("0 productos");
    await page.goto(`/tienda?q=${encodeURIComponent("_")}`);
    expect(await contador(page)).toBe("0 productos");
  });

  test("filtra por categoría desde los filtros (operable con teclado) y la URL lo refleja", async ({ page }) => {
    await page.goto("/tienda");
    const resumen = page.locator("summary", { hasText: "Filtros" });
    await resumen.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("details").first()).toHaveAttribute("open", "");

    await page.getByLabel("Categoría", { exact: true }).selectOption({ label: "Arte" });
    await page.getByRole("button", { name: "Aplicar" }).click();

    await expect(page).toHaveURL(/categoria=arte/);
    expect(await contador(page)).toBe("2 productos");
    expect((await nombres(page)).sort()).toEqual([PRODUCTOS.acuarelas.nombre, PRODUCTOS.lapices.nombre].sort());
    // Con filtros activos el panel llega abierto.
    await expect(page.locator("details").first()).toHaveAttribute("open", "");
  });

  test("categoría y orden desconocidos se ignoran", async ({ page }) => {
    await page.goto("/tienda?categoria=no-existe&orden=al-azar");
    expect(await contador(page)).toBe(`${TOTAL_VISIBLES} productos`);
    expect(await nombres(page)).toHaveLength(TAMANO_PAGINA);
  });

  test("orden Destacados (por defecto): los 4 destacados primero, en su orden", async ({ page }) => {
    for (const ruta of ["/tienda", "/tienda?orden=destacados"]) {
      await page.goto(ruta);
      expect((await nombres(page)).slice(0, 4)).toEqual(ORDEN_DESTACADOS);
    }
  });

  test("orden por precio: monótono sobre lo que se muestra (precio vigente)", async ({ page }) => {
    await page.goto("/tienda?orden=precio-asc");
    const ascendente = await precios(page);
    expect(ascendente).toHaveLength(TAMANO_PAGINA);
    expect(ascendente).toEqual([...ascendente].sort((a, b) => a - b));

    await page.goto("/tienda?orden=precio-desc");
    const descendente = await precios(page);
    expect(descendente).toEqual([...descendente].sort((a, b) => b - a));
    // El más caro (mochila en oferta a 52.900 vs. cuaderno Triunfante 13.500): gana el precio vigente.
    expect(descendente[0]).toBe(52900);
  });

  test("orden por nombre A-Z", async ({ page }) => {
    await page.goto("/tienda?orden=nombre");
    const lista = (await nombres(page)).map(normalizar);
    expect(lista).toEqual([...lista].sort());
  });

  test("orden Novedades: las novedades primero, de la más nueva a la más vieja", async ({ page }) => {
    await page.goto("/tienda?orden=novedades");
    expect((await nombres(page)).slice(0, ORDEN_NOVEDADES.length)).toEqual(ORDEN_NOVEDADES);
  });

  test("el contador coincide con la grilla y recargar la URL reproduce el resultado", async ({ page, context }) => {
    await page.goto("/tienda");
    await page.getByRole("searchbox", { name: "Buscar productos" }).fill("cuaderno");
    await page.locator("summary", { hasText: "Filtros" }).click();
    await page.getByLabel("Ordenar por").selectOption("nombre");
    await page.getByRole("button", { name: "Aplicar" }).click();
    await expect(page).toHaveURL(/orden=nombre/);

    const cantidad = (await nombres(page)).length;
    expect(await contador(page)).toBe(`${cantidad} productos`);

    const copia = await context.newPage();
    await copia.goto(page.url());
    expect(await nombres(copia)).toEqual(await nombres(page));
    expect(await contador(copia)).toBe(await contador(page));
  });

  test("la lupa del encabezado lleva a /tienda?q= (desktop)", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await page.getByRole("banner").getByRole("button", { name: "Abrir búsqueda" }).click();
    await page.getByRole("banner").getByRole("searchbox").fill("lapicera");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/tienda\?q=lapicera/);
    expect(await contador(page)).toBe("1 producto");
  });

  test("la lupa del encabezado funciona en mobile y Escape la cierra", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/contacto");
    const lupa = page.getByRole("banner").getByRole("button", { name: "Abrir búsqueda" });
    await lupa.click();
    await expect(lupa).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(lupa).toHaveAttribute("aria-expanded", "false");

    await lupa.click();
    await page.getByRole("banner").getByRole("searchbox").fill("lapicera");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/tienda\?q=lapicera/);
    expect(await contador(page)).toBe("1 producto");
  });
});

test.describe("CA-03 tarjetas en la tienda", () => {
  test("'Sin disponibilidad' en los productos sin variantes disponibles y no en los demás", async ({ page }) => {
    await page.goto("/tienda?q=triunfante");
    await expect(page.locator("article")).toContainText("Sin disponibilidad");

    await page.goto("/tienda?q=sobres");
    await expect(page.locator("article")).toContainText("Sin disponibilidad");

    // Rivadavia tiene variantes y una disponible: la tarjeta no dice "Sin disponibilidad".
    await page.goto("/tienda?q=EJ-CUA-001");
    await expect(page.locator("article")).not.toContainText("Sin disponibilidad");
  });

  test("producto con 'promo' mayor que el precio no es oferta", async ({ page }) => {
    await page.goto("/tienda?q=filgo");
    const tarjeta = page.locator("article");
    await expect(tarjeta.getByTestId("badge")).toHaveCount(0);
    await expect(tarjeta.getByTestId("precio-anterior")).toHaveCount(0);
    await expect(tarjeta.getByTestId("precio")).toContainText("9.500");
  });
});

test.describe("CA-05 sin resultados", () => {
  test("mensaje con 'Ver todos los productos' y 'Consultanos por WhatsApp'", async ({ page }) => {
    await page.goto("/tienda?q=zzzxxxqqq");
    await expect(page.getByRole("heading", { name: "No encontramos productos para «zzzxxxqqq»" })).toBeVisible();
    expect(await contador(page)).toBe("0 productos");
    await expect(page.locator("article")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Ver todos los productos" })).toHaveAttribute("href", "/tienda");

    const whatsapp = page.getByRole("main").getByRole("link", { name: "Consultanos por WhatsApp" });
    const href = await whatsapp.getAttribute("href");
    expect(href).toMatch(new RegExp(`^https://wa\\.me/${SETTINGS_EJEMPLO.whatsappNumber}\\?text=`));
    expect(textoDeWhatsApp(href)).toBe(MENSAJE_CONSULTA_GENERAL);
  });

  test("el texto buscado no se interpreta como HTML", async ({ page }) => {
    await page.goto(`/tienda?q=${encodeURIComponent("<b>x</b>")}`);
    await expect(page.getByRole("heading", { name: "No encontramos productos para «<b>x</b>»" })).toBeVisible();
  });
});

test.describe("CA-19 paginación", () => {
  test("24 por página: la 1 tiene 24 y la 2 tiene 5; contador con el total y sin repetidos", async ({ page }) => {
    await page.goto("/tienda");
    const primera = await nombres(page);
    expect(primera).toHaveLength(TAMANO_PAGINA);
    expect(await contador(page)).toBe(`${TOTAL_VISIBLES} productos`);

    await page.goto("/tienda?pagina=2");
    const segunda = await nombres(page);
    expect(segunda).toHaveLength(TOTAL_VISIBLES - TAMANO_PAGINA);
    expect(await contador(page)).toBe(`${TOTAL_VISIBLES} productos`);

    const union = new Set([...primera, ...segunda]);
    expect(union.size).toBe(TOTAL_VISIBLES);
  });

  test("el orden es estable entre páginas con cada orden (sin repetidos ni faltantes)", async ({ page }) => {
    for (const orden of ["destacados", "precio-asc", "precio-desc", "nombre", "novedades"]) {
      await page.goto(`/tienda?orden=${orden}`);
      const primera = await nombres(page);
      await page.goto(`/tienda?orden=${orden}&pagina=2`);
      const segunda = await nombres(page);
      expect(new Set([...primera, ...segunda]).size, orden).toBe(TOTAL_VISIBLES);
    }
  });

  test("la página va en la URL y los enlaces conservan q, categoría y orden", async ({ page }) => {
    await page.goto("/tienda?orden=nombre");
    const paginacion = page.getByRole("navigation", { name: "Paginación" });
    await expect(paginacion).toBeVisible();
    const enlace = paginacion.getByRole("link", { name: "Ir a la página 2" });
    const href = (await enlace.getAttribute("href")) ?? "";
    expect(href).toContain("orden=nombre");
    expect(href).toContain("pagina=2");

    await enlace.click();
    await expect(page).toHaveURL(/pagina=2/);
    await expect(page).toHaveURL(/orden=nombre/);
    expect(await nombres(page)).toHaveLength(TOTAL_VISIBLES - TAMANO_PAGINA);
  });

  test("con una sola página no se muestra la paginación", async ({ page }) => {
    await page.goto("/tienda?q=rivadavia");
    await expect(page.getByRole("navigation", { name: "Paginación" })).toHaveCount(0);
  });

  test("enviar el formulario vuelve a la página 1", async ({ page }) => {
    await page.goto("/tienda?pagina=2");
    await page.getByRole("searchbox", { name: "Buscar productos" }).fill("cuaderno");
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(page).toHaveURL(/q=cuaderno/);
    expect(page.url()).not.toContain("pagina=");
  });

  test("página inválida muestra la 1 y mayor que la última muestra la última, sin error", async ({ page }) => {
    for (const invalida of ["abc", "0", "-1", "2.5", ""]) {
      const respuesta = await page.goto(`/tienda?pagina=${encodeURIComponent(invalida)}`);
      expect(respuesta?.status(), invalida).toBe(200);
      expect(await nombres(page), invalida).toHaveLength(TAMANO_PAGINA);
      await expect(page.getByRole("navigation", { name: "Paginación" }).locator('[aria-current="page"]')).toHaveText("1");
    }
    const respuesta = await page.goto("/tienda?pagina=99");
    expect(respuesta?.status()).toBe(200);
    expect(await nombres(page)).toHaveLength(TOTAL_VISIBLES - TAMANO_PAGINA);
    await expect(page.getByRole("navigation", { name: "Paginación" }).locator('[aria-current="page"]')).toHaveText("2");
  });

  test("Anterior en la primera y Siguiente en la última no son enlaces; la actual lleva aria-current", async ({ page }) => {
    await page.goto("/tienda");
    const paginacion = page.getByRole("navigation", { name: "Paginación" });
    await expect(paginacion.getByRole("link", { name: "Anterior" })).toHaveCount(0);
    await expect(paginacion.getByRole("link", { name: "Siguiente" })).toHaveCount(1);
    await expect(paginacion.locator('[aria-current="page"]')).toHaveText("1");

    await page.goto("/tienda?pagina=2");
    await expect(paginacion.getByRole("link", { name: "Siguiente" })).toHaveCount(0);
    await expect(paginacion.getByRole("link", { name: "Anterior" })).toHaveCount(1);
    await expect(paginacion.locator('[aria-current="page"]')).toHaveText("2");

    // Operable por teclado
    await paginacion.getByRole("link", { name: "Anterior" }).focus();
    await page.keyboard.press("Enter");
    await expect(page).not.toHaveURL(/pagina=2/);
    expect(await nombres(page)).toHaveLength(TAMANO_PAGINA);
  });
});
