import { expect, test } from "@playwright/test";
import { agregarFotoE2e, crearCategoriaE2e, crearProductoE2e, limpiarCatalogoE2e, nombreE2e, PREFIJO_E2E, slugE2e, type CategoriaE2e, type ProductoE2e } from "./helpers/catalogo";
import { exigirSupabaseLocal, rest } from "./helpers/supabase-local";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const ISBN = "9789500123456";

let categoria: CategoriaE2e;
let libro: ProductoE2e;
let sinFoto: ProductoE2e;

test.beforeAll(async () => {
  exigirSupabaseLocal();
  categoria = await crearCategoriaE2e("tienda");
  libro = await crearProductoE2e("libro", categoria.id, {
    precio: 4200,
    costo: 7391.25,
    extra: { author: "Autora Tienda", publisher: "Editorial Tienda", isbn: ISBN },
  });
  await agregarFotoE2e(libro.id, 0, "Tapa del libro");
  await agregarFotoE2e(libro.id, 1, null);
  sinFoto = await crearProductoE2e("sin-foto", categoria.id, { precio: 800 });
});

test.afterAll(async () => {
  await limpiarCatalogoE2e();
});

test("la ficha muestra la galería con sus miniaturas y los datos editoriales", async ({ page }) => {
  await page.goto(`/producto/${libro.slug}`);
  await expect(page.getByRole("heading", { level: 1, name: libro.nombre })).toBeVisible();
  await expect(page.getByTestId("galeria-producto")).toBeVisible();
  await expect(page.getByTestId("miniatura")).toHaveCount(2);
  const datos = page.getByTestId("datos-editoriales");
  await expect(datos).toContainText("Autora Tienda");
  await expect(datos).toContainText("Editorial Tienda");
  await expect(datos).toContainText(ISBN);

  const segunda = page.getByTestId("miniatura").nth(1);
  await segunda.click();
  await expect(segunda).toHaveAttribute("aria-pressed", "true");
});

test("un producto sin fotos muestra la imagen genérica y no datos editoriales vacíos", async ({ page }) => {
  await page.goto(`/producto/${sinFoto.slug}`);
  await expect(page.getByTestId("imagen-generica")).toBeVisible();
  await expect(page.getByTestId("datos-editoriales")).toHaveCount(0);
});

test("el costo nunca llega a la tienda: ni en la página ni en la API pública", async ({ page }) => {
  const respuesta = await page.goto(`/producto/${libro.slug}`);
  const html = (await respuesta?.text()) ?? "";
  expect(html).not.toMatch(/7391[.,]25|7\.391,25/);
  expect(html.toLowerCase()).not.toContain("unit_cost");

  const vista = await rest("anon", "GET", `catalog_products?select=*&slug=eq.${libro.slug}`);
  expect(vista.status).toBe(200);
  const fila = (Array.isArray(vista.json) ? vista.json[0] : null) as Record<string, unknown> | null;
  expect(fila).not.toBeNull();
  expect(Object.keys(fila ?? {}).some((clave) => /cost|margin/i.test(clave))).toBe(false);

  const costos = await rest("anon", "GET", "product_costs?select=*");
  expect(costos.status).toBeGreaterThanOrEqual(400);
});

test("la tienda encuentra el producto por ISBN, con o sin guiones", async ({ page }) => {
  for (const consulta of [ISBN, "978-950-0123-45-6"]) {
    await page.goto(`/tienda?q=${encodeURIComponent(consulta)}`);
    await expect(page.locator("article h3").filter({ hasText: libro.nombre })).toHaveCount(1);
  }
});

test("un producto no publicado, o de una categoría deshabilitada, no se ve en la tienda", async ({ page }) => {
  const oculto = await crearProductoE2e("oculto", categoria.id, { publicado: false });
  const respuesta = await page.goto(`/producto/${oculto.slug}`);
  expect(respuesta?.status()).toBe(404);

  await page.goto(`/tienda?q=${encodeURIComponent(PREFIJO_E2E)}`);
  await expect(page.locator("article h3").filter({ hasText: nombreE2e("oculto") })).toHaveCount(0);

  const inactiva = await crearCategoriaE2e("tienda-inactiva", { activa: false });
  const enInactiva = await crearProductoE2e("en-inactiva", inactiva.id, { publicado: true });
  const respuestaInactiva = await page.goto(`/producto/${enInactiva.slug}`);
  expect(respuestaInactiva?.status()).toBe(404);
  expect(slugE2e("en-inactiva")).toBe(enInactiva.slug);
});
