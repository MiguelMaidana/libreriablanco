import { expect, test, type Page } from "@playwright/test";
import { formatearPrecio } from "../../utils/formato";
import { PRECIOS, PRODUCTOS, SETTINGS_EJEMPLO, TEXTOS_COMPRA, textoDeWhatsApp } from "./datos-ejemplo";
import { completarDatos, compradorPrueba, leerCarritoGuardado, lineaDe, NOMBRE_CAMPO_TRAMPA, sembrarCarrito } from "./helpers/pedidos";

// Proyecto "chromium": no escribe en la base. Cubre CA-01, CA-02, CA-03, CA-04 (sin enviar) y CA-18 (carrito y checkout).

const VIEWPORTS = [
  { nombre: "mobile 375 px", ancho: 375, alto: 812 },
  { nombre: "desktop 1280 px", ancho: 1280, alto: 800 },
] as const;

async function desborde(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

test.describe("CA-01 y CA-02 contador del carrito", () => {
  test("2 cuadernos + 1 lapicera = 3 unidades y nombre accesible con el total", async ({ page }) => {
    await sembrarCarrito(page, [
      await lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Rayado", cantidad: 2 }),
      await lineaDe(PRODUCTOS.bic.slug, { cantidad: 1 }),
    ]);
    await page.goto("/");
    await expect(page.getByTestId("contador-carrito")).toHaveText("3");
    await expect(page.getByRole("banner").getByRole("link", { name: "Carrito, 3 unidades" })).toBeVisible();
  });

  test("la misma variante agregada 2 y luego 3 veces queda en una línea con cantidad 5", async ({ page }) => {
    await page.goto(`/producto/${PRODUCTOS.rivadavia.slug}`);
    const agregar = page.getByRole("main").getByRole("button", { name: "Agregar al carrito", exact: true });
    await page.getByRole("button", { name: "Aumentar cantidad" }).click();
    await agregar.click();
    await expect(page.getByTestId("contador-carrito")).toHaveText("2");
    await page.getByRole("button", { name: "Aumentar cantidad" }).click();
    await expect(page.getByTestId("cantidad")).toHaveText("3");
    await agregar.click();
    await expect(page.getByTestId("contador-carrito")).toHaveText("5");

    await page.goto("/carrito");
    await expect(page.getByTestId("linea-carrito")).toHaveCount(1);
    await expect(page.getByTestId("linea-carrito").getByTestId("cantidad")).toHaveText("5");
  });

  test("una segunda pestaña del mismo contexto actualiza el contador (evento storage)", async ({ page, context }) => {
    await page.goto("/tienda?q=espiral");
    const segunda = await context.newPage();
    await segunda.goto("/contacto");
    await expect(segunda.getByRole("banner").getByRole("link", { name: "Carrito, vacío" })).toBeVisible();

    await page
      .locator("article")
      .filter({ hasText: PRODUCTOS.ledesmaEspiral.nombre })
      .getByRole("button", { name: `Agregar ${PRODUCTOS.ledesmaEspiral.nombre} al carrito` })
      .click();
    await expect(page.getByTestId("contador-carrito")).toHaveText("1");
    await expect(segunda.getByTestId("contador-carrito")).toHaveText("1");
  });
});

test.describe("CA-03 /carrito", () => {
  test("carrito vacío: mensaje y enlace a la tienda", async ({ page }) => {
    await page.goto("/carrito");
    await expect(page.getByTestId("carrito-vacio")).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: "Ir a la tienda" })).toHaveAttribute("href", "/tienda");
  });

  test("líneas, cantidades, subtotales, total, retiro, persistencia y eliminar", async ({ page }) => {
    await sembrarCarrito(page, [
      await lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Rayado", cantidad: 2 }),
      await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 }),
    ]);
    await page.goto("/carrito");

    const lineas = page.getByTestId("linea-carrito");
    await expect(lineas).toHaveCount(2);
    const rivadavia = lineas.filter({ hasText: PRODUCTOS.rivadavia.nombre });
    await expect(rivadavia).toContainText("Tipo: Rayado");
    await expect(rivadavia.getByTestId("precio-unitario")).toHaveText(formatearPrecio(PRECIOS.rivadavia));
    await expect(rivadavia.getByTestId("subtotal-linea")).toHaveText(formatearPrecio(PRECIOS.rivadavia * 2));
    await expect(page.getByTestId("total-carrito")).toHaveText(formatearPrecio(PRECIOS.rivadavia * 2 + PRECIOS.ledesmaEspiral));

    // Sin línea de envío; el retiro y la consulta de envío salen de la configuración.
    const resumen = page.getByRole("complementary", { name: "Resumen del carrito" });
    await expect(resumen).not.toContainText(/a calcular/i);
    await expect(resumen).toContainText("Retiro en el local.");
    const consulta = resumen.getByRole("link", { name: "Consultanos por WhatsApp" });
    expect(textoDeWhatsApp(await consulta.getAttribute("href"))).toBe(TEXTOS_COMPRA.plantillaEnvio);
    await expect(resumen.getByRole("link", { name: "Seguir comprando" })).toHaveAttribute("href", "/tienda");
    await expect(resumen.getByRole("link", { name: "Finalizar compra" })).toHaveAttribute("href", "/checkout");

    // Cantidad 1-99: los botones se deshabilitan en los extremos.
    const ledesma = lineas.filter({ hasText: PRODUCTOS.ledesmaEspiral.nombre });
    await expect(ledesma.getByRole("button", { name: /Disminuir cantidad/ })).toBeDisabled();
    await ledesma.getByRole("button", { name: /Aumentar cantidad/ }).click();
    await expect(ledesma.getByTestId("subtotal-linea")).toHaveText(formatearPrecio(PRECIOS.ledesmaEspiral * 2));
    await expect(page.getByTestId("contador-carrito")).toHaveText("4");

    // Persistencia en la recarga.
    await page.reload();
    await expect(page.getByTestId("linea-carrito")).toHaveCount(2);
    await expect(page.getByTestId("total-carrito")).toHaveText(formatearPrecio(PRECIOS.rivadavia * 2 + PRECIOS.ledesmaEspiral * 2));

    // Eliminar una línea.
    await page.getByRole("button", { name: /^Eliminar Cuaderno Rivadavia A4/ }).click();
    await expect(page.getByTestId("linea-carrito")).toHaveCount(1);
    await expect(page.getByTestId("total-carrito")).toHaveText(formatearPrecio(PRECIOS.ledesmaEspiral * 2));
    await page.getByRole("button", { name: /^Eliminar Cuaderno Ledesma/ }).click();
    await expect(page.getByTestId("carrito-vacio")).toBeVisible();
  });

  test("una línea corrupta guardada en localStorage se descarta sin romper la página", async ({ page }) => {
    const valida = await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 });
    await sembrarCarrito(page, [
      valida,
      { productoId: "no-es-uuid", cantidad: "abc" },
      "texto suelto",
      null,
      { ...valida, productoId: "otro", cantidad: 2.5 },
    ]);
    await page.goto("/carrito");
    await expect(page.getByTestId("linea-carrito")).toHaveCount(1);
    await expect(page.getByTestId("linea-carrito")).toContainText(PRODUCTOS.ledesmaEspiral.nombre);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tu carrito");
  });
});

