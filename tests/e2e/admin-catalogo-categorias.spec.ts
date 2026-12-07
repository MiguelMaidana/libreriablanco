import { expect, test, type Page } from "@playwright/test";
import { crearAdminE2e, limpiarAdminsE2e, loginAdminE2e, type AdminE2e } from "./helpers/admin";
import { crearCategoriaE2e, crearProductoE2e, limpiarCatalogoE2e, nombreE2e } from "./helpers/catalogo";
import { exigirSupabaseLocal, rest } from "./helpers/supabase-local";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

let admin: AdminE2e;

test.beforeAll(async () => {
  exigirSupabaseLocal();
  await limpiarAdminsE2e();
  admin = await crearAdminE2e("catalogo-categorias");
});

test.afterAll(async () => {
  await limpiarCatalogoE2e([admin.id]);
  await limpiarAdminsE2e();
});

async function crearPorUi(page: Page, nombre: string, icono = ""): Promise<void> {
  await page.goto("/admin/categorias/nuevo");
  await page.locator("#nombre").fill(nombre);
  if (icono) await page.locator("#icono").fill(icono);
  await page.getByRole("button", { name: "Guardar categoría" }).click();
  await page.waitForURL(/\/admin\/categorias\?aviso=categoria-guardada/);
}

async function datosCategoria(nombre: string): Promise<Record<string, unknown> | null> {
  const respuesta = await rest("servicio", "GET", `categories?select=id,slug,name,icon,sort_order,is_active&name=eq.${encodeURIComponent(nombre)}`);
  expect(respuesta.status).toBe(200);
  return Array.isArray(respuesta.json) ? ((respuesta.json[0] as Record<string, unknown> | undefined) ?? null) : null;
}

const filaDe = (page: Page, nombre: string) => page.locator("tr[data-testid='fila-categoria']").filter({ hasText: nombre });

test("crea categorías con slug automático y las deja al final del orden", async ({ page }) => {
  await loginAdminE2e(page, admin);
  const a = nombreE2e("Alfa");
  const b = nombreE2e("Beta");
  await crearPorUi(page, a, "📚");
  await expect(page.getByText("Categoría guardada.")).toBeVisible();
  await crearPorUi(page, b);

  const filaA = await datosCategoria(a);
  const filaB = await datosCategoria(b);
  expect(filaA?.slug).toMatch(/^e2e-cat-[0-9a-f]{6}-alfa$/);
  expect(filaA?.icon).toBe("📚");
  expect(Number(filaB?.sort_order)).toBeGreaterThan(Number(filaA?.sort_order));
  await page.goto("/admin/categorias");
  await expect(filaDe(page, a)).toBeVisible();
});

test("rechaza un nombre repetido sin distinguir mayúsculas ni espacios", async ({ page }) => {
  await loginAdminE2e(page, admin);
  await page.goto("/admin/categorias/nuevo");
  await page.locator("#nombre").fill(`  ${nombreE2e("alfa").toUpperCase()}  `);
  await page.getByRole("button", { name: "Guardar categoría" }).click();
  await expect(page.getByText("Ya existe una categoría con ese nombre").first()).toBeVisible();
});

test("sube y baja una categoría y el orden queda guardado", async ({ page }) => {
  await loginAdminE2e(page, admin);
  const a = nombreE2e("Alfa");
  const b = nombreE2e("Beta");
  const antesA = Number((await datosCategoria(a))?.sort_order);
  const antesB = Number((await datosCategoria(b))?.sort_order);
  expect(antesB).toBeGreaterThan(antesA);

  await page.goto("/admin/categorias");
  await filaDe(page, b).getByRole("button", { name: `Subir la categoría ${b}` }).click();
  await expect
    .poll(async () => Number((await datosCategoria(b))?.sort_order) < Number((await datosCategoria(a))?.sort_order), { timeout: 20_000 })
    .toBe(true);
});

test("deshabilitar avisa cuántos productos dejarán de verse y la tienda deja de mostrarla", async ({ page }) => {
  const categoria = await crearCategoriaE2e("con-productos", { orden: 950 });
  await crearProductoE2e("p1", categoria.id, { publicado: true });
  await crearProductoE2e("p2", categoria.id, { publicado: true });
  await loginAdminE2e(page, admin);
  await page.goto("/admin/categorias");
  const fila = filaDe(page, categoria.nombre);
  await fila.getByRole("button", { name: "Deshabilitar" }).click();
  await expect(fila.getByText(/2 productos/)).toBeVisible();
  await fila.getByRole("button", { name: "Sí, deshabilitar" }).click();
  await expect(fila.getByText("Deshabilitada")).toBeVisible();
  expect((await datosCategoria(categoria.nombre))?.is_active).toBe(false);

  const publico = await rest("anon", "GET", `categories?select=slug&slug=eq.${categoria.slug}`);
  expect(publico.json).toEqual([]);

  await fila.getByRole("button", { name: `Rehabilitar la categoría ${categoria.nombre}` }).click();
  await expect(fila.getByText("Deshabilitada")).toHaveCount(0);
  expect((await datosCategoria(categoria.nombre))?.is_active).toBe(true);
});

test("no se elimina una categoría con productos; una vacía sí", async ({ page }) => {
  const conProductos = await crearCategoriaE2e("no-borrar", { orden: 960 });
  await crearProductoE2e("p-no-borrar", conProductos.id);
  const vacia = await crearCategoriaE2e("borrar", { orden: 961 });
  await loginAdminE2e(page, admin);
  await page.goto("/admin/categorias");

  const filaConProductos = filaDe(page, conProductos.nombre);
  await filaConProductos.getByRole("button", { name: "Eliminar" }).click();
  await filaConProductos.getByRole("button", { name: /^Sí, eliminar/ }).click();
  await expect(page.getByText("Esta categoría tiene productos").first()).toBeVisible();
  expect(await datosCategoria(conProductos.nombre)).not.toBeNull();

  const filaVacia = filaDe(page, vacia.nombre);
  await filaVacia.getByRole("button", { name: "Eliminar" }).click();
  await filaVacia.getByRole("button", { name: /^Sí, eliminar/ }).click();
  await expect(filaDe(page, vacia.nombre)).toHaveCount(0);
  expect(await datosCategoria(vacia.nombre)).toBeNull();
});

test("editar el nombre conserva el slug (los enlaces de la tienda no se rompen)", async ({ page }) => {
  const categoria = await crearCategoriaE2e("editar", { orden: 970 });
  await loginAdminE2e(page, admin);
  await page.goto(`/admin/categorias/${categoria.id}`);
  await page.locator("#nombre").fill(nombreE2e("editada"));
  await page.getByRole("button", { name: "Guardar categoría" }).click();
  await page.waitForURL(/\/admin\/categorias\?aviso=categoria-guardada/);
  const editada = await datosCategoria(nombreE2e("editada"));
  expect(editada?.slug).toBe(categoria.slug);
});
