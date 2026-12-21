import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { descripcionProducto, metadataPagina, metadataTienda } from "@/lib/seo/metadatos";
import { DatosNoDisponibles } from "@/components/shared/DatosNoDisponibles";

const entorno = { vercelEnv: "production", siteUrl: "https://tienda.example/" };

describe("metadata SEO", () => {
  it("genera metadata propia, canonical absoluto, Open Graph y Twitter", () => {
    const metadata = metadataPagina({ entorno, ruta: "/faq", titulo: "Preguntas frecuentes", descripcion: "Ayuda" });
    expect(metadata.title).toBe("Preguntas frecuentes");
    expect(metadata.description).toBe("Ayuda");
    expect(metadata.alternates?.canonical).toBe("https://tienda.example/faq");
    expect(metadata.openGraph).toMatchObject({ url: "https://tienda.example/faq", title: "Preguntas frecuentes", description: "Ayuda" });
    expect(metadata.twitter).toMatchObject({ card: "summary_large_image" });
    expect(metadata.robots).toEqual({ index: true, follow: true });
  });

  it("usa la imagen genérica heredada cuando no hay una imagen propia", () => {
    const metadata = metadataPagina({ entorno, ruta: "/tienda", titulo: "Tienda", descripcion: "Catálogo", imagenGenerica: "https://tienda.example/opengraph-image-abc123" });
    expect(metadata.openGraph?.images).toEqual([{ url: "https://tienda.example/opengraph-image-abc123", width: 1200, height: 630, alt: "Librería Blanco" }]);
    expect(metadata.twitter?.images).toEqual(["https://tienda.example/opengraph-image-abc123"]);
  });

  it("conserva la foto propia del producto por encima de la imagen genérica", () => {
    const metadata = metadataPagina({ entorno, ruta: "/producto/a", titulo: "A", descripcion: "Producto", imagen: "/productos/a.webp", imagenGenerica: "https://tienda.example/opengraph-image-abc123" });
    expect(metadata.openGraph?.images).toEqual([{ url: "https://tienda.example/productos/a.webp", width: 1200, height: 630, alt: "Librería Blanco" }]);
  });

  it("normaliza solo la canónica y og:url del inicio al origen sin slash final", () => {
    const metadata = metadataPagina({ entorno: { vercelEnv: "production", siteUrl: "http://localhost:3000/" }, ruta: "/", titulo: "Librería Blanco", descripcion: "Tienda" });
    expect(metadata.alternates?.canonical).toBe("http://localhost:3000");
    expect(metadata.openGraph).toMatchObject({ url: "http://localhost:3000" });
    const tienda = metadataPagina({ entorno: { vercelEnv: "production", siteUrl: "http://localhost:3000/" }, ruta: "/tienda", titulo: "Tienda", descripcion: "Catálogo" });
    expect(tienda.alternates?.canonical).toBe("http://localhost:3000/tienda");
  });

  it.each([undefined, "invalid", "https://tienda.example/subruta", "https://u:p@tienda.example/"]) ("omits absolute metadata on invalid SITE_URL %s", (siteUrl) => {
    const metadata = metadataPagina({ entorno: { vercelEnv: "production", siteUrl }, ruta: "/", titulo: "Inicio", descripcion: "Descripción" });
    expect(metadata.alternates).toBeUndefined();
    expect(metadata.openGraph).toBeUndefined();
    expect(metadata.twitter).toBeUndefined();
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it.each(["preview", "development", undefined])("marca noindex en ambiente %s", (vercelEnv) => {
    expect(metadataPagina({ entorno: { vercelEnv, siteUrl: "https://tienda.example" }, ruta: "/", titulo: "Inicio", descripcion: "Desc" }).robots).toEqual({ index: false, follow: false });
  });

  it("canónica de variantes de tienda conserva solo la categoría efectiva y marca filtros no indexables", () => {
    const categoria = metadataPagina({ entorno, ruta: "/tienda?categoria=cuadernos", titulo: "Cuadernos | Librería Blanco", descripcion: "Cuadernos", noindex: true });
    expect(categoria.alternates?.canonical).toBe("https://tienda.example/tienda?categoria=cuadernos");
    expect(categoria.robots).toEqual({ index: false, follow: false });
  });

  it("cubre búsqueda, orden y página con y sin categoría efectiva", () => {
    for (const filtro of [{ q: "lapiz" }, { orden: "precio-asc" }, { pagina: "2" }]) {
      for (const categoria of [undefined, "cuadernos"]) {
        const resultado = metadataTienda({ entorno, crudos: { ...filtro, ...(categoria ? { categoria } : {}) }, categorias: [{ slug: "cuadernos", name: "Cuadernos" }] });
        const canonical = categoria ? "https://tienda.example/tienda?categoria=cuadernos" : "https://tienda.example/tienda";
        expect(resultado.metadata.alternates?.canonical).toBe(canonical);
        expect(resultado.metadata.robots).toEqual({ index: false, follow: false });
      }
    }
  });

  it("toma la primera categoría repetida y canonicaliza una categoría desconocida a tienda", () => {
    const categorias = [{ slug: "cuadernos", name: "Cuadernos" }, { slug: "escritura", name: "Escritura" }];
    const repetida = metadataTienda({ entorno, crudos: { categoria: ["cuadernos", "escritura"] }, categorias });
    expect(repetida.metadata.alternates?.canonical).toBe("https://tienda.example/tienda?categoria=cuadernos");
    const desconocida = metadataTienda({ entorno, crudos: { categoria: "inexistente" }, categorias });
    expect(desconocida.metadata.alternates?.canonical).toBe("https://tienda.example/tienda");
    expect(desconocida.metadata.robots).toEqual({ index: false, follow: false });
  });

  it("usa título absoluto de producto y descripción de respaldo", () => {
    const metadata = metadataPagina({ entorno, ruta: "/producto/a", titulo: "A — Cuadernos | Librería Blanco", tituloAbsoluto: true, descripcion: descripcionProducto("A", "Cuadernos", null) });
    expect(metadata.title).toEqual({ absolute: "A — Cuadernos | Librería Blanco" });
    expect(metadata.description).toBe("A de Cuadernos en Librería Blanco.");
  });

  it("deja los robots en metadata y el mensaje de datos no disponibles no agrega una segunda etiqueta", () => {
    const html = renderToStaticMarkup(createElement(DatosNoDisponibles, {}));
    expect(html).not.toContain('<meta name="robots"');
    expect(metadataPagina({ entorno, ruta: "/faq", titulo: "Preguntas frecuentes", descripcion: "Ayuda", noindex: true }).robots).toEqual({ index: false, follow: false });
    expect(html).not.toContain("nofollow");
  });

  it.each(["production", "preview", "development", undefined])("mantiene noindex en error de datos en %s", (vercelEnv) => {
    expect(metadataPagina({ entorno: { vercelEnv, siteUrl: "https://tienda.example" }, ruta: "/tienda", titulo: "Tienda", descripcion: "Catálogo", noindex: true }).robots).toEqual({ index: false, follow: false });
  });
});
