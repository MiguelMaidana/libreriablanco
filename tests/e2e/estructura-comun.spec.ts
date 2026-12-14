import { expect, test } from "@playwright/test";
import {
  BARRA_CORTA,
  BARRA_LARGA,
  MENSAJE_CONSULTA_GENERAL,
  ROJO_PRIMARIO,
  RUTAS_TIENDA,
  SETTINGS_EJEMPLO,
  textoDeWhatsApp,
} from "./datos-ejemplo";

const VIEWPORTS = [
  { nombre: "mobile 375 px", ancho: 375, alto: 812 },
  { nombre: "desktop 1280 px", ancho: 1280, alto: 800 },
] as const;

for (const viewport of VIEWPORTS) {
  for (const { ruta, menu } of RUTAS_TIENDA) {
    test.describe(`CA-01 estructura común en ${ruta} (${viewport.nombre})`, () => {
      test.use({ viewport: { width: viewport.ancho, height: viewport.alto } });

      test("barra informativa, encabezado, contacto y navegación activa", async ({ page }) => {
        await page.goto(ruta);

        // Barra informativa (RF-02): texto largo en desktop, corto en mobile; la parte de WhatsApp es un enlace wa.me.
        const barra = page.getByTestId("barra-informativa");
        await expect(barra).toBeVisible();
        await expect(barra).toHaveText(viewport.ancho < 640 ? BARRA_CORTA : BARRA_LARGA, { useInnerText: true });
        const enlaceBarra = barra.getByRole("link");
        await expect(enlaceBarra).toHaveCount(1);
        await expect(enlaceBarra).toBeVisible();
        const hrefBarra = await enlaceBarra.getAttribute("href");
        expect(hrefBarra).toMatch(new RegExp(`^https://wa\\.me/${SETTINGS_EJEMPLO.whatsappNumber}\\?text=`));

        // Encabezado y navegación: en mobile la barra inferior reemplaza menú horizontal y flotante.
        await expect(page.getByRole("banner")).toBeVisible();
        if (viewport.ancho < 768) {
          const navegacion = page.getByTestId("navegacion-inferior");
          await expect(navegacion).toBeVisible();
          await expect(page.getByRole("navigation", { name: "Principal", exact: true })).toBeHidden();
          const itemMobile = ruta === "/" ? "Inicio" : ruta === "/tienda" || ruta.startsWith("/producto/") ? "Tienda" : "Más";
          const activoMobile = itemMobile === "Más"
            ? navegacion.getByRole("button", { name: "Más" })
            : navegacion.getByRole("link", { name: itemMobile, exact: true });
          await expect(activoMobile).toHaveAttribute("aria-current", "page");
          await expect(activoMobile).toHaveCSS("color", ROJO_PRIMARIO);

          const flotante = page.getByTestId("whatsapp-flotante");
          await expect(flotante).toBeHidden();
          const pie = page.getByRole("contentinfo");
          await expect(pie).toBeVisible();

          const enlaceWhatsApp = navegacion.getByRole("link", { name: "WhatsApp" });
          await expect(enlaceWhatsApp).toBeVisible();
          const hrefWhatsApp = await enlaceWhatsApp.getAttribute("href");
          expect(hrefWhatsApp).toMatch(new RegExp(`^https://wa\\.me/${SETTINGS_EJEMPLO.whatsappNumber}\\?text=`));
          expect(textoDeWhatsApp(hrefWhatsApp)).toBe(MENSAJE_CONSULTA_GENERAL);
          expect(hrefWhatsApp).toContain(encodeURIComponent(MENSAJE_CONSULTA_GENERAL));

          await navegacion.getByRole("button", { name: "Más" }).click();
          const panelMas = page.getByRole("dialog", { name: "Más" });
          await expect(panelMas).toBeVisible();
          await expect(panelMas).toContainText(SETTINGS_EJEMPLO.storeName);
          await expect(panelMas).toContainText(SETTINGS_EJEMPLO.address);
          await expect(panelMas).toContainText(SETTINGS_EJEMPLO.openingHours);
          await expect(panelMas.getByRole("link", { name: SETTINGS_EJEMPLO.phone })).toHaveAttribute("href", SETTINGS_EJEMPLO.phoneHref);
          for (const [nombre, url] of [
            ["Facebook", SETTINGS_EJEMPLO.facebookUrl],
            ["Instagram", SETTINGS_EJEMPLO.instagramUrl],
          ] as const) {
            const red = panelMas.getByRole("link", { name: nombre });
            await expect(red).toHaveAttribute("href", url);
            expect(url.startsWith("https://")).toBe(true);
            await expect(red).toHaveAttribute("rel", /noopener/);
          }
          await expect(panelMas.getByRole("link", { name: "Botón de arrepentimiento" })).toHaveAttribute("href", "/arrepentimiento");
        } else {
          const menuPrincipal = page.getByRole("navigation", { name: "Principal", exact: true });
          await expect(menuPrincipal).toBeVisible();
          const activo = menuPrincipal.getByRole("link", { name: menu, exact: true });
          await expect(activo).toHaveCSS("color", ROJO_PRIMARIO);
          if (ruta.startsWith("/producto/")) {
            // "Tienda" se pinta activa en el detalle, pero la página actual no es exactamente /tienda.
            await expect(activo).not.toHaveAttribute("aria-current", "page");
          } else {
            await expect(activo).toHaveAttribute("aria-current", "page");
          }
          // Un ítem inactivo no va en rojo.
          const otro = menuPrincipal.getByRole("link", { name: menu === "Contacto" ? "Inicio" : "Contacto", exact: true });
          await expect(otro).not.toHaveCSS("color", ROJO_PRIMARIO);

          // Botón flotante de WhatsApp (RF-04)
          const flotante = page.getByTestId("whatsapp-flotante");
          await expect(flotante).toBeVisible();
          const hrefFlotante = await flotante.getAttribute("href");
          expect(hrefFlotante).toMatch(/^https:\/\/wa\.me\/\d+\?text=/);
          expect(textoDeWhatsApp(hrefFlotante)).toBe(MENSAJE_CONSULTA_GENERAL);
          expect(hrefFlotante).toContain(encodeURIComponent(MENSAJE_CONSULTA_GENERAL));

          // Footer (RF-03) con los valores de ejemplo
          const pie = page.getByRole("contentinfo");
          await expect(pie).toBeVisible();
          await expect(pie).toContainText(SETTINGS_EJEMPLO.storeName);
          await expect(pie).toContainText(SETTINGS_EJEMPLO.branchName);
          await expect(pie).toContainText(SETTINGS_EJEMPLO.address);
          await expect(pie).toContainText(SETTINGS_EJEMPLO.openingHours);
          await expect(pie.getByRole("link", { name: SETTINGS_EJEMPLO.phone })).toHaveAttribute("href", SETTINGS_EJEMPLO.phoneHref);
          for (const [nombre, url] of [
            ["Facebook", SETTINGS_EJEMPLO.facebookUrl],
            ["Instagram", SETTINGS_EJEMPLO.instagramUrl],
          ] as const) {
            const red = pie.getByRole("link", { name: nombre });
            await expect(red).toHaveAttribute("href", url);
            expect(url.startsWith("https://")).toBe(true);
            await expect(red).toHaveAttribute("rel", /noopener/);
          }
          await expect(pie.getByRole("link", { name: "BOTÓN DE ARREPENTIMIENTO", exact: true })).toHaveAttribute("href", "/arrepentimiento");
          await expect(pie).toContainText(
            `© ${new Date().getFullYear()} Librería Blanco — Sucursal Murguiondo. Todos los derechos reservados.`,
          );
        }

        // Sin desborde horizontal
        const desborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(desborde).toBeLessThanOrEqual(0);
      });

      test("CA-17 landmarks, un solo h1, imágenes con alt y foco visible", async ({ page }) => {
        await page.goto(ruta);

        await expect(page.getByRole("banner")).toHaveCount(1);
        await expect(page.getByRole("main")).toHaveCount(1);
        if (viewport.ancho < 768) {
          await expect(page.getByTestId("navegacion-inferior")).toBeVisible();
          await expect(page.getByRole("contentinfo")).toHaveCount(1);
        } else {
          await expect(page.getByRole("contentinfo")).toHaveCount(1);
        }
        await expect(page.locator("h1")).toHaveCount(1);
        await expect(page.locator("img:not([alt])")).toHaveCount(0);

        await page.keyboard.press("Tab");
        const foco = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) return null;
          const estilo = getComputedStyle(el);
          return { estilo: estilo.outlineStyle, ancho: estilo.outlineWidth, sombra: estilo.boxShadow };
        });
        expect(foco).not.toBeNull();
        const visible = foco!.estilo !== "none" && foco!.ancho !== "0px";
        expect(visible || foco!.sombra !== "none").toBe(true);
      });
    });
  }
}
