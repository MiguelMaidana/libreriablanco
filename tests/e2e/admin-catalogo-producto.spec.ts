import { expect, test, type Page } from "@playwright/test";
import { crearAdminE2e, limpiarAdminsE2e, loginAdminE2e, type AdminE2e } from "./helpers/admin";
import {
  completarProductoMinimoE2e,
  costoDeProductoE2e,
  crearCategoriaE2e,
  crearProductoE2e,
  historialDePreciosE2e,
  limpiarCatalogoE2e,
  nombreE2e,
  PREFIJO_E2E,
  productoPorNombreE2e,
  type CategoriaE2e, abrirMasDatosE2e } from "./helpers/catalogo";
import { exigirSupabaseLocal } from "./helpers/supabase-local";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

let admin: AdminE2e;
let categoria: CategoriaE2e;

test.beforeAll(async () => {
  exigirSupabaseLocal();
  await limpiarAdminsE2e();
  admin = await crearAdminE2e("catalogo-producto");
  categoria = await crearCategoriaE2e("producto");
});

test.afterAll(async () => {
  await limpiarCatalogoE2e([admin.id]);
  await limpiarAdminsE2e();
});

async function guardar(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Guardar producto" }).click();
}

test("alta de un producto con costo, IVA y datos editoriales", async ({ page }) => {
  const nombre = nombreE2e("alta");
  await loginAdminE2e(page, admin);
  await page.goto("/admin/productos/nuevo");
  await completarProductoMinimoE2e(page, { nombre, categoria: categoria.nombre, precio: "2500", costo: "1000" });
  await expect(page.getByTestId("margen")).toContainText("1.500");
  await abrirMasDatosE2e(page);
  await page.locator("#sku").fill(`${PREFIJO_E2E}-ALTA`);
  await page.locator("#autor").fill("Autora de prueba");
  await page.locator("#isbn").fill("978-950-0000-00-0");
  await page.locator("#alicuota").selectOption("10.5");
  await page.getByLabel("Mostrar en la tienda").check();
  await guardar(page);

  await page.waitForURL(/\/admin\/productos\?aviso=producto-guardado/);
  await expect(page.getByText("Producto guardado.")).toBeVisible();

  const fila = await productoPorNombreE2e(nombre);
  expect(fila).not.toBeNull();
  expect(Number(fila?.price)).toBe(2500);
  expect(Number(fila?.vat_rate)).toBe(10.5);
  expect(fila?.is_published).toBe(true);
  expect(fila?.author).toBe("Autora de prueba");
  expect(await costoDeProductoE2e(String(fila?.id))).toBe(1000);
});

test("valida en el navegador y no deja guardar sin nombre, categoría ni precio", async ({ page }) => {
  await loginAdminE2e(page, admin);
  await page.goto("/admin/productos/nuevo");
  await guardar(page);
  await expect(page.getByText("Revisá los campos marcados e intentá nuevamente.")).toBeVisible();
  await expect(page.locator("#nombre")).toBeFocused();
  expect(await productoPorNombreE2e("")).toBeNull();
});

test("el SKU repetido se rechaza con un mensaje en el campo", async ({ page }) => {
  const existente = await crearProductoE2e("sku-existente", categoria.id, { sku: `${PREFIJO_E2E}-DUP` });
  expect(existente.id).toBeTruthy();
  await loginAdminE2e(page, admin);
  await page.goto("/admin/productos/nuevo");
  await completarProductoMinimoE2e(page, { nombre: nombreE2e("sku-nuevo"), categoria: categoria.nombre, precio: "900" });
  await abrirMasDatosE2e(page);
  await page.locator("#sku").fill(`  ${PREFIJO_E2E.toLowerCase()}-dup `);
  await guardar(page);
  await expect(page.getByText("Ya existe un producto con ese SKU").first()).toBeVisible();
  expect(await productoPorNombreE2e(nombreE2e("sku-nuevo"))).toBeNull();
});

test("un precio menor al costo pide confirmación y se guarda al confirmar", async ({ page }) => {
  const nombre = nombreE2e("perdida");
  await loginAdminE2e(page, admin);
  await page.goto("/admin/productos/nuevo");
  await completarProductoMinimoE2e(page, { nombre, categoria: categoria.nombre, precio: "500", costo: "800" });
  await guardar(page);
  await expect(page.getByTestId("aviso-perdida")).toContainText("Vas a perder");
  expect(await productoPorNombreE2e(nombre)).toBeNull();
  await page.getByRole("button", { name: "Guardar igualmente" }).click();
  await page.waitForURL(/\/admin\/productos\?aviso=producto-guardado/);
  expect(await productoPorNombreE2e(nombre)).not.toBeNull();
});

