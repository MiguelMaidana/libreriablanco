import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { crearAdminConPermisosE2e, limpiarAdminsE2e, loginAdminE2e, type AdminE2e } from "./helpers/admin";
import { compradorPrueba, completarDatos, limpiarDatosDePrueba, lineaDe, modificar, pedidoPorToken, sembrarCarrito, tokenDeUrl } from "./helpers/pedidos";
import { exigirSupabaseLocal, rest } from "./helpers/supabase-local";
import { PRODUCTOS } from "./datos-ejemplo";

// Este spec escribe `settings.id = 1`: corre en serie (proyecto de mutaciones) y solo con servidor propio, para no
// apuntar por error a un servidor ya levantado contra una base con datos de la revisión manual.
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const ID = randomBytes(3).toString("hex");
const SANDBOX_ESPERADO = "allow-scripts allow-same-origin";
const FRASE_PRIVACIDAD = "Google Maps recibe datos de conexión del visitante";

// Columnas que este spec lee, cambia o puede cambiar (vía admin): se capturan antes y se restauran en `finally`.
const COLUMNAS = [
  "version", "store_name", "branch_name", "address", "phone", "email", "opening_hours", "facebook_url", "instagram_url", "whatsapp_number",
  "chilavert_branch_name", "chilavert_address", "chilavert_phone", "chilavert_opening_hours", "chilavert_whatsapp_number",
  "murguiondo_maps_url", "chilavert_maps_url",
] as const;
type Columna = (typeof COLUMNAS)[number];
type Valores = Record<Columna, string | number | null>;

const MURGUIONDO = {
  branch_name: `Murguiondo ${ID} (ejemplo)`,
  address: `Calle Murguiondo 100 ${ID} (ejemplo)`,
  phone: "011 4444-0100 (ejemplo)",
  opening_hours: "Lunes a viernes de 9 a 18 (ejemplo)",
  whatsapp_number: "541144440100",
  murguiondo_maps_url: null,
};
const CHILAVERT = {
  chilavert_branch_name: `Chilavert ${ID} (ejemplo)`,
  chilavert_address: `Calle Chilavert 200 ${ID} (ejemplo)`,
  chilavert_phone: "011 5555-0200 (ejemplo)",
  chilavert_opening_hours: "Sábados de 9 a 13 (ejemplo)",
  chilavert_whatsapp_number: "541155550200",
  chilavert_maps_url: null,
};
const SIN_CHILAVERT = {
  chilavert_branch_name: null, chilavert_address: null, chilavert_phone: null, chilavert_opening_hours: null,
  chilavert_whatsapp_number: null, chilavert_maps_url: null,
};
const MANUAL_MURGUIONDO = "https://www.google.com/maps/place/ejemplo-murguiondo";

let previos: Valores;
let editor: AdminE2e;

async function leerSettings(): Promise<Valores> {
  const respuesta = await rest("servicio", "GET", `settings?select=${COLUMNAS.join(",")}&id=eq.1`);
  expect(respuesta.status, "leer settings").toBe(200);
  const fila = Array.isArray(respuesta.json) ? (respuesta.json[0] as Valores | undefined) : undefined;
  expect(fila, "fila única de settings").toBeTruthy();
  return fila as Valores;
}

/** Carga un estado conocido: Murguiondo y Chilavert completas salvo lo que se cambie. */
async function fijar(cambios: Partial<Valores> = {}): Promise<void> {
  await modificar("settings?id=eq.1", { ...MURGUIONDO, ...CHILAVERT, ...cambios });
}

/** Restaura solo las columnas que difieren del estado previo y verifica cada lectura. */
async function restaurarPrevios(): Promise<void> {
  const actuales = await leerSettings();
  const cambiadas = COLUMNAS.filter((columna) => actuales[columna] !== previos[columna]);
  if (cambiadas.length) {
    await modificar("settings?id=eq.1", Object.fromEntries(cambiadas.map((columna) => [columna, previos[columna]])));
  }
  const despues = await leerSettings();
  for (const columna of COLUMNAS) expect(despues[columna], `restaurar ${columna}`).toBe(previos[columna]);
}