test.describe("CA-04 /checkout (sin enviar)", () => {
  test("sin campo de dirección y con retiro, horarios, texto de retiro y consulta de envío", async ({ page }) => {
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 })]);
    await page.goto("/checkout");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Finalizar compra");

    await expect(page.getByLabel(/direcci[oó]n/i)).toHaveCount(0);
    const retiro = page.getByRole("region", { name: "Retiro en Sucursal Murguiondo" });
    await expect(retiro).toContainText(SETTINGS_EJEMPLO.address);
    await expect(retiro).toContainText(SETTINGS_EJEMPLO.openingHours);
    await expect(retiro).toContainText(TEXTOS_COMPRA.textoRetiro);
    await expect(retiro.getByRole("link", { name: "Consultanos por WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\//);
    await expect(page.getByRole("button", { name: "Confirmar pedido" })).toBeEnabled();
    // La factura viene plegada.
    await expect(page.locator("details").filter({ hasText: "¿Necesitás factura A?" })).not.toHaveAttribute("open", "");
  });

  test("datos inválidos: errores por campo en español, foco en el primero y sin llamar al servidor", async ({ page }) => {
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 })]);
    const accionesDeServidor: string[] = [];
    page.on("request", (peticion) => {
      if (peticion.method() === "POST" && peticion.headers()["next-action"]) accionesDeServidor.push(peticion.url());
    });
    await page.goto("/checkout");

    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Revisá los datos marcados" })).toBeVisible();
    await expect(page.locator("#nombre-error")).toHaveText(/Completá/);
    await expect(page.locator("#email-error")).toBeVisible();
    await expect(page.locator("#nombre")).toBeFocused();
    await expect(page.locator("#nombre")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#nombre")).toHaveAttribute("aria-describedby", /nombre-error/);

    await completarDatos(page, { ...compradorPrueba("invalido"), email: "esto-no-es-un-email" });
    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await expect(page.locator("#email-error")).toContainText("email válido");
    await expect(page.locator("#email")).toBeFocused();

    expect(accionesDeServidor).toEqual([]);
    expect(await leerCarritoGuardado(page)).toHaveLength(1);
  });

  test("con la factura abierta y sin número de documento no se confirma", async ({ page }) => {
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 })]);
    const accionesDeServidor: string[] = [];
    page.on("request", (peticion) => {
      if (peticion.method() === "POST" && peticion.headers()["next-action"]) accionesDeServidor.push(peticion.url());
    });
    await page.goto("/checkout");
    await completarDatos(page, compradorPrueba("factura"));
    await page.locator("summary", { hasText: "¿Necesitás factura A?" }).click();
    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await expect(page.locator("#numeroDocumento-error")).toBeVisible();
    await expect(page.locator("#numeroDocumento")).toBeFocused();
    expect(accionesDeServidor).toEqual([]);
  });
});

