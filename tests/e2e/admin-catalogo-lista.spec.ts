import { expect, test } from "@playwright/test";
import { crearAdminE2e, limpiarAdminsE2e, loginAdminE2e, type AdminE2e } from "./helpers/admin";
import { crearCategoriaE2e, crearProductoE2e, limpiarCatalogoE2e, PREFIJO_E2E, type CategoriaE2e, type ProductoE2e } from "./helpers/catalogo";
import { exigirSupabaseLocal } from "./helpers/supabase-local";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

let admin: AdminE2e;
let categoria: CategoriaE2e;
let publicado: ProductoE2e;
let oculto: ProductoE2e;

test.beforeAll(async () => {
  exigirSupabaseLocal();
  await limpiarAdminsE2e();
  admin = await crearAdminE2e("catalogo-lista");
  categoria = await crearCategoriaE2e("lista");
  publicado = await crearProductoE2e("visible", categoria.id, { precio: 2500, publicado: true, sku: `${PREFIJO_E2E}-A1`, costo: 1000 });
  oculto = await crearProductoE2e("oculto", categoria.id, { precio: 1800, publicado: false, sku: `${PREFIJO_E2E}-B2` });
});

test.afterAll(async () => {
  await limpiarCatalogoE2e([admin.id]);
  await limpiarAdminsE2e();
});

const filasProducto = (page: import("@playwright/test").Page) => page.locator("tr[data-testid='fila-producto']");

test("la lista muestra los productos propios con su precio y estado", async ({ page }) => {
  await loginAdminE2e(page, admin);
  await page.goto(`/admin/productos?q=${encodeURIComponent(PREFIJO_E2E)}`);
  await expect(page.getByRole("heading", { level: 1, name: "Productos" })).toBeVisible();
  await expect(filasProducto(page)).toHaveCount(2);
  await expect(filasProducto(page).filter({ hasText: publicado.nombre })).toBeVisible();
  await expect(filasProducto(page).filter({ hasText: oculto.nombre })).toBeVisible();
  await expect(filasProducto(page).filter({ hasText: publicado.nombre }).getByTestId("precio-vigente")).toContainText("2.500");
});

test("busca por SKU y filtra por estado", async ({ page }) => {
  await loginAdminE2e(page, admin);
  await page.goto("/admin/productos");
  await page.getByLabel("Buscar", { exact: true }).fill(`${PREFIJO_E2E}-B2`);
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(filasProducto(page)).toHaveCount(1);
  await expect(filasProducto(page)).toContainText(oculto.nombre);

  await page.goto(`/admin/productos?q=${encodeURIComponent(PREFIJO_E2E)}&estado=publicados`);
  await expect(filasProducto(page)).toHaveCount(1);
  await expect(filasProducto(page)).toContainText(publicado.nombre);

  await page.goto(`/admin/productos?q=${encodeURIComponent(PREFIJO_E2E)}&estado=no-publicados`);
  await expect(filasProducto(page)).toHaveCount(1);
  await expect(filasProducto(page)).toContainText(oculto.nombre);
});

test("una búsqueda sin resultados lo explica y los parámetros inválidos no rompen la pantalla", async ({ page }) => {
  await loginAdminE2e(page, admin);
  await page.goto(`/admin/productos?q=${encodeURIComponent(`${PREFIJO_E2E}-no-existe`)}`);
  await expect(page.getByRole("heading", { level: 1, name: "Productos" })).toBeVisible();
  await expect(filasProducto(page)).toHaveCount(0);

  await page.goto("/admin/productos?pagina=abc&estado=cualquiera&categoria=%27%3Bdrop");
  await expect(page.getByRole("heading", { level: 1, name: "Productos" })).toBeVisible();
});

test("en pantalla chica la lista se muestra como tarjetas", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await loginAdminE2e(page, admin);
  await page.goto(`/admin/productos?q=${encodeURIComponent(PREFIJO_E2E)}`);
  const tarjetas = page.locator("li[data-testid='fila-producto']");
  await expect(tarjetas).toHaveCount(2);
  await expect(tarjetas.first()).toBeVisible();
});
