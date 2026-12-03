import { expect, test } from "@playwright/test";
import { exigirSupabaseLocal, rest } from "./helpers/supabase-local";
import { PRODUCTOS, SETTINGS_EJEMPLO } from "./datos-ejemplo";

// CA-10 (datos desde Supabase), bloque vacío de CA-02 y caso sin número de WhatsApp de CA-01.
// Usa la service role LOCAL para modificar datos y los restaura en `finally`.
// Proyecto "mutaciones": serial y después del resto de los specs.

test.describe.configure({ mode: "serial" });

test.beforeAll(() => {
  // Segunda línea de defensa (la guarda principal está en playwright.config.ts).
  exigirSupabaseLocal();
});

async function modificar(ruta: string, cuerpo: Record<string, unknown>): Promise<void> {
  const respuesta = await rest("servicio", "PATCH", ruta, cuerpo);
  expect(respuesta.status, `PATCH ${ruta.split("?")[0]}`).toBeLessThan(300);
}

test("CA-10: despublicar un producto lo hace dar 404 y desaparecer de la tienda", async ({ page }) => {
  const slug = PRODUCTOS.lapices.slug;
  try {
    await modificar(`products?slug=eq.${slug}`, { is_published: false });

    const respuesta = await page.goto(`/producto/${slug}`);
    expect(respuesta?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Producto no encontrado");

    await page.goto("/tienda?q=faber");
    await expect(page.locator("article h3")).toHaveText([PRODUCTOS.acuarelas.nombre]);
  } finally {
    await modificar(`products?slug=eq.${slug}`, { is_published: true });
  }

  const restaurado = await page.goto(`/producto/${slug}`);
  expect(restaurado?.status()).toBe(200);
});

test("CA-10: renombrar una categoría se ve en el inicio y en el filtro", async ({ page }) => {
  const nuevo = "Arte y Manualidades (prueba)";
  try {
    await modificar("categories?slug=eq.arte", { name: nuevo });

    await page.goto("/");
    await expect(page.getByRole("region", { name: "Categorías" }).getByRole("link", { name: nuevo })).toHaveAttribute(
      "href",
      "/tienda?categoria=arte",
    );

    await page.goto("/tienda");
    await page.locator("summary", { hasText: "Filtros" }).click();
    await expect(page.getByLabel("Categoría").getByRole("option", { name: nuevo })).toHaveCount(1);
  } finally {
    await modificar("categories?slug=eq.arte", { name: "Arte" });
  }

  await page.goto("/");
  await expect(page.getByRole("region", { name: "Categorías" }).getByRole("link", { name: "Arte", exact: true })).toBeVisible();
});

test("CA-10: cambiar hero_title se ve en el inicio", async ({ page }) => {
  try {
    await modificar("settings?id=eq.1", { hero_title: "Título de prueba e2e" });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Título de prueba e2e");
  } finally {
    await modificar("settings?id=eq.1", { hero_title: SETTINGS_EJEMPLO.heroTitle });
  }

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(SETTINGS_EJEMPLO.heroTitle);
});

test("CA-02: un bloque sin productos (Novedades) no se muestra", async ({ page }) => {
  const consulta = await rest("servicio", "GET", "products?select=slug&is_new=eq.true");
  const slugs = (Array.isArray(consulta.json) ? consulta.json : []).map((fila: { slug: string }) => fila.slug);
  expect(slugs.length).toBeGreaterThan(0);
  const lista = slugs.join(",");

  try {
    await modificar(`products?slug=in.(${lista})`, { is_new: false });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Novedades/ })).toHaveCount(0);
    // Los otros bloques siguen.
    await expect(page.getByRole("heading", { name: /Ofertas/ })).toHaveCount(1);
  } finally {
    await modificar(`products?slug=in.(${lista})`, { is_new: true });
  }

  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Novedades/ })).toHaveCount(1);
});

test("CA-01: sin número de WhatsApp no hay enlaces wa.me y el footer conserva el resto", async ({ page }) => {
  try {
    await modificar("settings?id=eq.1", { whatsapp_number: null });

    for (const ruta of ["/", "/tienda", "/contacto", "/faq", `/producto/${PRODUCTOS.rivadavia.slug}`]) {
      await page.goto(ruta);
      await expect(page.locator('a[href*="wa.me"]'), ruta).toHaveCount(0);
      await expect(page.getByTestId("whatsapp-flotante"), ruta).toHaveCount(0);

      // La barra queda como texto plano.
      const barra = page.getByTestId("barra-informativa");
      await expect(barra).toBeVisible();
      await expect(barra.getByRole("link")).toHaveCount(0);

      // El footer sigue mostrando contacto y redes.
      const pie = page.getByRole("contentinfo");
      await expect(pie).toContainText(SETTINGS_EJEMPLO.address);
      await expect(pie).toContainText(SETTINGS_EJEMPLO.openingHours);
      await expect(pie.getByRole("link", { name: SETTINGS_EJEMPLO.phone })).toHaveAttribute("href", SETTINGS_EJEMPLO.phoneHref);
      await expect(pie.getByRole("link", { name: "Facebook" })).toHaveAttribute("href", SETTINGS_EJEMPLO.facebookUrl);
      await expect(pie.getByRole("link", { name: "Instagram" })).toHaveAttribute("href", SETTINGS_EJEMPLO.instagramUrl);
    }

    // El bloque de lista de útiles y el botón del detalle dependen del número.
    await page.goto("/");
    await expect(page.getByRole("region", { name: "¿Tenés la lista de útiles?" })).toHaveCount(0);
  } finally {
    await modificar("settings?id=eq.1", { whatsapp_number: SETTINGS_EJEMPLO.whatsappNumber });
  }

  await page.goto("/contacto");
  await expect(page.getByTestId("whatsapp-flotante")).toBeVisible();
});
