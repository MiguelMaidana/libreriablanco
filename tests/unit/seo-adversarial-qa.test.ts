import { describe, expect, it } from "vitest";
import { componerSitemap, xmlSitemap } from "@/services/seo-sitemap";

describe("QA cruzado SEO: límites de URL del sitemap", () => {
  it("codifica slugs en URL y escapa delimitadores al producir XML", async () => {
    const resultado = await componerSitemap(
      { vercelEnv: "production", siteUrl: "https://tienda.example/" },
      {
        categorias: async () => ["arte & diseño"],
        productos: async () => ["cuaderno <edición>"],
      },
    );

    expect(resultado.status).toBe(200);
    if (resultado.status !== 200) return;

    const categoria = resultado.urls.find((url) => url.includes("categoria="));
    const producto = resultado.urls.find((url) => url.includes("/producto/"));
    expect(categoria).toBe("https://tienda.example/tienda?categoria=arte%20%26%20dise%C3%B1o");
    expect(producto).toBe("https://tienda.example/producto/cuaderno%20%3Cedici%C3%B3n%3E");

    const xml = xmlSitemap(["https://tienda.example/tienda?categoria=arte&diseño"]);
    expect(xml).toContain("https://tienda.example/tienda?categoria=arte&amp;diseño");
    expect(xml).not.toContain("<edici\u00f3n>");
  });
});
