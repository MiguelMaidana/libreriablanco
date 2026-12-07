import { expect, test } from "@playwright/test";
import {
  capturarServerAction,
  crearAdminConPermisosE2e,
  crearAdminE2e,
  enviarServerAction,
  limpiarAdminsE2e,
  loginAdminE2e,
  type AdminE2e,
} from "./helpers/admin";
import { costoDeProductoE2e, crearCategoriaE2e, crearProductoE2e, limpiarCatalogoE2e, productoPorNombreE2e, type CategoriaE2e, type ProductoE2e } from "./helpers/catalogo";
import { exigirSupabaseLocal } from "./helpers/supabase-local";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const SIN_PRECIOS = [
  { module: "PRODUCTS", action: "VIEW" },
  { module: "PRODUCTS", action: "EDIT" },
  { module: "CATEGORIES", action: "VIEW" },
];
const SIN_CATALOGO = [{ module: "ORDERS", action: "VIEW" }];
const COSTO = 4321;

let completo: AdminE2e;
let sinPrecios: AdminE2e;
let sinCatalogo: AdminE2e;
let categoria: CategoriaE2e;
let producto: ProductoE2e;

test.beforeAll(async () => {
  exigirSupabaseLocal();
  await limpiarAdminsE2e();
  completo = await crearAdminE2e("catalogo-seg-completo");
  sinPrecios = await crearAdminConPermisosE2e("catalogo-seg-sin-precios", SIN_PRECIOS);
  sinCatalogo = await crearAdminConPermisosE2e("catalogo-seg-sin-catalogo", SIN_CATALOGO);
  categoria = await crearCategoriaE2e("seguridad");
  producto = await crearProductoE2e("seguridad", categoria.id, { precio: 8000, costo: COSTO });
});

test.afterAll(async () => {
  await limpiarCatalogoE2e([completo.id, sinPrecios.id, sinCatalogo.id]);
  await limpiarAdminsE2e();
});

test("sin sesión, la plantilla de la planilla y las pantallas del catálogo no se entregan", async ({ request }) => {
  for (const ruta of ["/admin/productos/planilla/plantilla", "/admin/productos", "/admin/productos/nuevo", "/admin/categorias"]) {
    const respuesta = await request.get(ruta, { maxRedirects: 0 });
    expect([307, 308, 401, 403], ruta).toContain(respuesta.status());
    expect(respuesta.headers()["content-type"] ?? "", ruta).not.toContain("text/csv");
  }
});

test("sin permisos de catálogo, las pantallas explican que falta permiso y la plantilla da 403", async ({ page }) => {
  await loginAdminE2e(page, sinCatalogo);
  for (const ruta of ["/admin/productos", "/admin/productos/nuevo", "/admin/productos/planilla", "/admin/categorias", "/admin/categorias/nuevo", `/admin/productos/${producto.id}`]) {
    await page.goto(ruta);
    await expect(page.getByRole("heading", { level: 1, name: "No tenés permiso para ver esta sección" }), ruta).toBeVisible();
  }
  const plantilla = await page.request.get("/admin/productos/planilla/plantilla");
  expect(plantilla.status()).toBe(403);
});

test("sin permiso de precios no se ve el costo ni en pantalla ni en el HTML y no se ofrece cambiar el precio", async ({ page }) => {
  await loginAdminE2e(page, sinPrecios);
  const respuesta = await page.goto(`/admin/productos/${producto.id}`);
  const html = (await respuesta?.text()) ?? "";
  expect(html).not.toContain(String(COSTO));
  await expect(page.locator("#costo")).toHaveCount(0);
  await expect(page.getByTestId("costo-lectura")).toHaveCount(0);
  await expect(page.getByTestId("margen")).toHaveCount(0);

  await page.goto(`/admin/productos?q=${encodeURIComponent(producto.nombre)}`);
  const fila = page.locator("tr[data-testid='fila-producto']").filter({ hasText: producto.nombre });
  await expect(fila).toBeVisible();
  await expect(fila.getByRole("button", { name: /Cambiar precio/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Agregar producto" })).toHaveCount(0);
});

test("una Server Action de precios reenviada por quien no tiene permiso no cambia nada", async ({ page, browser }) => {
  await loginAdminE2e(page, completo);
  await page.goto(`/admin/productos?q=${encodeURIComponent(producto.nombre)}`);
  const fila = page.locator("tr[data-testid='fila-producto']").filter({ hasText: producto.nombre });
  await fila.getByRole("button", { name: `Cambiar precio: ${producto.nombre}` }).click();
  const dialogo = page.getByRole("dialog");
  await dialogo.getByLabel("Precio de venta").fill("1");
  const captura = await capturarServerAction(page, async () => {
    await dialogo.getByRole("button", { name: "Guardar precios" }).click();
    await page.waitForTimeout(500);
  });

  const contexto = await browser.newContext({ baseURL: page.url().split("/admin")[0] });
  const paginaRestringida = await contexto.newPage();
  await loginAdminE2e(paginaRestringida, sinPrecios);
  const respuesta = await enviarServerAction(paginaRestringida, captura, captura.body);
  expect(respuesta.status).toBeLessThan(500);
  await contexto.close();

  const fila2 = await productoPorNombreE2e(producto.nombre);
  expect(Number(fila2?.price)).toBe(8000);
  expect(await costoDeProductoE2e(producto.id)).toBe(COSTO);
});
