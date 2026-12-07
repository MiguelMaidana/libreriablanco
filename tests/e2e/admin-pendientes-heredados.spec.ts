import { expect, test } from "@playwright/test";
import { crearAdminConPermisosE2e, crearSuperAdminE2e, limpiarAdminsE2e, loginAdminE2e, type AdminE2e } from "./helpers/admin";
import { exigirSupabaseLocal } from "./helpers/supabase-local";

// Pendientes heredados de admin-acceso (RF-40 a RF-43): pantalla de acceso, ojo de contraseña, inicio del panel.

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

let superadmin: AdminE2e;
let soloPedidos: AdminE2e;
let conProductos: AdminE2e;

test.beforeAll(async () => {
  exigirSupabaseLocal();
  await limpiarAdminsE2e();
  superadmin = await crearSuperAdminE2e("heredados-sa");
  soloPedidos = await crearAdminConPermisosE2e("heredados-pedidos", [{ module: "ORDERS", action: "VIEW" }]);
  conProductos = await crearAdminConPermisosE2e("heredados-productos", [
    { module: "PRODUCTS", action: "VIEW" },
    { module: "PRODUCTS", action: "CREATE" },
    { module: "PRICES", action: "CREATE" },
  ]);
});

test.afterAll(async () => {
  await limpiarAdminsE2e();
});

test("RF-40: la pantalla de acceso muestra la marca una sola vez y un único h1", async ({ page }) => {
  await page.goto("/admin/login");
  await expect(page.getByTestId("marca-admin")).toHaveCount(1);
  await expect(page.getByText("Librería Blanco", { exact: true })).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1, name: "Panel de administración" })).toBeVisible();
});

test("RF-42: el ojo muestra y oculta la contraseña sin enviar el formulario", async ({ page }) => {
  await page.goto("/admin/login");
  const campo = page.locator("#contrasena");
  await campo.fill("una-clave-de-prueba");
  await expect(campo).toHaveAttribute("type", "password");

  const boton = page.getByRole("button", { name: "Mostrar contraseña" });
  await expect(boton).toHaveAttribute("aria-pressed", "false");
  await boton.click();
  await expect(campo).toHaveAttribute("type", "text");
  await expect(page.getByRole("button", { name: "Ocultar contraseña" })).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/\/admin\/login/);

  await page.getByRole("button", { name: "Ocultar contraseña" }).click();
  await expect(campo).toHaveAttribute("type", "password");
  const caja = await page.getByRole("button", { name: "Mostrar contraseña" }).boundingBox();
  expect(caja?.width).toBeGreaterThanOrEqual(44);
  expect(caja?.height).toBeGreaterThanOrEqual(44);
});

test("RF-43: el inicio del superadministrador saluda, muestra el rol, «Acceso total» y las cifras", async ({ page }) => {
  await loginAdminE2e(page, superadmin);
  await expect(page.getByRole("heading", { level: 1, name: /^Hola, / })).toBeVisible();
  await expect(page.getByTestId("rol-actual")).toContainText("Acceso total");
  await expect(page.getByTestId("cifra-productos")).toBeVisible();
  await expect(page.getByTestId("cifra-categorias")).toBeVisible();
  await expect(page.getByRole("link", { name: "+ Agregar producto" })).toBeVisible();
});

test("RF-43: sin permisos de catálogo no hay cifras de productos ni «+ Agregar producto»", async ({ page }) => {
  await loginAdminE2e(page, soloPedidos);
  await expect(page.getByRole("heading", { level: 1, name: /^Hola, / })).toBeVisible();
  await expect(page.getByTestId("rol-actual")).not.toContainText("Acceso total");
  await expect(page.getByTestId("cifra-productos")).toHaveCount(0);
  await expect(page.getByTestId("cifra-usuarios")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "+ Agregar producto" })).toHaveCount(0);
});

test("RF-43: con Productos -> Crear y Precios -> Crear aparece «+ Agregar producto» y lleva al alta", async ({ page }) => {
  await loginAdminE2e(page, conProductos);
  await expect(page.getByTestId("cifra-productos")).toBeVisible();
  await expect(page.getByTestId("cifra-categorias")).toHaveCount(0);
  await page.getByRole("link", { name: "+ Agregar producto" }).click();
  await page.waitForURL("**/admin/productos/nuevo");
  await expect(page.getByRole("heading", { level: 1, name: "Agregar producto" })).toBeVisible();
});
