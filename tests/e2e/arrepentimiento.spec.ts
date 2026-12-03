import { expect, test, type Page } from "@playwright/test";
import { TEXTOS_COMPRA, textoDeWhatsApp } from "./datos-ejemplo";
import {
  emailPrueba,
  limpiarDatosDePrueba,
  llenarCampoTrampa,
  modificar,
  NOMBRE_CAMPO_TRAMPA,
  restaurarSettings,
  solicitudesDe,
} from "./helpers/pedidos";
import { exigirSupabaseLocal } from "./helpers/supabase-local";

// Proyecto "mutaciones": guarda solicitudes de arrepentimiento en la base LOCAL y las limpia (dominio @e2e.example).

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

test.beforeAll(async () => {
  exigirSupabaseLocal();
  await limpiarDatosDePrueba();
});

test.afterAll(async () => {
  await limpiarDatosDePrueba();
  await restaurarSettings();
});

const PATRON_CODIGO = /^ARR-[A-HJ-KM-NP-Z2-9]{8}$/;

async function completar(page: Page, datos: { numeroPedido: string; email: string; motivo?: string }): Promise<void> {
  await page.getByLabel("Número de pedido").fill(datos.numeroPedido);
  await page.getByLabel("Email con el que compraste").fill(datos.email);
  if (datos.motivo) await page.getByLabel("Motivo").fill(datos.motivo);
}

