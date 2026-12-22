import { expect, test } from "@playwright/test";
import { formatearPrecio } from "../../utils/formato";
import { PRODUCTOS, PRECIOS } from "./datos-ejemplo";
import { lineaDe, sembrarCarrito } from "./helpers/pedidos";

const PRODUCTOS_PRUEBA = [PRODUCTOS.rivadavia, PRODUCTOS.ledesmaEspiral, PRODUCTOS.bic, PRODUCTOS.resaltadores, PRODUCTOS.resma];

test.describe("experiencia mobile a 360 px", () => {
  test("navegación, rutas activas, Más y contador a 360 y 390 px", async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/");
    const nav = page.getByTestId("navegacion-inferior");
    await expect(nav).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();
    await expect(nav.getByRole("link", { name: "Inicio" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByTestId("revocacion-inicial")).toHaveAttribute("href", "/arrepentimiento");

    const rutas = [
      ["/", "Inicio"], ["/tienda", "Tienda"], [`/producto/${PRODUCTOS.rivadavia.slug}`, "Tienda"], ["/carrito", "Carrito"],
      ["/checkout", "Carrito"], ["/compra-exitosa", "Carrito"], ["/contacto", "Más"], ["/faq", "Más"],
      ["/arrepentimiento", "Más"], ["/ruta-que-no-existe", "Más"],
    ] as const;
    for (const [ruta, nombre] of rutas) {
      await page.goto(ruta);
      if (nombre === "Más") await expect(nav.getByRole("button", { name: "Más" })).toHaveAttribute("aria-current", "page");
      else await expect(nav.getByRole("link", { name: nombre, exact: true })).toHaveAttribute("aria-current", "page");
      await expect(nav).toBeVisible();
    }

    await page.goto("/");
    await page.getByRole("button", { name: "Más" }).click();
    const panel = page.getByRole("dialog", { name: "Más" });
    await expect(panel).toBeVisible();
    await expect(panel).toContainText("Contacto");
    await expect(panel).toContainText("Lunes a viernes");
    await expect(panel.getByRole("link", { name: "Instagram" })).toBeVisible();
    await expect(panel.getByRole("link", { name: "Botón de arrepentimiento" })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Cerrar" })).toBeVisible();
    await expect(panel).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(panel.getByRole("button", { name: "Cerrar" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(nav.getByRole("button", { name: "Más" })).toBeFocused();

    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.rivadavia.slug, { cantidad: 2 })]);
    await page.reload();
    await expect(nav.getByTestId("contador-nav")).toHaveText("2");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(nav).toBeVisible();
    await expect(nav.getByTestId("contador-nav")).toHaveText("2");
    for (const [ruta, nombre] of rutas) {
      await page.goto(ruta);
      await expect(nav.locator('[aria-current="page"]')).toHaveAttribute("aria-label", nombre);
      await expect(nav.getByTestId("contador-nav")).toHaveText("2");
    }
  });

  test("producto: precio y acción fijos, variante y cantidad operables", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`/producto/${PRODUCTOS.rivadavia.slug}`);
    const barra = page.locator("[data-mobile-action]");
    await expect(barra.getByTestId("precio-accion-mobile")).toContainText("8.500");
    await expect(barra.getByRole("button", { name: "Agregar al carrito" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Rayado", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Aumentar cantidad" }).click();
    await barra.getByRole("button", { name: "Agregar al carrito" }).click();
    await expect(page.getByTestId("contador-nav")).toHaveText("2");
    await page.getByRole("button", { name: "Liso", exact: true }).click();
    await expect(barra.getByRole("button", { name: "Agregar al carrito" })).toBeDisabled();
  });

  test("carrito con cinco líneas: total y acción visibles, filas compactas y enlace legal", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const lineas = await Promise.all(PRODUCTOS_PRUEBA.map((producto, indice) =>
      indice === 0 ? lineaDe(producto.slug, { variante: "Rayado" }) : lineaDe(producto.slug),
    ));
    await sembrarCarrito(page, lineas);
    await page.goto("/carrito");
    await expect(page.getByTestId("linea-carrito")).toHaveCount(5);
    await expect(page.getByTestId("total-carrito-mobile")).toBeVisible();
    await expect(page.locator("[data-mobile-action]").getByRole("link", { name: "Finalizar compra" })).toBeVisible();
    await expect(page.getByTestId("revocacion-inicial")).toHaveAttribute("href", "/arrepentimiento");
    for (const fila of await page.getByTestId("linea-carrito").all()) {
      await expect(fila).toContainText("PRECIO SIN IMPUESTOS NACIONALES");
      const caja = await fila.boundingBox();
      // Conservamos el límite original para la fila sin el nuevo detalle fiscal.
      const precio = fila.getByTestId("precio-unitario").locator("..");
      const altura = await precio.evaluate(el => el.getBoundingClientRect().height);
      expect(caja!.height - altura).toBeLessThanOrEqual(92);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    const lineaRivadavia = page.getByTestId("linea-carrito").filter({ hasText: PRODUCTOS.rivadavia.nombre });
    await expect(lineaRivadavia).toContainText("Rayado");
    await lineaRivadavia.getByRole("button", { name: "Aumentar cantidad" }).click();
    await expect(page.getByTestId("contador-nav")).toHaveText("6");
    const quitarRivadavia = lineaRivadavia.getByRole("button", { name: `Eliminar ${PRODUCTOS.rivadavia.nombre}, Tipo: Rayado` });
    const cajaQuitar = await quitarRivadavia.boundingBox();
    expect(cajaQuitar && cajaQuitar.width >= 44 && cajaQuitar.height >= 44).toBe(true);
    await quitarRivadavia.click();
    await expect(page.getByTestId("linea-carrito")).toHaveCount(4);
    await expect(page.getByTestId("contador-nav")).toHaveText("4");
  });

  test("checkout mantiene total y acción al editar; campo de 16 px y aviso visibles", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug)]);
    await page.goto("/checkout");
    const barra = page.locator("[data-mobile-action]");
    await expect(barra.getByTestId("total-checkout-mobile")).toContainText(formatearPrecio(PRECIOS.ledesmaEspiral));
    const accion = barra.getByRole("button", { name: "Confirmar pedido" });
    await expect(accion).toBeVisible();
    expect(await accion.evaluate((boton: HTMLButtonElement) => boton.form?.id)).toBe("checkout-form");
    await page.locator("#checkout-form").evaluate((formulario) => {
      formulario.dataset.enviosQa = "0";
      formulario.addEventListener("submit", () => {
        formulario.dataset.enviosQa = String(Number(formulario.dataset.enviosQa) + 1);
      });
    });
    const nav = page.getByTestId("navegacion-inferior");
    await expect(nav).toBeVisible();
    await page.getByLabel("Email").focus();
    await expect(accion).toBeVisible();
    // Ajuste teclado-tapa-campos-mobile: editando un campo se oculta la barra de accesos; total y botón siguen.
    await expect(page.locator("body")).toHaveAttribute("data-teclado", "abierto");
    await expect(nav).toBeHidden();
    await expect(barra.getByTestId("total-checkout-mobile")).toBeVisible();
    await expect.poll(async () => {
      const email = await page.locator("#email").boundingBox();
      const barraCaja = await barra.boundingBox();
      return Boolean(email && barraCaja && email.y + email.height <= barraCaja.y);
    }).toBe(true);
    await page.locator("#email").blur();
    await expect(nav).toBeVisible();
    await expect(page.locator("body")).not.toHaveAttribute("data-teclado", "abierto");

    // Campo que arranca debajo de la barra de acción (como lo deja iOS, justo sobre el teclado): se sube por encima.
    // 480 px simula el alto que queda visible con el teclado abierto.
    const alto = 480;
    await page.setViewportSize({ width: 360, height: alto });
    const campoInicial = await page.locator("#email").evaluate((campo, altoVista) => {
      window.scrollBy(0, campo.getBoundingClientRect().bottom - (altoVista - 20));
      const caja = campo.getBoundingClientRect();
      (campo as HTMLInputElement).focus({ preventScroll: true });
      return caja.bottom;
    }, alto);
    expect(campoInicial).toBeGreaterThan(alto - 100); // arranca dentro de la zona que ocupa la barra de acción
    await expect(page.locator("body")).toHaveAttribute("data-teclado", "abierto");
    await expect.poll(async () => {
      const campo = await page.locator("#email").boundingBox();
      const barraCaja = await barra.boundingBox();
      return Boolean(campo && barraCaja && campo.y >= 0 && campo.y + campo.height <= barraCaja.y);
    }).toBe(true);
    for (const elemento of [barra.getByTestId("total-checkout-mobile"), accion]) {
      const caja = await elemento.boundingBox();
      expect(caja && caja.y >= 0 && caja.y + caja.height <= alto).toBe(true);
    }
    await page.locator("#email").blur();
    await page.getByLabel("Email").focus();
    await expect(page.locator("#email")).toHaveCSS("font-size", "16px");
    await accion.click();
    await expect(page.locator("#checkout-form")).toHaveAttribute("data-envios-qa", "1");
    await expect(page.getByRole("alert").filter({ hasText: "Revisá los datos marcados" })).toBeVisible();
    await expect(barra.getByRole("button", { name: "Confirmar pedido" })).toBeVisible();
  });

  test("chips y orden aplican GET, conservan búsqueda y reinician página", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/tienda");
    await expect(page.getByTestId("contador")).toHaveText("29 productos");
    const buscador = await page.getByRole("searchbox", { name: "Buscar productos" }).boundingBox();
    const chips = await page.getByRole("navigation", { name: "Filtrar por categoría" }).boundingBox();
    const contador = await page.getByTestId("contador").boundingBox();
    const orden = await page.getByLabel("Ordenar productos").boundingBox();
    expect(buscador && chips && contador && orden && buscador.y < chips.y && chips.y < contador.y).toBe(true);
    // Misma fila: se comparan los centros verticales (el selector es más alto que el texto del contador).
    expect(contador && orden && Math.abs(contador.y + contador.height / 2 - (orden.y + orden.height / 2)) < 4).toBe(true);

    await page.goto("/tienda?q=cuaderno&pagina=2");
    await page.getByRole("link", { name: "Escritura" }).click();
    await expect(page).toHaveURL(/q=cuaderno/);
    await expect(page).toHaveURL(/categoria=escritura/);
    await expect(page).not.toHaveURL(/pagina=/);
    await page.getByLabel("Ordenar productos").selectOption("nombre");
    await expect(page).toHaveURL(/orden=nombre/);
    await expect(page).toHaveURL(/q=cuaderno/);
    await expect(page).toHaveURL(/categoria=escritura/);
  });

  test("manifest e íconos sirven; viewport de 320 px sin overflow y objetivos táctiles ≥44 px", async ({ page, request }) => {
    const response = await request.get("/manifest.webmanifest");
    expect(response.ok()).toBe(true);
    const manifest = await response.json();
    expect(manifest.name).toBe("Librería Blanco");
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toBe("#dc2828");
    expect(manifest.background_color).toBe("#fcfcfc");
    expect(manifest.start_url).toBe("/");
    expect(manifest.icons).toEqual(expect.arrayContaining([
      expect.objectContaining({ src: "/icon-192.png", sizes: "192x192" }),
      expect.objectContaining({ src: "/icon-512.png", sizes: "512x512" }),
    ]));
    for (const [ruta, lado] of [["/icon-192.png", 192], ["/icon-512.png", 512], ["/apple-touch-icon.png", 180]] as const) {
      const icono = await request.get(ruta);
      expect(icono.ok(), ruta).toBe(true);
      expect(icono.headers()["content-type"]).toContain("image/png");
      const datos = await icono.body();
      expect(datos.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      expect(datos.subarray(12, 16).toString()).toBe("IHDR");
      expect([datos.readUInt32BE(16), datos.readUInt32BE(20)]).toEqual([lado, lado]);
    }
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("/");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", /\/manifest.webmanifest/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    const objetivosNav = await page.getByTestId("navegacion-inferior").locator("a,button").all();
    const nombresNav: string[] = [];
    for (const objetivo of objetivosNav) {
      const caja = await objetivo.boundingBox();
      expect(caja && caja.width >= 44 && caja.height >= 44).toBe(true);
      nombresNav.push((await objetivo.getAttribute("aria-label")) ?? "");
      await expect(objetivo).toHaveText("");
    }
    expect(nombresNav).toEqual(["Inicio", "Tienda", "Carrito", "WhatsApp", "Más"]);
    const anchos = await page.getByTestId("navegacion-inferior").locator("a,button").evaluateAll((elementos) => elementos.map((elemento) => elemento.getBoundingClientRect().width));
    expect(Math.max(...anchos) - Math.min(...anchos)).toBeLessThanOrEqual(1);
    await expect(page.getByTestId("indicador-nav-activo")).toBeVisible();
    await expect(page.getByTestId("navegacion-inferior").getByRole("link", { name: "Inicio" })).toHaveCSS("color", "rgb(220, 40, 40)");
  });
});

