import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JsonLd } from "@/components/seo/JsonLd";
import { jsonLdBreadcrumb, jsonLdProducto, jsonLdStore, serializarJsonLd } from "@/lib/seo/json-ld";
import type { ProductoDetalle } from "@/types/catalogo";

const producto: ProductoDetalle = {
  id: "1", slug: "cuaderno", name: "Cuaderno", brand: null, image_path: null, price: 1500, promo_price: null,
  effective_price: 1234.5, is_offer: false, is_new: false, is_available: true, has_variants: false,
  category_name: "Cuadernos", category_icon: null, description: null, sku: null, category_slug: "cuadernos", author: null, publisher: null, isbn: null,
};

describe("JSON-LD", () => {
  it("usa precio efectivo numérico, moneda y disponibilidad", () => {
    expect(jsonLdProducto(producto, null).offers).toMatchObject({ priceCurrency: "ARS", price: 1234.5, availability: "https://schema.org/InStock" });
    expect(jsonLdProducto({ ...producto, is_available: false }, null).offers.availability).toBe("https://schema.org/OutOfStock");
  });

  it("construye Store solo si hay dirección o teléfono, sin interpretar horarios", () => {
    expect(jsonLdStore({ store_name: "Librería Blanco", address: "Murguiondo", phone: null })).toMatchObject({ "@type": "Store", address: { streetAddress: "Murguiondo" } });
    expect(jsonLdStore({ store_name: "Librería Blanco", address: null, phone: "112233" })).toMatchObject({ telephone: "112233" });
    expect(jsonLdStore({ store_name: "Librería Blanco", address: " ", phone: null })).toBeNull();
    expect(jsonLdStore({ store_name: "Librería Blanco", address: null, phone: null })).toBeNull();
  });

  it("serializa migas y escapa cualquier `<` antes de insertar JSON", () => {
    const crumbs = jsonLdBreadcrumb([{ nombre: "Inicio", url: "https://tienda.example/" }, { nombre: "Cuadernos", url: "https://tienda.example/tienda?categoria=cuadernos" }]);
    expect(crumbs.itemListElement).toHaveLength(2);
    const nombre = "</script><script>alert(1)</script>\u2028\u2029";
    const serializado = serializarJsonLd({ nombre });
    expect(serializado).not.toContain("</script>");
    expect(JSON.parse(serializado).nombre).toBe(nombre);
  });

  it("el componente JsonLd escapa `<` en texto malicioso antes de renderizar el script", () => {
    const html = renderToStaticMarkup(createElement(JsonLd, { datos: { name: "</script><script>alert(1)</script>" } }));
    expect(html).toContain("\\u003c/script>\\u003cscript>alert(1)\\u003c/script>");
    expect(html).not.toContain("</script><script>");
  });
});
