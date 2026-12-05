import { expect, test, type Locator, type Page } from "@playwright/test";
import { borrarAuthE2e, crearAdminE2e, crearAuthSinPerfilE2e, limpiarAdminsE2e, loginAdminE2e, type AdminE2e } from "./helpers/admin";
import { exigirSupabaseLocal, rest } from "./helpers/supabase-local";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

let admin: AdminE2e;

test.beforeAll(async () => {
  exigirSupabaseLocal();
  await limpiarAdminsE2e();
  admin = await crearAdminE2e("acceso");
});

test.afterAll(async () => {
  await limpiarAdminsE2e();
});

async function comprobarSinDesbordeHorizontal(page: Page): Promise<void> {
  const ancho = await page.evaluate(() => ({
    cliente: document.documentElement.clientWidth,
    contenido: document.documentElement.scrollWidth,
  }));
  expect(ancho.contenido).toBeLessThanOrEqual(ancho.cliente);
}

async function comprobarEtiquetaYTabulacion(page: Page, formulario: Locator): Promise<void> {
  const campos = formulario.locator("input, select, textarea");
  const cantidad = await campos.count();
  expect(cantidad).toBeGreaterThan(0);

  const ids: string[] = [];
  for (let indice = 0; indice < cantidad; indice += 1) {
    const campo = campos.nth(indice);
    const id = await campo.getAttribute("id");
    expect(id).toBeTruthy();
    expect(await campo.evaluate((elemento) => {
      const control = elemento as HTMLInputElement;
      return Boolean(control.id && document.querySelector(`label[for="${CSS.escape(control.id)}"]`));
    })).toBe(true);
    ids.push(id!);
  }

  const alcanzados = new Set<string>();
  for (let intento = 0; intento < 30 && alcanzados.size < ids.length; intento += 1) {
    await page.keyboard.press("Tab");
    const foco = await page.evaluate(() => {
      const activo = document.activeElement;
      if (!(activo instanceof HTMLElement)) return null;
      const estilo = getComputedStyle(activo);
      return {
        id: activo.id,
        outlineStyle: estilo.outlineStyle,
        outlineWidth: Number.parseFloat(estilo.outlineWidth),
      };
    });
    if (foco && ids.includes(foco.id)) {
      alcanzados.add(foco.id);
      expect(foco.outlineStyle).not.toBe("none");
      expect(foco.outlineWidth).toBeGreaterThan(0);
    }
  }
  expect([...alcanzados].sort()).toEqual([...ids].sort());
}

async function comprobarBotonesTactiles(locators: Locator[]): Promise<void> {
  for (const locator of locators) {
    if (!(await locator.isVisible())) continue;
    const caja = await locator.boundingBox();
    expect(caja).not.toBeNull();
    expect(caja!.width).toBeGreaterThanOrEqual(44);
    expect(caja!.height).toBeGreaterThanOrEqual(44);
  }
}

test("CA-01: login administrativo funciona en móvil y escritorio", async ({ page }) => {
  for (const ancho of [375, 1280]) {
    await page.setViewportSize({ width: ancho, height: 900 });
    await loginAdminE2e(page, admin);
    await expect(page.getByRole("heading", { name: "Hola, Admin acceso" })).toBeVisible();
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await page.waitForURL("**/admin/login");
  }
});

test("CA-03: credenciales inválidas muestran el mismo mensaje genérico", async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Contraseña").fill("credencial-invalida");
  await page.getByRole("button", { name: "Ingresar" }).click();
  const formulario = page.getByRole("form", { name: "Ingresar al panel" });
  await expect(formulario.getByRole("alert")).toHaveText("Email o contraseña incorrectos");
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("CA-04: GET /admin/salir y sus parámetros no cierran una sesión activa", async ({ page }) => {
  await loginAdminE2e(page, admin);
  await page.goto("/admin/salir?motivo=sin-acceso");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Hola, Admin acceso" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Hola, Admin acceso" })).toBeVisible();
});

test("CA-06: una cuenta de Auth sin perfil no entra y termina en el login", async ({ page }) => {
  const sinPerfil = await crearAuthSinPerfilE2e();
  try {
    await page.goto("/admin/login");
    await page.getByLabel("Email").fill(sinPerfil.email);
    await page.getByLabel("Contraseña").fill(sinPerfil.password);
    await page.getByRole("button", { name: "Ingresar" }).click();
    const formulario = page.getByRole("form", { name: "Ingresar al panel" });
    await expect(formulario.getByRole("alert")).toContainText("Tu usuario no tiene acceso al panel");
    await expect(page).toHaveURL(/\/admin\/login$/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login$/);
  } finally {
    await borrarAuthE2e(sinPerfil.id);
  }
});

