import { expect, test, type Browser } from "@playwright/test";
import { capturarServerAction, crearAdminConPermisosE2e, enviarServerAction, limpiarAdminsE2e, loginAdminE2e, type AdminE2e } from "./helpers/admin";
import { limpiarDatosDePrueba, restaurarSettings } from "./helpers/pedidos";
import { exigirSupabaseLocal, rest } from "./helpers/supabase-local";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const VIEW = [{ module: "SETTINGS", action: "VIEW" }];
const EDIT = [...VIEW, { module: "SETTINGS", action: "EDIT" }];
const MARCADOR_PRIVADO = "notificaciones-privadas-e2e@example.test";
let editor: AdminE2e;
let soloLectura: AdminE2e;

test.beforeAll(async () => {
  exigirSupabaseLocal();
  await limpiarDatosDePrueba();
  await limpiarAdminsE2e();
  await restaurarSettings();
  editor = await crearAdminConPermisosE2e("mail-settings-edit", EDIT);
  soloLectura = await crearAdminConPermisosE2e("mail-settings-view", VIEW);
});

test.afterAll(async () => {
  await restaurarSettings();
  await limpiarAdminsE2e();
});

test("MMAIL-E2E-01: casilla privada configurable, permisos y no exposición pública", async ({ browser, page }) => {
  await rest("servicio", "PATCH", "mail_notification_settings?id=eq.1", { notification_email: MARCADOR_PRIVADO, version: 1 });

  await loginAdminE2e(page, editor);
  await page.goto("/admin/configuracion");
  await expect(page.getByRole("heading", { name: "Notificaciones por email" })).toBeVisible();
  await expect(page.getByLabel("Casilla privada para avisos de pedidos")).toHaveValue(MARCADOR_PRIVADO);
  await page.getByLabel("Casilla privada para avisos de pedidos").fill("avisos-actualizados@example.test");
  await page.getByLabel("Enviar resumen e instrucciones de compra al cliente").check();
  await page.getByRole("button", { name: "Guardar notificaciones" }).click();
  await expect(page.getByText("La configuración de notificaciones quedó guardada.")).toBeVisible();
  const actualizado = await rest("servicio", "GET", "mail_notification_settings?select=notification_email,customer_email_enabled&id=eq.1");
  expect(actualizado.json).toMatchObject([{ notification_email: "avisos-actualizados@example.test", customer_email_enabled: true }]);

  await page.getByLabel("Casilla privada para avisos de pedidos").fill("cambio-sin-permiso@example.test");
  const captura = await capturarServerAction(page, () => page.getByRole("button", { name: "Guardar notificaciones" }).click());

  const contextoLectura = await browser.newContext({ baseURL: test.info().project.use.baseURL as string });
  const lectura = await contextoLectura.newPage();
  try {
    await loginAdminE2e(lectura, soloLectura);
    await lectura.goto("/admin/configuracion");
    await expect(lectura.getByLabel("Casilla privada para avisos de pedidos")).toHaveValue("avisos-actualizados@example.test");
    await expect(lectura.getByRole("button", { name: "Guardar notificaciones" })).toHaveCount(0);
    const respuesta = await enviarServerAction(lectura, captura, captura.body);
    expect(respuesta.status).toBe(200);
    expect(respuesta.text).toContain("No tenés permiso para hacer esto.");
  } finally { await contextoLectura.close(); }

  const publico = await page.request.get("/");
  expect(await publico.text()).not.toContain("avisos-actualizados@example.test");
  const { json: publicoSettings } = await rest("anon", "GET", "settings?select=*&id=eq.1");
  expect(JSON.stringify(publicoSettings)).not.toContain("avisos-actualizados@example.test");

});