/** Los mapas de Google no se piden a la red real: se responde una página fija para verificar el marco aislado. */
async function simularMapas(page: Page): Promise<void> {
  await page.route("https://www.google.com/**", (ruta) =>
    ruta.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><html><body>Mapa (ejemplo)</body></html>" }));
}

const principal = (page: Page) => page.getByRole("main");
const bloque = (page: Page, nombre: string) => page.getByRole("region", { name: nombre, exact: true });

async function sinScrollHorizontal(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
}

test.beforeAll(async () => {
  exigirSupabaseLocal();
  if (process.env.E2E_FRESH_SERVER !== "1") {
    throw new Error("sucursales-informativas modifica settings: ejecutalo con servidor propio (E2E_FRESH_SERVER=1) y una base local de pruebas.");
  }
  previos = await leerSettings();
  editor = await crearAdminConPermisosE2e("sucursales-editor", [{ module: "SETTINGS", action: "VIEW" }, { module: "SETTINGS", action: "EDIT" }]);
});

test.afterAll(async () => {
  try {
    await restaurarPrevios();
  } finally {
    await limpiarAdminsE2e();
  }
});

test.beforeEach(async ({ page }) => {
  await simularMapas(page);
});

test.describe("contacto con dos sucursales", () => {
  test("contacto escritorio: dos encabezados, Murguiondo primero y marcada como central", async ({ page }) => {
    await fijar();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/contacto");
    const titulos = principal(page).getByRole("heading", { level: 2 });
    await expect(titulos).toHaveText([MURGUIONDO.branch_name, CHILAVERT.chilavert_branch_name]);
    await expect(bloque(page, MURGUIONDO.branch_name)).toContainText("sucursal central · retiro de pedidos online");
    await expect(bloque(page, CHILAVERT.chilavert_branch_name)).not.toContainText("sucursal central");
  });

  test("contacto móvil: dos bloques legibles, mismo orden y sin scroll horizontal", async ({ page }) => {
    await fijar();
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/contacto");
    await expect(principal(page).getByRole("heading", { level: 2 })).toHaveText([MURGUIONDO.branch_name, CHILAVERT.chilavert_branch_name]);
    await expect(bloque(page, MURGUIONDO.branch_name)).toBeVisible();
    await expect(bloque(page, CHILAVERT.chilavert_branch_name)).toBeVisible();
    expect(await sinScrollHorizontal(page)).toBe(true);
  });

  test("datos por local: cada bloque muestra sus propios datos", async ({ page }) => {
    await fijar();
    await page.goto("/contacto");
    const murguiondo = bloque(page, MURGUIONDO.branch_name);
    await expect(murguiondo).toContainText(MURGUIONDO.address);
    await expect(murguiondo).toContainText(MURGUIONDO.opening_hours);
    await expect(murguiondo.getByRole("link", { name: MURGUIONDO.phone })).toHaveAttribute("href", /^tel:/);
    await expect(murguiondo.getByRole("link", { name: `+${MURGUIONDO.whatsapp_number}` })).toHaveAttribute("href", new RegExp(`^https://wa\\.me/${MURGUIONDO.whatsapp_number}\\?text=`));
    await expect(murguiondo).not.toContainText("Chilavert");

    const chilavert = bloque(page, CHILAVERT.chilavert_branch_name);
    await expect(chilavert).toContainText(CHILAVERT.chilavert_address);
    await expect(chilavert).toContainText(CHILAVERT.chilavert_opening_hours);
    await expect(chilavert.getByRole("link", { name: CHILAVERT.chilavert_phone })).toHaveAttribute("href", /^tel:/);
    await expect(chilavert.getByRole("link", { name: `+${CHILAVERT.chilavert_whatsapp_number}` })).toHaveAttribute("href", new RegExp(`^https://wa\\.me/${CHILAVERT.chilavert_whatsapp_number}\\?text=`));
    await expect(chilavert).not.toContainText(MURGUIONDO.address);
  });

  test("Chilavert vacía: sin bloque en contacto ni entrada en el pie", async ({ page }) => {
    await fijar(SIN_CHILAVERT);
    await page.goto("/contacto");
    await expect(principal(page).getByRole("heading", { level: 2 })).toHaveText([MURGUIONDO.branch_name]);
    await expect(page.locator("[data-sucursal='sucursal-chilavert']")).toHaveCount(0);
    await expect(page.getByRole("contentinfo")).not.toContainText("Chilavert");
    await expect(page.getByRole("contentinfo")).toContainText(MURGUIONDO.address);
  });

  test("Chilavert parcial: falta el nombre o falta la dirección, se omite en contacto y en el pie", async ({ page }) => {
    for (const faltante of ["chilavert_branch_name", "chilavert_address"] as const) {
      await fijar({ [faltante]: null });
      await page.goto("/contacto");
      await expect(principal(page).getByRole("heading", { level: 2 }), `sin ${faltante}`).toHaveText([MURGUIONDO.branch_name]);
      const pie = page.getByRole("contentinfo");
      await expect(pie).not.toContainText(CHILAVERT.chilavert_address);
      await expect(pie).not.toContainText(CHILAVERT.chilavert_branch_name);
      await expect(pie).toContainText(MURGUIONDO.address);
    }
  });

  test("contacto opcional: sin teléfono, horarios ni WhatsApp no hay renglones vacíos", async ({ page }) => {
    await fijar({ chilavert_phone: null, chilavert_opening_hours: null, chilavert_whatsapp_number: null });
    await page.goto("/contacto");
    const chilavert = bloque(page, CHILAVERT.chilavert_branch_name);
    await expect(chilavert.locator("dt")).toHaveText(["Dirección"]);
    await expect(chilavert.locator("dd")).toHaveCount(1);
    await expect(chilavert.locator("iframe")).toHaveCount(1);
    await expect(chilavert.getByRole("link", { name: /Cómo llegar/ })).toBeVisible();
    await expect(chilavert).not.toContainText("Teléfono");
    await expect(chilavert).not.toContainText("Horarios");
    await expect(chilavert).not.toContainText("WhatsApp");
  });

  test("direcciones en pie: ambas, Murguiondo como central y Chilavert sin marca de retiro", async ({ page }) => {
    await fijar();
    await page.goto("/contacto");
    const pie = page.getByRole("contentinfo");
    const murguiondo = pie.locator("li", { hasText: MURGUIONDO.address });
    const chilavert = pie.locator("li", { hasText: CHILAVERT.chilavert_address });
    await expect(murguiondo).toHaveCount(1);
    await expect(chilavert).toHaveCount(1);
    await expect(murguiondo).toContainText("sucursal central");
    await expect(chilavert).not.toContainText(/central|retiro/i);
  });

  test("privacidad de Maps: informa que Google recibe datos de conexión", async ({ page }) => {
    await page.goto("/privacidad");
    await expect(principal(page)).toContainText(FRASE_PRIVACIDAD);
  });
});

test.describe("mapas y Cómo llegar", () => {
  test("mapas de ambos locales: iframe aislado sin clave y enlace manual solo en Cómo llegar", async ({ page }) => {
    await fijar({ murguiondo_maps_url: MANUAL_MURGUIONDO });
    await page.goto("/contacto");
    const esperado: Array<{ nombre: string; direccion: string; manual: string | null }> = [
      { nombre: MURGUIONDO.branch_name, direccion: MURGUIONDO.address, manual: MANUAL_MURGUIONDO },
      { nombre: CHILAVERT.chilavert_branch_name, direccion: CHILAVERT.chilavert_address, manual: null },
    ];
    await expect(principal(page).locator("iframe")).toHaveCount(2);
    for (const { nombre, direccion, manual } of esperado) {
      const seccion = bloque(page, nombre);
      const mapa = seccion.locator("iframe");
      await expect(mapa).toHaveAttribute("title", `Mapa de ${nombre}`);
      await expect(mapa).toHaveAttribute("loading", "lazy");
      await expect(mapa).toHaveAttribute("sandbox", SANDBOX_ESPERADO);
      await expect(mapa).toHaveAttribute("referrerpolicy", "no-referrer");
      const src = (await mapa.getAttribute("src")) ?? "";
      expect(src).toBe(`https://www.google.com/maps?q=${encodeURIComponent(direccion)}&output=embed`);
      expect(src).not.toMatch(/[?&]key=/i);
      expect(src).not.toContain("ejemplo-murguiondo");

      const enlace = seccion.getByRole("link", { name: /^Cómo llegar/ });
      await expect(enlace).toHaveAttribute("target", "_blank");
      await expect(enlace).toHaveAttribute("rel", "noopener noreferrer");
      await expect(enlace).toHaveAttribute(
        "href",
        manual ?? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(direccion)}`,
      );
    }
  });

  test("enlace manual inválido guardado: se revalida al renderizar y cae a las indicaciones por dirección", async ({ page }) => {
    // Escritura directa, saltando la validación del formulario, solo en esta base local de pruebas: el CHECK de la
    // columna ya lo rechaza, así que se comprueba además que la base no admite el valor.
    const rechazo = await rest("servicio", "PATCH", "settings?id=eq.1", { murguiondo_maps_url: "https://sitio-ajeno.example/maps/place/x" });
    expect(rechazo.status).toBeGreaterThanOrEqual(400);
    await fijar();
    await page.goto("/contacto");
    await expect(bloque(page, MURGUIONDO.branch_name).getByRole("link", { name: /^Cómo llegar/ })).toHaveAttribute(
      "href",
      `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(MURGUIONDO.address)}`,
    );
  });

  test("Murguiondo sin dirección: sin iframe ni Cómo llegar, aun con enlace manual", async ({ page }) => {
    await fijar({ address: null, murguiondo_maps_url: MANUAL_MURGUIONDO });
    await page.goto("/contacto");
    const murguiondo = bloque(page, MURGUIONDO.branch_name);
    await expect(murguiondo).toBeVisible();
    await expect(murguiondo.locator("iframe")).toHaveCount(0);
    await expect(murguiondo.getByRole("link", { name: /Cómo llegar/ })).toHaveCount(0);
    await expect(bloque(page, CHILAVERT.chilavert_branch_name).locator("iframe")).toHaveCount(1);
  });

  test("enlace disponible sin carga del iframe: Cómo llegar sigue usable", async ({ page }) => {
    await fijar();
    await page.unroute("https://www.google.com/**");
    await page.route("https://www.google.com/**", (ruta) => ruta.abort("failed"));
    await page.goto("/contacto");
    for (const nombre of [MURGUIONDO.branch_name, CHILAVERT.chilavert_branch_name]) {
      const enlace = bloque(page, nombre).getByRole("link", { name: /^Cómo llegar/ });
      await expect(enlace).toBeVisible();
      await expect(enlace).toHaveAttribute("href", /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=/);
    }
  });

  test("recarga conserva enlaces", async ({ page }) => {
    await fijar({ murguiondo_maps_url: MANUAL_MURGUIONDO });
    await page.goto("/contacto");
    const leer = async () =>
      Promise.all([MURGUIONDO.branch_name, CHILAVERT.chilavert_branch_name].map(async (nombre) => ({
        enlace: await bloque(page, nombre).getByRole("link", { name: /^Cómo llegar/ }).getAttribute("href"),
        mapa: await bloque(page, nombre).locator("iframe").getAttribute("src"),
      })));
    const antes = await leer();
    await page.reload();
    expect(await leer()).toEqual(antes);
  });

  for (const ancho of [360, 1440]) {
    test(`accesibilidad de bloques a ${ancho} px: títulos, enlaces por nombre, foco visible e iframe con título`, async ({ page }) => {
      await fijar();
      await page.setViewportSize({ width: ancho, height: 900 });
      await page.goto("/contacto");
      for (const nombre of [MURGUIONDO.branch_name, CHILAVERT.chilavert_branch_name]) {
        await expect(principal(page).getByRole("heading", { level: 2, name: nombre })).toBeVisible();
        const seccion = bloque(page, nombre);
        await expect(seccion.locator("iframe")).toHaveAttribute("title", `Mapa de ${nombre}`);
        const enlace = seccion.getByRole("link", { name: `Cómo llegar a ${nombre} (se abre en una pestaña nueva)` });
        await enlace.scrollIntoViewIfNeeded();
        await page.keyboard.press("Tab"); // inicia la navegación por teclado
        await enlace.focus();
        await expect(enlace).toBeFocused();
        const contorno = await enlace.evaluate((nodo) => {
          const estilo = getComputedStyle(nodo);
          return { estilo: estilo.outlineStyle, ancho: Number.parseFloat(estilo.outlineWidth), sombra: estilo.boxShadow };
        });
        expect(contorno.estilo !== "none" && contorno.ancho > 0 || contorno.sombra !== "none", "foco visible").toBe(true);
      }
      expect(await sinScrollHorizontal(page)).toBe(true);
    });
  }
});

test.describe("administración", () => {
  test("editar Chilavert: guarda con la versión vigente, aumenta una vez y se ve en /contacto", async ({ page }) => {
    await fijar(SIN_CHILAVERT);
    const antes = await leerSettings();
    await loginAdminE2e(page, editor);
    await page.goto("/admin/configuracion");
    const formulario = page.getByRole("form", { name: "Contacto y sucursal" });
    await formulario.locator("#config-chilavertBranchName").fill(CHILAVERT.chilavert_branch_name);
    await formulario.locator("#config-chilavertAddress").fill(CHILAVERT.chilavert_address);
    await formulario.locator("#config-chilavertPhone").fill(CHILAVERT.chilavert_phone);
    await formulario.locator("#config-chilavertOpeningHours").fill(CHILAVERT.chilavert_opening_hours);
    await formulario.locator("#config-chilavertWhatsappNumber").fill(CHILAVERT.chilavert_whatsapp_number);
    // Entrada con espacios y mayúsculas en esquema/host: el formulario la normaliza antes de guardar.
    await formulario.locator("#config-murguiondoMapsUrl").fill(" HTTPS://WWW.GOOGLE.COM/maps/place/ejemplo-murguiondo ");
    await formulario.getByRole("button", { name: "Guardar sección" }).click();
    await expect(formulario.getByText("La sección de configuración quedó guardada.")).toBeVisible();
    await expect(formulario.locator("#config-murguiondoMapsUrl")).toHaveValue(MANUAL_MURGUIONDO);

    const despues = await leerSettings();
    expect(despues.version).toBe(Number(antes.version) + 1);
    expect(despues.chilavert_branch_name).toBe(CHILAVERT.chilavert_branch_name);
    expect(despues.chilavert_whatsapp_number).toBe(CHILAVERT.chilavert_whatsapp_number);
    expect(despues.murguiondo_maps_url).toBe(MANUAL_MURGUIONDO);
    expect(despues.address).toBe(antes.address);

    await page.goto("/contacto");
    await expect(bloque(page, CHILAVERT.chilavert_branch_name)).toContainText(CHILAVERT.chilavert_address);
    await expect(bloque(page, MURGUIONDO.branch_name).getByRole("link", { name: /^Cómo llegar/ })).toHaveAttribute("href", MANUAL_MURGUIONDO);
  });

  test("validaciones del formulario: dirección obligatoria y enlace inválido no cambian la fila ni la versión", async ({ page }) => {
    await fijar(SIN_CHILAVERT);
    const antes = await leerSettings();
    await loginAdminE2e(page, editor);
    await page.goto("/admin/configuracion");
    const formulario = page.getByRole("form", { name: "Contacto y sucursal" });

    await formulario.locator("#config-murguiondoMapsUrl").fill("https://sitio-ajeno.example/maps/place/ejemplo");
    await formulario.getByRole("button", { name: "Guardar sección" }).click();
    await expect(formulario.getByText("Ingresá un enlace seguro de Google Maps válido.")).toBeVisible();

    await formulario.locator("#config-murguiondoMapsUrl").fill("");
    await formulario.locator("#config-address").fill("   ");
    await formulario.getByRole("button", { name: "Guardar sección" }).click();
    await expect(formulario.getByText("Ingresá la dirección de la sucursal central.")).toBeVisible();

    expect(await leerSettings()).toEqual(antes);
  });
});

test.describe("retiro en Sucursal Murguiondo", () => {
  async function comprar(page: Page, etiqueta: string, medio: "BANK_TRANSFER" | "MERCADO_PAGO") {
    const comprador = compradorPrueba(etiqueta);
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Rayado" })]);
    await page.goto("/checkout");
    await completarDatos(page, comprador);
    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await page.waitForURL(/\/compra-exitosa\?token=/);
    const token = tokenDeUrl(page.url());
    if (medio === "MERCADO_PAGO") {
      const pedido = await pedidoPorToken(token);
      expect(pedido).toBeTruthy();
      await modificar(`orders?id=eq.${String(pedido?.id)}`, { payment_method: "MERCADO_PAGO" });
      await page.goto(`/compra-exitosa?token=${token}`);
    }
    return token;
  }

  test.afterEach(async () => {
    await limpiarDatosDePrueba();
  });

  test("checkout y compra exitosa: transferencia y Mercado Pago dicen Retiro en Sucursal Murguiondo con la dirección", async ({ page, browser }) => {
    await fijar();
    const esperado = `Retiro en Sucursal Murguiondo — ${MURGUIONDO.address}`;
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Rayado" })]);
    await page.goto("/checkout");
    const retiroCheckout = page.getByRole("region", { name: "Retiro en Sucursal Murguiondo" });
    await expect(retiroCheckout.locator("p").first()).toHaveText(esperado);

    for (const medio of ["BANK_TRANSFER", "MERCADO_PAGO"] as const) {
      const contexto = await browser.newContext({ baseURL: test.info().project.use.baseURL as string });
      const pagina = await contexto.newPage();
      try {
        await simularMapas(pagina);
        await comprar(pagina, `retiro-${medio.toLowerCase().replace("_", "-")}`, medio);
        const retiro = pagina.getByRole("region", { name: "Retiro en Sucursal Murguiondo" });
        await expect(retiro, medio).toContainText(esperado);
      } finally {
        await contexto.close();
      }
    }
  });

  test("retiro sin dirección: dice exactamente Retiro en Sucursal Murguiondo, sin guion colgante", async ({ page, browser }) => {
    await fijar({ address: null });
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Rayado" })]);
    await page.goto("/checkout");
    await expect(page.getByRole("region", { name: "Retiro en Sucursal Murguiondo" }).locator("p").first()).toHaveText("Retiro en Sucursal Murguiondo");

    for (const medio of ["BANK_TRANSFER", "MERCADO_PAGO"] as const) {
      const contexto = await browser.newContext({ baseURL: test.info().project.use.baseURL as string });
      const pagina = await contexto.newPage();
      try {
        await comprar(pagina, `retiro-sin-dir-${medio.toLowerCase().replace("_", "-")}`, medio);
        const retiro = pagina.getByRole("region", { name: "Retiro en Sucursal Murguiondo" });
        await expect(retiro.locator("p").first(), medio).toHaveText("Retiro en Sucursal Murguiondo");
        await expect(retiro).not.toContainText("—");
      } finally {
        await contexto.close();
      }
    }
  });

  test("compra sin selector: sin controles de sucursal ni mención de Chilavert en checkout y compra exitosa", async ({ page }) => {
    await fijar();
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Rayado" })]);
    await page.goto("/checkout");
    await expect(page.getByRole("combobox", { name: /sucursal|local/i })).toHaveCount(0);
    await expect(page.getByRole("radio", { name: /sucursal|chilavert/i })).toHaveCount(0);
    await expect(principal(page)).not.toContainText("Chilavert");
    await completarDatos(page, compradorPrueba("sin-selector"));
    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await page.waitForURL(/\/compra-exitosa\?token=/);
    await expect(principal(page)).not.toContainText("Chilavert");
    await expect(principal(page).getByRole("combobox")).toHaveCount(0);
    const pedido = await pedidoPorToken(tokenDeUrl(page.url()));
    expect(pedido).toBeTruthy();
    expect(Object.keys(pedido ?? {}).filter((columna) => /branch|sucursal/i.test(columna))).toEqual([]);
  });
});
