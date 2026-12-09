import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { formatearPrecio } from "../../utils/formato";
import { FORMATO_PEDIDO, PRODUCTOS, SETTINGS_EJEMPLO, TEXTOS_COMPRA, TRANSFERENCIA_EJEMPLO, textoDeWhatsApp } from "./datos-ejemplo";
import {
  abrirFactura,
  clientesDe,
  completarDatos,
  compradorPrueba,
  itemsDe,
  leerCarritoGuardado,
  limpiarDatosDePrueba,
  lineaDe,
  llenarCampoTrampa,
  modificar,
  pedidoPorToken,
  pedidosDe,
  restaurarSettings,
  sembrarCarrito,
  tokenDeUrl,
  type DatosComprador,
  type LineaSembrada,
} from "./helpers/pedidos";
import { exigirSupabaseLocal } from "./helpers/supabase-local";

// Proyecto "mutaciones": escribe pedidos, clientes y solicitudes en la base LOCAL, en serie, y limpia en `finally` / `afterAll`
// (los datos de prueba usan el dominio @e2e.example; los cambios en settings y productos se restauran).

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

test.beforeAll(async () => {
  exigirSupabaseLocal();
  await limpiarDatosDePrueba();
});

test.afterAll(async () => {
  await limpiarDatosDePrueba();
  await restaurarSettings();
});

type Fila = Record<string, unknown>;

async function abrirComprador(browser: Browser, lineas: ReadonlyArray<LineaSembrada>): Promise<{ contexto: BrowserContext; page: Page }> {
  const baseURL = test.info().project.use.baseURL;
  const contexto = await browser.newContext({ baseURL });
  const page = await contexto.newPage();
  await sembrarCarrito(page, lineas);
  return { contexto, page };
}

async function confirmar(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Confirmar pedido" }).click();
}

/** Compra completa con el formulario; devuelve el token del enlace de `/compra-exitosa`. */
async function comprar(page: Page, comprador: DatosComprador): Promise<string> {
  await page.goto("/checkout");
  await completarDatos(page, comprador);
  await confirmar(page);
  await page.waitForURL(/\/compra-exitosa\?token=/);
  return tokenDeUrl(page.url());
}

async function pedidoDe(token: string): Promise<Fila> {
  const pedido = await pedidoPorToken(token);
  expect(pedido, "pedido creado").toBeTruthy();
  return pedido as Fila;
}