test("editar: cambia datos, conserva el costo si no se toca y registra el historial de precios", async ({ page }) => {
  const producto = await crearProductoE2e("editar", categoria.id, { precio: 1000, costo: 400 });
  await loginAdminE2e(page, admin);
  await page.goto(`/admin/productos/${producto.id}`);
  await expect(page.locator("#nombre")).toHaveValue(producto.nombre);
  await expect(page.locator("#costo")).toHaveValue("400");

  await abrirMasDatosE2e(page);
  await page.locator("#marca").fill("Marca E2E");
  await page.locator("#precio").fill("1300");
  await guardar(page);
  await expect(page.getByText("Producto guardado.")).toBeVisible();

  const fila = await productoPorNombreE2e(producto.nombre);
  expect(fila?.brand).toBe("Marca E2E");
  expect(Number(fila?.price)).toBe(1300);
  expect(await costoDeProductoE2e(producto.id)).toBe(400);
  const historial = await historialDePreciosE2e(producto.id);
  expect(historial.some((cambio) => cambio.field === "PRICE" && Number(cambio.old_value) === 1000 && Number(cambio.new_value) === 1300)).toBe(true);
  const historialVisible = page.getByTestId("historial-precios");
  await historialVisible.locator("summary").click();
  await expect(historialVisible.getByText("1.300").first()).toBeVisible();
  await expect(historialVisible.getByText("1.000").first()).toBeVisible();
});

test("cambiar el precio desde la lista y deshabilitar, rehabilitar y eliminar con confirmación", async ({ page }) => {
  const producto = await crearProductoE2e("acciones", categoria.id, { precio: 700 });
  await loginAdminE2e(page, admin);
  await page.goto(`/admin/productos?q=${encodeURIComponent(producto.nombre)}`);
  const fila = page.locator("tr[data-testid='fila-producto']").filter({ hasText: producto.nombre });

  await fila.getByRole("button", { name: `Cambiar precio: ${producto.nombre}` }).click();
  const dialogo = page.getByRole("dialog");
  await dialogo.getByLabel("Precio de venta").fill("950");
  await dialogo.getByRole("button", { name: "Guardar precios" }).click();
  await expect(fila.getByTestId("precio-vigente")).toContainText("950");

  await fila.getByRole("button", { name: "Deshabilitar" }).click();
  await fila.getByRole("button", { name: "Sí, deshabilitar" }).click();
  // "Todos" muestra solo los activos (D-13): el producto deshabilitado sale de esa lista y pasa a "Deshabilitados".
  await expect(fila).toHaveCount(0);
  expect((await productoPorNombreE2e(producto.nombre))?.is_active).toBe(false);

  await page.goto(`/admin/productos?q=${encodeURIComponent(producto.nombre)}&estado=deshabilitados`);
  await expect(fila.getByText("Deshabilitado", { exact: true })).toBeVisible();
  await fila.getByRole("button", { name: `Rehabilitar: ${producto.nombre}` }).click();
  await expect(fila).toHaveCount(0);
  expect((await productoPorNombreE2e(producto.nombre))?.is_active).toBe(true);

  await page.goto(`/admin/productos?q=${encodeURIComponent(producto.nombre)}`);
  await expect(fila).toHaveCount(1);
  await fila.getByRole("button", { name: "Eliminar definitivamente" }).click();
  await fila.getByRole("button", { name: "Sí, eliminar" }).click();
  await expect(page.locator("tr[data-testid='fila-producto']").filter({ hasText: producto.nombre })).toHaveCount(0);
  expect(await productoPorNombreE2e(producto.nombre)).toBeNull();
});

test("variantes: el producto con variantes se guarda con sus valores", async ({ page }) => {
  const nombre = nombreE2e("variantes");
  await loginAdminE2e(page, admin);
  await page.goto("/admin/productos/nuevo");
  await completarProductoMinimoE2e(page, { nombre, categoria: categoria.nombre, precio: "1200" });
  await page.getByRole("button", { name: "Agregar variante" }).click();
  await page.locator("#atributo").fill("Tipo");
  await page.locator("#variante-valor-0").fill("Rayado");
  await page.getByRole("button", { name: "Agregar variante" }).click();
  await page.locator("#variante-valor-1").fill("Liso");
  await guardar(page);
  await page.waitForURL(/\/admin\/productos\?aviso=producto-guardado/);
  const fila = await productoPorNombreE2e(nombre);
  expect(fila).not.toBeNull();
  await page.goto(`/admin/productos/${fila?.id}`);
  await expect(page.getByTestId("variante")).toHaveCount(2);
});

test("cancelar con cambios sin guardar pide confirmación", async ({ page }) => {
  await loginAdminE2e(page, admin);
  await page.goto("/admin/productos/nuevo");
  await page.locator("#nombre").fill(nombreE2e("sin-guardar"));
  let mensaje = "";
  page.once("dialog", async (dialogo) => {
    mensaje = dialogo.message();
    await dialogo.dismiss();
  });
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect.poll(() => mensaje).not.toBe("");
  await expect(page).toHaveURL(/\/admin\/productos\/nuevo/);
});