test("admin queda fuera de la navegación y la instalación públicas", async ({ page }) => {
  await page.goto("/admin/login");
  await expect(page.getByTestId("navegacion-inferior")).toHaveCount(0);
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
});

test("Mercado Pago habilitado cambia la única acción y mantiene el total", async ({ page }) => {
  test.skip(process.env.E2E_MP_UI !== "1", "Requiere configuración local de Mercado Pago de prueba.");
  await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug)]);
  await page.goto("/checkout");
  await page.getByRole("radio", { name: /Mercado Pago/ }).check();
  const accion = page.getByRole("button", { name: "Pagar con Mercado Pago", exact: true });
  await expect(accion).toHaveCount(1);
  await expect(accion).toBeInViewport({ ratio: 1 });
  expect(await accion.evaluate((boton: HTMLButtonElement) => boton.form?.id)).toBe("checkout-form");
  await expect(page.getByTestId("total-checkout-mobile")).toContainText(formatearPrecio(PRECIOS.ledesmaEspiral));
});

test("corte a 768 px y una sola acción accesible por pantalla de compra", async ({ page }) => {
  test.setTimeout(120_000);
  await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug)]);
  const nav = page.getByTestId("navegacion-inferior");
  for (const width of [767, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/tienda");
    const elementosMobile = [nav, page.getByRole("navigation", { name: "Filtrar por categoría" })];
    await expect(page.getByRole("contentinfo")).toBeVisible();
    const elementosEscritorio = [page.getByRole("navigation", { name: "Principal", exact: true }), page.getByTestId("whatsapp-flotante"), page.locator("details").filter({ hasText: "Aplicar" })];
    for (const elemento of width < 768 ? elementosMobile : elementosEscritorio) await expect(elemento).toBeVisible();
    for (const elemento of width < 768 ? elementosEscritorio : elementosMobile) await expect(elemento).toBeHidden();

    for (const [ruta, rol, nombre] of [
      [`/producto/${PRODUCTOS.rivadavia.slug}`, "button", "Agregar al carrito"],
      ["/carrito", "link", "Finalizar compra"],
      ["/checkout", "button", "Confirmar pedido"],
    ] as const) {
      await page.goto(ruta);
      const accion = page.getByRole(rol, { name: nombre, exact: true });
      await expect(accion).toHaveCount(1);
      if (width < 768) {
        await expect(accion).toBeInViewport({ ratio: 1 });
        const caja = await accion.boundingBox();
        expect(caja && caja.width >= 44 && caja.height >= 44).toBe(true);
      }
    }
  }
});