test.describe("CA-05, CA-06 y CA-10 compra completa", () => {
  test("crea cliente, pedido e ítems con snapshots y muestra la confirmación sin datos personales", async ({ page }) => {
    const rivadavia = await lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Rayado", cantidad: 2 });
    const ledesma = await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 });
    const total = rivadavia.precio * 2 + ledesma.precio;
    const comprador = compradorPrueba("compra", { nombre: "Zoilo", apellido: "Quispe", telefono: "11 4444-9999" });
    await sembrarCarrito(page, [rivadavia, ledesma]);

    const token = await comprar(page, comprador);

    // Base de datos
    const pedido = await pedidoDe(token);
    expect(String(pedido.order_number)).toMatch(FORMATO_PEDIDO);
    expect(pedido.status).toBe("NEW");
    expect(pedido.payment_method).toBe("BANK_TRANSFER");
    expect(pedido.payment_confirmed_at).toBeNull();
    expect(Number(pedido.total)).toBe(total);
    expect(Number(pedido.subtotal)).toBe(total);
    expect(pedido.contact_first_name).toBe("Zoilo");
    expect(pedido.contact_last_name).toBe("Quispe");
    expect(pedido.contact_email).toBe(comprador.email);
    expect(pedido.contact_phone).toBe("11 4444-9999");
    expect(pedido.billing_document_type).toBeNull();
    expect(pedido.billing_document_number).toBeNull();

    const clientes = await clientesDe(comprador.email);
    expect(clientes).toHaveLength(1);
    expect(clientes[0].auth_user_id).toBeNull();
    expect(clientes[0].document_type).toBeNull();
    expect(clientes[0].tax_condition).toBeNull();
    expect(pedido.customer_id).toBe(clientes[0].id);

    const items = await itemsDe(String(pedido.id));
    expect(items).toHaveLength(2);
    const itemRivadavia = items.find((item) => item.product_name_snapshot === PRODUCTOS.rivadavia.nombre) as Fila;
    expect(itemRivadavia.sku_snapshot).toBe("EJ-CUA-001");
    expect(itemRivadavia.variant_attribute_snapshot).toBe("Tipo");
    expect(itemRivadavia.variant_value_snapshot).toBe("Rayado");
    expect(Number(itemRivadavia.unit_price)).toBe(rivadavia.precio);
    expect(itemRivadavia.quantity).toBe(2);
    expect(Number(itemRivadavia.subtotal)).toBe(rivadavia.precio * 2);
    expect(itemRivadavia.unit_cost_snapshot).toBeNull();
    const itemLedesma = items.find((item) => item.product_name_snapshot === PRODUCTOS.ledesmaEspiral.nombre) as Fila;
    expect(itemLedesma.variant_value_snapshot).toBeNull();
    expect(itemLedesma.quantity).toBe(1);

    // Confirmación
    const numero = String(pedido.order_number);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("¡Recibimos tu pedido!");
    await expect(page.getByTestId("numero-pedido")).toHaveText(numero);
    await expect(page.getByTestId("total-pedido")).toHaveText(formatearPrecio(total));

    const transferencia = page.getByTestId("datos-transferencia");
    await expect(transferencia).toContainText(TRANSFERENCIA_EJEMPLO.alias);
    await expect(transferencia).toContainText(TRANSFERENCIA_EJEMPLO.cbu);
    await expect(transferencia).toContainText(TRANSFERENCIA_EJEMPLO.holder);
    await expect(transferencia).toContainText(TRANSFERENCIA_EJEMPLO.bank);
    await expect(transferencia).toContainText(TRANSFERENCIA_EJEMPLO.instructions);

    const retiro = page.getByRole("region", { name: "Retiro en el local" });
    await expect(retiro).toContainText(SETTINGS_EJEMPLO.address);
    await expect(retiro).toContainText(SETTINGS_EJEMPLO.openingHours);
    await expect(retiro).toContainText(TEXTOS_COMPRA.textoRetiro);

    // CA-12: plantilla por defecto del comprobante y consulta de envío con el número de pedido.
    const comprobante = page.getByRole("link", { name: "Enviar comprobante por WhatsApp" });
    expect(textoDeWhatsApp(await comprobante.getAttribute("href"))).toBe(
      `Hola, hice el pedido ${numero} por ${formatearPrecio(total)}. Te envío el comprobante de la transferencia.`,
    );
    const envio = retiro.getByRole("link", { name: "Consultanos por WhatsApp" });
    expect(textoDeWhatsApp(await envio.getAttribute("href"))).toBe(`${TEXTOS_COMPRA.plantillaEnvio} (pedido ${numero})`);

    // R-A5: la página no contiene datos personales del comprador.
    const texto = await page.locator("body").innerText();
    for (const dato of ["Zoilo", "Quispe", comprador.email, "4444-9999"]) expect(texto).not.toContain(dato);
    await expect(page.locator('head meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator('head meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");

    // El carrito quedó vacío al confirmar.
    expect(await leerCarritoGuardado(page)).toEqual([]);
    await expect(page.getByRole("banner").getByRole("link", { name: "Carrito, vacío" })).toBeVisible();

    // CA-18: sin desborde horizontal en mobile y desktop.
    for (const ancho of [375, 1280]) {
      await page.setViewportSize({ width: ancho, height: 800 });
      const desborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(desborde, `ancho ${ancho}`).toBeLessThanOrEqual(0);
    }
  });

  test("reabrir el enlace sigue mostrando el pedido y no vacía un carrito nuevo", async ({ page }) => {
    const ledesma = await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 });
    await sembrarCarrito(page, [ledesma]);
    const token = await comprar(page, compradorPrueba("reabrir"));
    const numero = await page.getByTestId("numero-pedido").innerText();

    // Un carrito nuevo después de la compra.
    await page.goto("/tienda?q=espiral");
    await page
      .locator("article")
      .filter({ hasText: PRODUCTOS.ledesmaEspiral.nombre })
      .getByRole("button", { name: `Agregar ${PRODUCTOS.ledesmaEspiral.nombre} al carrito` })
      .click();
    await expect(page.getByTestId("contador-carrito")).toHaveText("1");

    await page.goto(`/compra-exitosa?token=${token}`);
    await expect(page.getByTestId("numero-pedido")).toHaveText(numero);
    await expect(page.getByTestId("contador-carrito")).toHaveText("1");
  });

  test("token ausente, con el número de pedido o inventado: estado amigable sin datos de ningún pedido", async ({ page }) => {
    for (const ruta of ["/compra-exitosa", "/compra-exitosa?token=LB-1001", "/compra-exitosa?token=00000000-0000-4000-8000-000000000000"]) {
      const respuesta = await page.goto(ruta);
      expect(respuesta?.status(), ruta).toBe(200);
      await expect(page.getByTestId("pedido-no-encontrado"), ruta).toBeVisible();
      await expect(page.getByRole("main").getByRole("link", { name: "Ir a la tienda" }), ruta).toHaveAttribute("href", "/tienda");
      await expect(page.getByTestId("numero-pedido"), ruta).toHaveCount(0);
      expect(await page.locator("main").innerText(), ruta).not.toMatch(/LB-\d+/);
    }
  });

  test("si la navegación a /compra-exitosa demora o falla, queda visible el enlace 'Abrir mi pedido'", async ({ page, browser }) => {
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 })]);
    const comprador = compradorPrueba("respaldo");
    await page.goto("/checkout");
    await completarDatos(page, comprador);

    // Se retienen las peticiones a /compra-exitosa: el estado "redirigiendo" queda a la vista.
    let liberar: () => void = () => undefined;
    const espera = new Promise<void>((resolver) => {
      liberar = resolver;
    });
    await page.route(/\/compra-exitosa/, async (ruta) => {
      await espera;
      await ruta.continue();
    });

    await confirmar(page);
    const enlace = page.getByRole("link", { name: "Abrir mi pedido" });
    await expect(enlace).toBeVisible();
    const href = String(await enlace.getAttribute("href"));
    expect(href).toMatch(/^\/compra-exitosa\?token=[0-9a-f-]{36}$/);
    expect(await leerCarritoGuardado(page)).toEqual([]);

    // El pedido existe y el enlace se puede abrir desde otro lado.
    const pedido = await pedidoDe(tokenDeUrl(`http://localhost${href}`));
    const otro = await abrirComprador(browser, []);
    try {
      await otro.page.goto(href);
      await expect(otro.page.getByTestId("numero-pedido")).toHaveText(String(pedido.order_number));
    } finally {
      await otro.contexto.close();
      liberar();
    }
    await expect(page.getByTestId("numero-pedido")).toHaveText(String(pedido.order_number));
  });
});