test.describe("CA-14 botón de arrepentimiento", () => {
  test("un envío válido guarda la solicitud y muestra el código con el enlace de WhatsApp", async ({ page }) => {
    const email = emailPrueba("arrepentimiento");
    await page.goto("/arrepentimiento");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Botón de arrepentimiento");
    await completar(page, { numeroPedido: "LB-1001", email, motivo: "Ya no lo necesito (prueba e2e)" });
    await page.getByRole("button", { name: "Enviar solicitud" }).click();

    const codigo = page.getByTestId("codigo-constancia");
    await expect(codigo).toBeVisible();
    const texto = (await codigo.innerText()).trim();
    expect(texto).toMatch(PATRON_CODIGO);
    await expect(page.getByText("Guardá este código")).toBeVisible();

    const enlace = page.getByRole("link", { name: "Avisarnos por WhatsApp" });
    expect(textoDeWhatsApp(await enlace.getAttribute("href"))).toBe(
      `Hola, solicité el botón de arrepentimiento. Código de constancia: ${texto}.`,
    );

    const solicitudes = await solicitudesDe(email);
    expect(solicitudes).toHaveLength(1);
    expect(solicitudes[0].confirmation_code).toBe(texto);
    expect(solicitudes[0].order_number_entered).toBe("LB-1001");
    expect(solicitudes[0].reason).toBe("Ya no lo necesito (prueba e2e)");
  });

  test("con un número de pedido inexistente la respuesta tiene la misma forma", async ({ page }) => {
    const email = emailPrueba("inexistente");
    await page.goto("/arrepentimiento");
    await completar(page, { numeroPedido: "LB-99999999", email });
    await page.getByRole("button", { name: "Enviar solicitud" }).click();

    await expect(page.getByRole("heading", { name: "Recibimos tu solicitud" })).toBeVisible();
    expect((await page.getByTestId("codigo-constancia").innerText()).trim()).toMatch(PATRON_CODIGO);
    await expect(page.getByRole("link", { name: "Avisarnos por WhatsApp" })).toBeVisible();
    expect(await solicitudesDe(email)).toHaveLength(1);
  });

  test("campos vacíos, email inválido y motivo excedido muestran errores por campo y no guardan nada", async ({ page }) => {
    const email = emailPrueba("invalido");
    await page.goto("/arrepentimiento");

    await page.getByRole("button", { name: "Enviar solicitud" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Revisá los datos marcados" })).toBeVisible();
    await expect(page.locator("#numeroPedido-error")).toHaveText(/Completá/);
    await expect(page.locator("#numeroPedido")).toBeFocused();
    await expect(page.locator("#numeroPedido")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#numeroPedido")).toHaveAttribute("aria-describedby", /numeroPedido-error/);

    await completar(page, { numeroPedido: "LB-1001", email: "no-es-email", motivo: "x".repeat(1200) });
    await page.getByRole("button", { name: "Enviar solicitud" }).click();
    await expect(page.locator("#email-error")).toContainText("email válido");
    await expect(page.locator("#motivo-error")).toContainText("demasiado largo");
    await expect(page.getByTestId("codigo-constancia")).toHaveCount(0);

    expect(await solicitudesDe("no-es-email")).toHaveLength(0);
    expect(await solicitudesDe(email)).toHaveLength(0);
  });

  test("sin número de WhatsApp se registra y se muestra el código sin enlace", async ({ page }) => {
    const email = emailPrueba("sinwa");
    try {
      await modificar("settings?id=eq.1", { whatsapp_number: null });
      await page.goto("/arrepentimiento");
      await completar(page, { numeroPedido: "LB-1002", email });
      await page.getByRole("button", { name: "Enviar solicitud" }).click();
      await expect(page.getByTestId("codigo-constancia")).toBeVisible();
      await expect(page.getByRole("link", { name: "Avisarnos por WhatsApp" })).toHaveCount(0);
      expect(await solicitudesDe(email)).toHaveLength(1);
    } finally {
      await restaurarSettings();
    }
  });
});

test.describe("R-A9 y CA-18 campo trampa, accesibilidad y responsive", () => {
  test("el campo trampa lleno por un script no crea la solicitud y no revela el motivo", async ({ page }) => {
    const email = emailPrueba("bot");
    await page.goto("/arrepentimiento");
    await completar(page, { numeroPedido: "LB-1001", email });
    await llenarCampoTrampa(page, "soy un bot");
    await page.getByRole("button", { name: "Enviar solicitud" }).click();

    await expect(page.getByRole("alert").filter({ hasText: TEXTOS_COMPRA.errorAmigable })).toBeVisible();
    await expect(page.getByTestId("codigo-constancia")).toHaveCount(0);
    expect(await page.locator("main").innerText()).not.toMatch(/trampa|spam|robot|soy un bot/i);
    expect(await solicitudesDe(email)).toHaveLength(0);
  });

  for (const viewport of [
    { nombre: "mobile 375 px", ancho: 375, alto: 812 },
    { nombre: "desktop 1280 px", ancho: 1280, alto: 800 },
  ]) {
    test(`labels, campo trampa fuera de la accesibilidad y sin desborde (${viewport.nombre})`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.ancho, height: viewport.alto });
      await page.goto("/arrepentimiento");

      const sinLabel = await page.evaluate((trampa) => {
        const campos = Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("form input, form textarea"));
        return campos
          .filter((campo) => campo.name !== trampa && campo.getClientRects().length > 0)
          .filter((campo) => (campo.labels?.length ?? 0) === 0)
          .map((campo) => campo.id || campo.name);
      }, NOMBRE_CAMPO_TRAMPA);
      expect(sinLabel).toEqual([]);

      const trampa = page.locator(`input[name="${NOMBRE_CAMPO_TRAMPA}"]`);
      await expect(trampa).toHaveAttribute("tabindex", "-1");
      await expect(trampa).toHaveAttribute("autocomplete", "off");
      await expect(trampa.locator("xpath=..")).toHaveAttribute("aria-hidden", "true");
      await expect(page.getByRole("textbox", { name: NOMBRE_CAMPO_TRAMPA })).toHaveCount(0);

      await page.locator("#numeroPedido").focus();
      for (let paso = 0; paso < 6; paso += 1) {
        await page.keyboard.press("Tab");
        expect(await page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.name ?? "")).not.toBe(NOMBRE_CAMPO_TRAMPA);
      }

      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  }
});