for (const viewport of VIEWPORTS) {
  test.describe(`CA-18 accesibilidad y responsive (${viewport.nombre})`, () => {
    test.use({ viewport: { width: viewport.ancho, height: viewport.alto } });

    test("/carrito y /checkout sin desborde horizontal", async ({ page }) => {
      await sembrarCarrito(page, [
        await lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Rayado", cantidad: 2 }),
        await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 3 }),
      ]);
      for (const ruta of ["/carrito", "/checkout"]) {
        await page.goto(ruta);
        await expect(page.getByTestId("contador-carrito")).toHaveText("5");
        expect(await desborde(page), ruta).toBeLessThanOrEqual(0);
      }
      await page.goto("/arrepentimiento");
      expect(await desborde(page), "/arrepentimiento").toBeLessThanOrEqual(0);
    });

    test("el checkout: todo campo visible tiene label y el campo trampa queda fuera de la accesibilidad", async ({ page }) => {
      await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 })]);
      await page.goto("/checkout");
      await page.locator("summary", { hasText: "¿Necesitás factura A?" }).click();
      await expect(page.getByLabel("CUIT")).toBeVisible();

      const sinLabel = await page.evaluate((trampa) => {
        const campos = Array.from(document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("form input, form select, form textarea"));
        return campos
          .filter((campo) => campo.getAttribute("name") !== trampa)
          .filter((campo) => campo.type !== "hidden" && campo.getClientRects().length > 0)
          .filter((campo) => (campo.labels?.length ?? 0) === 0)
          .map((campo) => campo.id || campo.name);
      }, NOMBRE_CAMPO_TRAMPA);
      expect(sinLabel).toEqual([]);

      const trampa = page.locator(`input[name="${NOMBRE_CAMPO_TRAMPA}"]`);
      await expect(trampa).toHaveAttribute("tabindex", "-1");
      await expect(trampa).toHaveAttribute("autocomplete", "off");
      await expect(trampa.locator("xpath=..")).toHaveAttribute("aria-hidden", "true");
      await expect(trampa.locator("xpath=..")).toHaveAttribute("inert", "");
      await expect(page.getByRole("textbox", { name: NOMBRE_CAMPO_TRAMPA })).toHaveCount(0);

      // Recorriendo con Tab nunca recibe el foco.
      await page.locator("#nombre").focus();
      for (let paso = 0; paso < 14; paso += 1) {
        await page.keyboard.press("Tab");
        const nombreEnFoco = await page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.name ?? "");
        expect(nombreEnFoco).not.toBe(NOMBRE_CAMPO_TRAMPA);
      }
    });
  });
}