test.describe("CA-05 factura opcional", () => {
  test("con la factura abierta y un CUIT válido los datos quedan en el cliente y en la copia del pedido", async ({ page }) => {
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 })]);
    const comprador = compradorPrueba("factura");
    await page.goto("/checkout");
    await completarDatos(page, comprador);
    await abrirFactura(page);
    await page.getByLabel("Tipo de documento").selectOption("CUIT");
    await page.getByLabel("Número de documento").fill("20-12345678-9");
    await page.getByLabel("Condición fiscal").selectOption("MONOTRIBUTISTA");
    await page.getByLabel("Razón social").fill("Prueba E2E SRL");
    await confirmar(page);
    await page.waitForURL(/\/compra-exitosa\?token=/);

    const pedido = await pedidoDe(tokenDeUrl(page.url()));
    expect(pedido.billing_document_type).toBe("CUIT");
    expect(pedido.billing_document_number).toBe("20123456789");
    expect(pedido.billing_tax_condition).toBe("MONOTRIBUTISTA");
    expect(pedido.billing_business_name).toBe("Prueba E2E SRL");
    const cliente = (await clientesDe(comprador.email))[0];
    expect(cliente.document_type).toBe("CUIT");
    expect(cliente.document_number).toBe("20123456789");
    expect(cliente.tax_condition).toBe("MONOTRIBUTISTA");
    expect(cliente.business_name).toBe("Prueba E2E SRL");
  });

  test("con la factura abierta y sin número no se confirma ni se crea nada", async ({ page }) => {
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 })]);
    const comprador = compradorPrueba("sinnumero");
    await page.goto("/checkout");
    await completarDatos(page, comprador);
    await abrirFactura(page);
    await confirmar(page);
    await expect(page.locator("#numeroDocumento-error")).toBeVisible();
    await expect(page).toHaveURL(/\/checkout$/);
    expect(await pedidosDe(comprador.email)).toHaveLength(0);
  });
});

