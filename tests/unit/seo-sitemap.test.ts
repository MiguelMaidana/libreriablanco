import { describe, expect, it, vi } from "vitest";
import { responderSitemap } from "@/app/sitemap.xml/route";
import { componerSitemap, leerTodasLasPaginas } from "@/services/seo-sitemap";

describe("sitemap", () => {
  it("incluye rutas fijas, categorías visibles y productos visibles, incluso no disponibles", async () => {
    const resultado = await componerSitemap(
      { vercelEnv: "production", siteUrl: "https://tienda.example/" },
      { categorias: async () => ["cuadernos"], productos: async () => ["publicado", "no-disponible"] },
    );
    expect(resultado.status).toBe(200);
    if (resultado.status !== 200) return;
    expect(resultado.urls).toEqual([
      "https://tienda.example", "https://tienda.example/tienda", "https://tienda.example/tienda?categoria=cuadernos",
      "https://tienda.example/producto/publicado", "https://tienda.example/producto/no-disponible", "https://tienda.example/contacto",
      "https://tienda.example/faq", "https://tienda.example/privacidad", "https://tienda.example/terminos-y-condiciones",
      "https://tienda.example/arrepentimiento", "https://tienda.example/libro-de-quejas",
    ]);
  });

  it("recorre páginas en orden estable y propaga errores de una página", async () => {
    const llamadas: number[] = [];
    const slugs = await leerTodasLasPaginas(async (desde) => {
      llamadas.push(desde);
      return desde === 0
        ? { slugs: Array.from({ length: 500 }, (_, index) => `p-${index}`), cantidad: 500 }
        : { slugs: ["p-500"], cantidad: 1 };
    });
    expect(llamadas).toEqual([0, 500]);
    expect(slugs).toHaveLength(501);
    await expect(leerTodasLasPaginas(async () => { throw new Error("fallo de lectura"); })).rejects.toThrow("fallo de lectura");
  });

  it("devuelve 404 fuera de producción antes de validar URL o consultar lectores", async () => {
    const lectores = { categorias: vi.fn(async () => []), productos: vi.fn(async () => []) };
    for (const vercelEnv of [undefined, "preview", "development"]) {
      for (const siteUrl of [undefined, "invalid", "https://tienda.example"]) {
        const response = await responderSitemap({ vercelEnv, siteUrl }, lectores);
        expect(response.status).toBe(404);
        expect(await response.text()).toBe("");
      }
    }
    expect(lectores.categorias).not.toHaveBeenCalled();
    expect(lectores.productos).not.toHaveBeenCalled();
  });

  it.each([undefined, "invalid", "https://tienda.example/subruta"])("responde 5xx por URL inválida en producción: %s", async (siteUrl) => {
    const lectores = { categorias: vi.fn(async () => []), productos: vi.fn(async () => []) };
    const response = await responderSitemap({ vercelEnv: "production", siteUrl }, lectores);
    expect(response.status).toBe(503);
    expect(await response.text()).toBe("");
    expect(lectores.categorias).not.toHaveBeenCalled();
  });

  it("responde 5xx sin XML ante una falla de catálogo", async () => {
    const consola = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await responderSitemap({ vercelEnv: "production", siteUrl: "https://tienda.example" }, {
      categorias: async () => { throw new Error("fallo de categorías"); },
      productos: async () => [],
    });
    expect(response.status).toBe(503);
    expect(await response.text()).toBe("");
    consola.mockRestore();
  });
});