test("barras fijas dejan el contenido final libre a 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug)]);
  for (const [ruta, objetivo] of [["/", "Botón de arrepentimiento"], ["/carrito", "Botón de arrepentimiento"], ["/checkout", "total-resumen"]] as const) {
    await page.goto(ruta);
    const destino = objetivo === "total-resumen" ? page.getByTestId(objetivo) : page.getByRole(ruta === "/" ? "contentinfo" : "main").getByRole("link", { name: objetivo });
    await expect(destino).toBeVisible();
    await destino.evaluate(el => el.scrollIntoView({ block: "start", behavior: "instant" }));
    await expect(destino).toBeInViewport();
    const barra = ruta === "/" ? page.getByTestId("navegacion-inferior") : page.locator("[data-mobile-action]");
    const destinoCaja = await destino.boundingBox();
    const barraCaja = await barra.boundingBox();
    expect(destinoCaja && barraCaja && destinoCaja.y + destinoCaja.height <= barraCaja.y + 1, ruta).toBe(true);
    // El último contenido ahora es el pie legal. Comprobar también el final real del documento.
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
    const final = page.getByRole("contentinfo").getByRole("link", { name: /Dirección General de Defensa/ });
    await expect(final).toBeInViewport({ ratio: 1 });
    const finalCaja = await final.boundingBox();
    expect(finalCaja && barraCaja && finalCaja.y + finalCaja.height <= barraCaja.y + 1, ruta).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});