test.describe("CA-06 doble clic", () => {
  test("hacer doble clic en confirmar deja un solo pedido", async ({ page }) => {
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 })]);
    const comprador = compradorPrueba("doble");
    await page.goto("/checkout");
    await completarDatos(page, comprador);
    await page.getByRole("button", { name: "Confirmar pedido" }).dblclick();
    await page.waitForURL(/\/compra-exitosa\?token=/);
    expect(await pedidosDe(comprador.email)).toHaveLength(1);
  });
});

test.describe("CA-07 cambios al confirmar", () => {
  type Caso = {
    nombre: string;
    mensaje: RegExp;
    preparar: (objetivo: LineaSembrada) => Promise<void>;
    restaurar: (objetivo: LineaSembrada) => Promise<void>;
    objetivo: () => Promise<LineaSembrada>;
    precioNuevo?: number;
  };

  const slugObjetivo = PRODUCTOS.ledesmaEspiral.slug;
  const casos: Caso[] = [
    {
      nombre: "producto despublicado",
      mensaje: /ya no está disponible/,
      objetivo: () => lineaDe(slugObjetivo, { cantidad: 1 }),
      preparar: () => modificar(`products?slug=eq.${slugObjetivo}`, { is_published: false }),
      restaurar: () => modificar(`products?slug=eq.${slugObjetivo}`, { is_published: true }),
    },
    {
      nombre: "producto inactivo",
      mensaje: /ya no está disponible/,
      objetivo: () => lineaDe(slugObjetivo, { cantidad: 1 }),
      preparar: () => modificar(`products?slug=eq.${slugObjetivo}`, { is_active: false }),
      restaurar: () => modificar(`products?slug=eq.${slugObjetivo}`, { is_active: true }),
    },
    {
      nombre: "categoría inactiva",
      mensaje: /ya no está disponible/,
      objetivo: () => lineaDe(slugObjetivo, { cantidad: 1 }),
      preparar: () => modificar("categories?slug=eq.cuadernos", { is_active: false }),
      restaurar: () => modificar("categories?slug=eq.cuadernos", { is_active: true }),
    },
    {
      nombre: "variante elegida sin disponibilidad",
      mensaje: /ya no está disponible/,
      objetivo: () => lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Cuadriculado", cantidad: 1 }),
      preparar: (objetivo) => modificar(`product_variants?id=eq.${objetivo.varianteId}`, { is_available: false }),
      restaurar: (objetivo) => modificar(`product_variants?id=eq.${objetivo.varianteId}`, { is_available: true }),
    },
    {
      nombre: "precio cambiado",
      mensaje: /El precio de .+ cambió/,
      objetivo: () => lineaDe(slugObjetivo, { cantidad: 1 }),
      precioNuevo: 10500,
      preparar: () => modificar(`products?slug=eq.${slugObjetivo}`, { price: 10500 }),
      restaurar: () => modificar(`products?slug=eq.${slugObjetivo}`, { price: 9800 }),
    },
  ];

  for (const caso of casos) {
    test(`${caso.nombre}: no crea el pedido, actualiza el carrito y al reconfirmar crea con el total nuevo`, async ({ page }) => {
      const objetivo = await caso.objetivo();
      const estable = await lineaDe(PRODUCTOS.bic.slug, { cantidad: 1 });
      const comprador = compradorPrueba("cambio");
      if (caso.precioNuevo) await page.setViewportSize({ width: 360, height: 800 });
      await sembrarCarrito(page, [objetivo, estable]);
      await page.goto("/checkout");
      await completarDatos(page, comprador);

      try {
        await caso.preparar(objetivo);
        await confirmar(page);

        const aviso = page.getByRole("alert").filter({ hasText: "Actualizamos tu carrito" });
        await expect(aviso).toBeVisible();
        await expect(aviso).toContainText(caso.mensaje);
        expect(await pedidosDe(comprador.email)).toHaveLength(0);
        await expect(page).toHaveURL(/\/checkout$/);
        // Lo escrito en el formulario no se pierde.
        await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue(comprador.nombre);

        const esperado = caso.precioNuevo ? caso.precioNuevo + estable.precio : estable.precio;
        if (caso.precioNuevo) {
          const barra = page.locator("[data-mobile-action]");
          await expect(barra.getByTestId("total-checkout-mobile")).toHaveText(formatearPrecio(esperado));
          await expect(barra.getByRole("button", { name: "Confirmar pedido" })).toBeInViewport({ ratio: 1 });
          await expect(aviso).toBeInViewport({ ratio: 1 });
          const avisoCaja = await aviso.boundingBox();
          const barraCaja = await barra.boundingBox();
          expect(avisoCaja && barraCaja && avisoCaja.y + avisoCaja.height <= barraCaja.y).toBe(true);
        }
        const lineasEsperadas = caso.precioNuevo ? 2 : 1;
        const guardado = (await leerCarritoGuardado(page)) as LineaSembrada[];
        expect(guardado).toHaveLength(lineasEsperadas);
        await expect(page.getByTestId("total-resumen")).toHaveText(formatearPrecio(esperado));

        await confirmar(page);
        await page.waitForURL(/\/compra-exitosa\?token=/);
        const pedido = await pedidoDe(tokenDeUrl(page.url()));
        expect(Number(pedido.total)).toBe(esperado);
        const items = await itemsDe(String(pedido.id));
        expect(items).toHaveLength(lineasEsperadas);
        if (!caso.precioNuevo) expect(items[0].product_name_snapshot).toBe(PRODUCTOS.bic.nombre);
      } finally {
        await caso.restaurar(objetivo);
      }
    });
  }

  test("sin ítems restantes: carrito vacío con la explicación", async ({ page }) => {
    const objetivo = await lineaDe(slugObjetivo, { cantidad: 1 });
    const comprador = compradorPrueba("vacio");
    await sembrarCarrito(page, [objetivo]);
    await page.goto("/checkout");
    await completarDatos(page, comprador);
    try {
      await modificar(`products?slug=eq.${slugObjetivo}`, { is_published: false });
      await confirmar(page);
      await expect(page.getByRole("alert").filter({ hasText: "ya no está disponible" })).toBeVisible();
      await expect(page.getByTestId("carrito-vacio")).toBeVisible();
      expect(await pedidosDe(comprador.email)).toHaveLength(0);
    } finally {
      await modificar(`products?slug=eq.${slugObjetivo}`, { is_published: true });
    }
  });
});