test("CA-13: una contraseña temporal asignada a una sesión abierta fuerza el cambio en la siguiente navegación", async ({ page }) => {
  await loginAdminE2e(page, admin);
  const actualizacion = await rest("servicio", "PATCH", `admin_profiles?id=eq.${admin.id}`, { must_change_password: true });
  expect(actualizacion.status).toBeLessThan(300);
  await page.goto("/admin/usuarios");
  await expect(page).toHaveURL(/\/admin\/cambiar-contrasena$/);
  await expect(page.getByRole("heading", { name: "Elegí tu nueva contraseña" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
});

test("CA-05: un perfil deshabilitado cierra la sesión al pasar por la ruta de salida", async ({ page }) => {
  const otro = await crearAdminE2e("deshabilitado");
  await loginAdminE2e(page, otro);
  const deshabilitar = await rest("servicio", "PATCH", `admin_profiles?id=eq.${otro.id}`, { is_active: false });
  expect(deshabilitar.status).toBeLessThan(300);
  await page.goto("/admin/salir");
  await expect(page).toHaveURL(/\/admin\/login\?aviso=sin-acceso/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("CA-28: panel y usuarios responden a 375 y 1280 con teclado y controles tactiles", async ({ page }) => {
  const menu = page.locator('button[aria-controls="menu-admin"]');
  const nav = page.getByRole("navigation", { name: "Secciones del panel" });

  const perfilNormal = await rest("servicio", "PATCH", `admin_profiles?id=eq.${admin.id}`, { must_change_password: false });
  expect(perfilNormal.status).toBeLessThan(300);
  await loginAdminE2e(page, admin);
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/admin");
  await expect(menu).toBeVisible();
  await expect(menu).toHaveAccessibleName("Menú");
  await expect(nav).toBeHidden();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await comprobarSinDesbordeHorizontal(page);
  await comprobarBotonesTactiles([menu, page.getByRole("button", { name: "Cerrar sesión" })]);

  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await expect(menu).toHaveAccessibleName("Cerrar menú");
  await expect(nav).toBeVisible();
  await expect(nav.getByRole("link", { name: "Inicio" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Usuarios" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Roles" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(menu).toBeFocused();
  await menu.click();
  await nav.getByRole("link", { name: "Usuarios" }).click();
  await expect(page).toHaveURL(/\/admin\/usuarios$/);
  await expect(nav).toBeHidden();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(menu).toHaveAccessibleName("Menú");
  await expect(page.getByTestId("fila-usuario").first()).toBeVisible();
  await expect(page.locator("ul[aria-label='Usuarios']").getByTestId("fila-usuario").first()).toBeVisible();
  await expect(page.locator("table")).toBeHidden();
  await comprobarSinDesbordeHorizontal(page);
  await comprobarBotonesTactiles([page.getByRole("link", { name: "Crear usuario" })]);

  await page.goto("/admin/usuarios/nuevo");
  const formularioNuevo = page.getByRole("form", { name: "Crear usuario" });
  await expect(formularioNuevo).toBeVisible();
  await comprobarSinDesbordeHorizontal(page);
  await comprobarEtiquetaYTabulacion(page, formularioNuevo);
  await comprobarBotonesTactiles([
    page.getByRole("button", { name: "Menú" }),
    page.getByRole("button", { name: "Cerrar sesión" }),
    formularioNuevo.getByRole("button", { name: "Crear usuario" }),
    formularioNuevo.getByRole("link", { name: "Volver a usuarios" }),
  ]);

  await page.goto(`/admin/usuarios/${admin.id}`);
  const formularioEdicion = page.getByRole("form", { name: "Editar usuario" });
  await expect(formularioEdicion).toBeVisible();
  await comprobarSinDesbordeHorizontal(page);
  await comprobarEtiquetaYTabulacion(page, formularioEdicion);
  await comprobarBotonesTactiles([
    page.getByRole("button", { name: "Menú" }),
    page.getByRole("button", { name: "Cerrar sesión" }),
    formularioEdicion.getByRole("button", { name: "Guardar cambios" }),
    formularioEdicion.getByRole("link", { name: "Cancelar" }),
  ]);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/admin");
  await expect(nav).toBeVisible();
  await expect(page.getByRole("button", { name: "Menú" })).toBeHidden();
  await expect(nav.getByRole("link", { name: "Inicio" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Usuarios" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Roles" })).toBeVisible();
  await comprobarSinDesbordeHorizontal(page);
  await page.goto("/admin/usuarios");
  await expect(page.locator("table")).toBeVisible();
  await expect(page.locator("ul[aria-label='Usuarios']")).toBeHidden();
  await comprobarSinDesbordeHorizontal(page);
  await comprobarBotonesTactiles([page.getByRole("link", { name: "Crear usuario" })]);

  await page.goto("/admin/usuarios/nuevo");
  const formularioNuevoDesktop = page.getByRole("form", { name: "Crear usuario" });
  await comprobarSinDesbordeHorizontal(page);
  await comprobarEtiquetaYTabulacion(page, formularioNuevoDesktop);
  await comprobarBotonesTactiles([
    page.getByRole("button", { name: "Cerrar sesión" }),
    formularioNuevoDesktop.getByRole("button", { name: "Crear usuario" }),
    formularioNuevoDesktop.getByRole("link", { name: "Volver a usuarios" }),
  ]);

  await page.goto(`/admin/usuarios/${admin.id}`);
  const formularioEdicionDesktop = page.getByRole("form", { name: "Editar usuario" });
  await comprobarSinDesbordeHorizontal(page);
  await comprobarEtiquetaYTabulacion(page, formularioEdicionDesktop);
  await comprobarBotonesTactiles([
    page.getByRole("button", { name: "Cerrar sesión" }),
    formularioEdicionDesktop.getByRole("button", { name: "Guardar cambios" }),
    formularioEdicionDesktop.getByRole("link", { name: "Cancelar" }),
  ]);
});