test("carrito vacío conserva el enlace de arrepentimiento y omite finalizar compra", async ({ page }) => {
  await page.goto("/carrito");
  await expect(page.getByTestId("carrito-vacio")).toBeVisible();
  await expect(page.getByRole("link", { name: "Finalizar compra" })).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("link", { name: "Botón de arrepentimiento" })).toBeVisible();
});

test("los campos de tienda usan 16 px en todo el rango mobile", async ({ page }) => {
  await page.goto("/tienda");
  for (const width of [360, 767]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.getByRole("searchbox", { name: "Buscar productos" })).toHaveCSS("font-size", "16px");
    await expect(page.getByLabel("Ordenar productos")).toHaveCSS("font-size", "16px");
  }
});

test("búsqueda sin JavaScript con categoría desconocida", async ({ browser, baseURL }) => {
  const pagina = await browser.newPage({ baseURL, javaScriptEnabled: false, viewport: { width: 360, height: 800 } });
  try {
    await pagina.goto("/tienda?categoria=no-existe");
    await expect(pagina.getByRole("link", { name: "Todas", exact: true })).toHaveAttribute("aria-current", "page");
    await pagina.getByRole("searchbox", { name: "Buscar productos", exact: true }).fill("cuaderno");
    await pagina.getByRole("search", { name: "Buscar productos" }).getByRole("button", { name: "Buscar" }).click();
    await expect(pagina).toHaveURL(/q=cuaderno/);
    await expect(pagina.getByTestId("contador")).toContainText(/productos?/);
  } finally {
    await pagina.close();
  }
});