test.describe("CA-08 y CA-09 cliente por email y número de pedido", () => {
  test("dos compras secuenciales con el mismo email dejan un cliente y dos pedidos con la copia de lo ingresado", async ({ browser }) => {
    const base = compradorPrueba("secuencial");
    const ledesma = await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 });

    const primera = await abrirComprador(browser, [ledesma]);
    const segunda = await abrirComprador(browser, [ledesma]);
    try {
      await comprar(primera.page, { ...base, nombre: "Primera", telefono: "11 1111-1111" });
      await comprar(segunda.page, { ...base, email: base.email.toUpperCase(), nombre: "Segunda", telefono: "11 2222-2222" });
    } finally {
      await primera.contexto.close();
      await segunda.contexto.close();
    }

    const clientes = await clientesDe(base.email);
    expect(clientes).toHaveLength(1);
    expect(clientes[0].first_name).toBe("Primera");
    expect(clientes[0].phone).toBe("11 1111-1111");

    const pedidos = await pedidosDe(base.email);
    expect(pedidos).toHaveLength(2);
    expect(pedidos.map((pedido) => pedido.contact_first_name)).toEqual(["Primera", "Segunda"]);
    expect(pedidos.map((pedido) => pedido.contact_phone)).toEqual(["11 1111-1111", "11 2222-2222"]);
    expect(pedidos[0].customer_id).toBe(pedidos[1].customer_id);
    expect(pedidos[0].order_number).not.toBe(pedidos[1].order_number);
  });

  test("dos compras simultáneas con el mismo email nuevo: un solo cliente, dos pedidos y ningún error", async ({ browser }) => {
    const base = compradorPrueba("simultaneo");
    const ledesma = await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 });
    const bic = await lineaDe(PRODUCTOS.bic.slug, { cantidad: 1 });

    const uno = await abrirComprador(browser, [ledesma]);
    const dos = await abrirComprador(browser, [bic]);
    try {
      for (const [pagina, email] of [
        [uno.page, base.email],
        [dos.page, base.email.toUpperCase()],
      ] as const) {
        await pagina.goto("/checkout");
        await completarDatos(pagina, { ...base, email });
      }
      await Promise.all([confirmar(uno.page), confirmar(dos.page)]);
      await Promise.all([uno.page.waitForURL(/\/compra-exitosa\?token=/), dos.page.waitForURL(/\/compra-exitosa\?token=/)]);
      // (Next.js agrega un `role="alert"` vacío para anunciar la ruta: se mira el texto del error, no el rol.)
      for (const pagina of [uno.page, dos.page]) {
        await expect(pagina.getByTestId("numero-pedido")).toBeVisible();
        await expect(pagina.getByText(TEXTOS_COMPRA.errorAmigable)).toHaveCount(0);
      }
    } finally {
      await uno.contexto.close();
      await dos.contexto.close();
    }

    expect(await clientesDe(base.email)).toHaveLength(1);
    const pedidos = await pedidosDe(base.email);
    expect(pedidos).toHaveLength(2);
    const numeros = pedidos.map((pedido) => String(pedido.order_number));
    expect(new Set(numeros).size).toBe(2);
    for (const numero of numeros) {
      const coincidencia = FORMATO_PEDIDO.exec(numero);
      expect(coincidencia, numero).not.toBeNull();
      expect(Number(coincidencia?.[1])).toBeGreaterThanOrEqual(1001);
    }
  });

  test("dos compras simultáneas de emails distintos reciben números distintos", async ({ browser }) => {
    const ledesma = await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 });
    const a = compradorPrueba("sim-a");
    const b = compradorPrueba("sim-b");
    const uno = await abrirComprador(browser, [ledesma]);
    const dos = await abrirComprador(browser, [ledesma]);
    try {
      await uno.page.goto("/checkout");
      await completarDatos(uno.page, a);
      await dos.page.goto("/checkout");
      await completarDatos(dos.page, b);
      await Promise.all([confirmar(uno.page), confirmar(dos.page)]);
      await Promise.all([uno.page.waitForURL(/\/compra-exitosa\?token=/), dos.page.waitForURL(/\/compra-exitosa\?token=/)]);
    } finally {
      await uno.contexto.close();
      await dos.contexto.close();
    }
    const numeroA = String((await pedidosDe(a.email))[0].order_number);
    const numeroB = String((await pedidosDe(b.email))[0].order_number);
    expect(numeroA).toMatch(FORMATO_PEDIDO);
    expect(numeroB).toMatch(FORMATO_PEDIDO);
    expect(numeroA).not.toBe(numeroB);
  });
});

