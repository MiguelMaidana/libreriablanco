import { expect, test } from "@playwright/test";
import { PRODUCTOS } from "./datos-ejemplo";

const siteUrl = process.env.SITE_URL;
let siteUrlLocalValida = false;
try {
  const url = new URL(siteUrl ?? "");
  siteUrlLocalValida = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/" && !url.search && !url.hash && !url.username && !url.password;
} catch {
  siteUrlLocalValida = false;
}
test.skip(!siteUrlLocalValida, "E2E NO EJECUTADOS: SITE_URL local no está configurada como origen válido.");

const PAGINAS = ["/", "/tienda", "/contacto", "/faq", "/privacidad", "/terminos-y-condiciones", "/arrepentimiento", "/libro-de-quejas"];

test("páginas públicas entregan metadatos absolutos y tarjeta social", async ({ page }) => {
  for (const ruta of [...PAGINAS, `/producto/${PRODUCTOS.rivadavia.slug}`]) {
    const response = await page.goto(ruta);
    expect(response?.status(), ruta).toBe(200);
    await expect(page).not.toHaveTitle("");
    await expect(page.locator('head meta[name="description"]')).toHaveAttribute("content", /.+/);
    const canonical = await page.locator('head link[rel="canonical"]').getAttribute("href");
    const urlEsperada = ruta === "/" ? new URL(siteUrl!).origin : new URL(ruta, siteUrl).toString();
    expect(canonical).toBe(urlEsperada);
    for (const selector of ['head meta[property="og:url"]', 'head meta[property="og:image"]', 'head meta[name="twitter:card"]', 'head meta[name="twitter:image"]']) {
      await expect(page.locator(selector), `${ruta} ${selector}`).toHaveCount(1);
    }
    for (const selector of ['head meta[property="og:url"]', 'head meta[property="og:image"]', 'head meta[name="twitter:image"]']) {
      expect(new URL(await page.locator(selector).getAttribute("content") ?? "", siteUrl).origin).toBe(new URL(siteUrl!).origin);
    }
    expect(await page.locator('head meta[property="og:url"]').getAttribute("content")).toBe(urlEsperada);
    const imagen = await page.locator('head meta[property="og:image"]').getAttribute("content");
    const respuestaImagen = await page.request.get(imagen ?? "");
    expect(respuestaImagen.status(), ruta).toBe(200);
    expect(respuestaImagen.headers()["content-type"]).toContain("image/png");
  }
});

test("la ficha expone Product, Offer numérico y BreadcrumbList", async ({ page }) => {
  await page.goto(`/producto/${PRODUCTOS.rivadavia.slug}`);
  const jsonLd = await page.locator('head script[type="application/ld+json"], body script[type="application/ld+json"]').allTextContents();
  const product = jsonLd.map((texto) => JSON.parse(texto) as { "@type"?: string; offers?: { price?: unknown; priceCurrency?: string } }).find((dato) => dato["@type"] === "Product");
  const breadcrumbs = jsonLd.map((texto) => JSON.parse(texto) as { "@type"?: string }).find((dato) => dato["@type"] === "BreadcrumbList");
  expect(product?.offers?.priceCurrency).toBe("ARS");
  expect(typeof product?.offers?.price).toBe("number");
  expect(breadcrumbs).toBeDefined();
});

test("variantes de tienda canonizan solo ruta y categoría efectiva", async ({ page }) => {
  for (const suffix of ["?q=lapiz", "?orden=precio-asc", "?pagina=2", "?q=lapiz&categoria=cuadernos", "?orden=precio-asc&categoria=cuadernos", "?pagina=2&categoria=cuadernos"]) {
    await page.goto(`/tienda${suffix}`);
    const rutaCanonica = suffix.includes("categoria=") ? "/tienda?categoria=cuadernos" : "/tienda";
    expect(await page.locator('head link[rel="canonical"]').getAttribute("href")).toBe(new URL(rutaCanonica, siteUrl).toString());
  }
});

test("rutas privadas no se indexan y el producto inexistente conserva 404", async ({ page }) => {
  for (const ruta of ["/admin", "/carrito", "/checkout", "/compra-exitosa"]) {
    await page.goto(ruta);
    await expect(page.locator('head meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  }
  const inexistente = await page.goto("/producto/seo-producto-inexistente-e2e");
  expect(inexistente?.status()).toBe(404);
});

test("sitemap responde 404 fuera de producción", async ({ request }) => {
  const response = await request.get("/sitemap.xml");
  expect(response.status()).toBe(404);
  expect(await response.text()).toBe("");
});