test.describe("CA-11 y CA-12 datos de transferencia y textos configurables", () => {
  test("sin datos de transferencia avisa que se envían por WhatsApp; con algunos muestra solo esas filas", async ({ page }) => {
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 })]);
    const token = await comprar(page, compradorPrueba("transferencia"));
    try {
      await modificar("settings?id=eq.1", {
        transfer_alias: null,
        transfer_cbu: null,
        transfer_holder: null,
        transfer_bank: null,
        transfer_instructions: null,
      });
      await page.goto(`/compra-exitosa?token=${token}`);
      await expect(page.getByTestId("transferencia-por-whatsapp")).toHaveText(TEXTOS_COMPRA.transferenciaPorWhatsApp);
      await expect(page.getByTestId("datos-transferencia")).toHaveCount(0);

      await modificar("settings?id=eq.1", { transfer_alias: "solo.alias.prueba", transfer_holder: "Titular de prueba" });
      await page.goto(`/compra-exitosa?token=${token}`);
      const datos = page.getByTestId("datos-transferencia");
      await expect(datos.locator("dt")).toHaveCount(2);
      await expect(datos).toContainText("solo.alias.prueba");
      await expect(datos).toContainText("Titular de prueba");
    } finally {
      await restaurarSettings();
    }
  });

  test("cambiar las plantillas y el texto de retiro en settings cambia lo que se ve", async ({ page }) => {
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 })]);
    const token = await comprar(page, compradorPrueba("plantillas"));
    const numero = await page.getByTestId("numero-pedido").innerText();
    const total = await page.getByTestId("total-pedido").innerText();
    try {
      await modificar("settings?id=eq.1", {
        whatsapp_proof_template: "Comprobante del pedido {pedido} por {total} (prueba)",
        whatsapp_shipping_template: "Consulta de envío de prueba",
        pickup_text: "Texto de retiro de prueba",
      });
      await page.goto(`/compra-exitosa?token=${token}`);
      const comprobante = page.getByRole("link", { name: "Enviar comprobante por WhatsApp" });
      expect(textoDeWhatsApp(await comprobante.getAttribute("href"))).toBe(`Comprobante del pedido ${numero} por ${total} (prueba)`);
      const retiro = page.getByRole("region", { name: "Retiro en el local" });
      await expect(retiro).toContainText("Texto de retiro de prueba");
      const envio = retiro.getByRole("link", { name: "Consultanos por WhatsApp" });
      expect(textoDeWhatsApp(await envio.getAttribute("href"))).toBe(`Consulta de envío de prueba (pedido ${numero})`);
    } finally {
      await restaurarSettings();
    }
  });
});

test.describe("CA-13 WhatsApp sin configurar", () => {
  test("Finalizar compra deshabilitado y /checkout sin confirmar, con el mensaje y el contacto", async ({ page }) => {
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 })]);
    try {
      await modificar("settings?id=eq.1", { whatsapp_number: null });

      await page.goto("/carrito");
      await expect(page.getByRole("button", { name: "Finalizar compra" })).toBeDisabled();
      await expect(page.getByRole("link", { name: "Finalizar compra" })).toHaveCount(0);
      const resumen = page.getByRole("complementary", { name: "Resumen del carrito" });
      await expect(resumen).toContainText(TEXTOS_COMPRA.compraNoDisponible);
      await expect(resumen).toContainText(SETTINGS_EJEMPLO.phone);
      await expect(resumen).toContainText(SETTINGS_EJEMPLO.email);

      await page.goto("/checkout");
      await expect(page.getByRole("button", { name: "Confirmar pedido" })).toHaveCount(0);
      await expect(page.getByRole("main")).toContainText(TEXTOS_COMPRA.compraNoDisponible);
    } finally {
      await restaurarSettings();
    }
  });

  test("si el número se quita entre la carga y la confirmación, el servidor no crea el pedido", async ({ page }) => {
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 })]);
    const comprador = compradorPrueba("sinwa");
    await page.goto("/checkout");
    await completarDatos(page, comprador);
    try {
      await modificar("settings?id=eq.1", { whatsapp_number: null });
      await confirmar(page);
      await expect(page.getByRole("alert").filter({ hasText: TEXTOS_COMPRA.compraNoDisponible })).toBeVisible();
      await expect(page).toHaveURL(/\/checkout$/);
      expect(await pedidosDe(comprador.email)).toHaveLength(0);
    } finally {
      await restaurarSettings();
    }
  });
});

test.describe("R-A9 campo trampa y CA-18 teclado", () => {
  test("el campo trampa lleno por un script no crea pedido y no revela el motivo", async ({ page }) => {
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 })]);
    const comprador = compradorPrueba("bot");
    await page.goto("/checkout");
    await completarDatos(page, comprador);
    await llenarCampoTrampa(page, "soy un bot");
    await confirmar(page);
    await expect(page.getByRole("alert").filter({ hasText: TEXTOS_COMPRA.errorAmigable })).toBeVisible();
    await expect(page).toHaveURL(/\/checkout$/);
    expect(await page.locator("main").innerText()).not.toMatch(/trampa|spam|robot|soy un bot/i);
    expect(await pedidosDe(comprador.email)).toHaveLength(0);
    expect(await clientesDe(comprador.email)).toHaveLength(0);
  });

  test("el flujo del carrito a la confirmación se completa solo con el teclado", async ({ page }) => {
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 })]);
    const comprador = compradorPrueba("teclado");
    await page.goto("/carrito");

    const finalizar = page.getByRole("link", { name: "Finalizar compra" });
    await finalizar.focus();
    await expect(finalizar).toBeFocused();
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/checkout$/);

    await page.locator("#nombre").focus();
    await page.keyboard.type(comprador.nombre);
    await page.keyboard.press("Tab");
    await page.keyboard.type(comprador.apellido);
    await page.keyboard.press("Tab");
    await page.keyboard.type(comprador.email);
    await page.keyboard.press("Tab");
    await page.keyboard.type(comprador.telefono);

    const boton = page.getByRole("button", { name: "Confirmar pedido" });
    await boton.focus();
    await expect(boton).toBeFocused();
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/compra-exitosa\?token=/);
    expect(await pedidosDe(comprador.email)).toHaveLength(1);
  });
});
