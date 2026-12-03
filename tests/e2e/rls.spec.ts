import { expect, test } from "@playwright/test";
import { rest } from "./helpers/supabase-local";
import { CATEGORIAS_VISIBLES, SETTINGS_EJEMPLO, SLUG_CATEGORIA_INACTIVA, SLUGS_OCULTOS, TOTAL_VISIBLES } from "./datos-ejemplo";

// CA-11: con la clave anónima (por REST) solo se leen datos visibles y no se puede escribir.
// Usa solo la clave `anon`: las escrituras se intentan y deben ser rechazadas.

function filas(json: unknown): Array<Record<string, unknown>> {
  return Array.isArray(json) ? (json as Array<Record<string, unknown>>) : [];
}

test.describe("CA-11 lecturas con la clave anon", () => {
  test("no se leen productos no publicados, inactivos ni de categorías inactivas", async () => {
    const lista = SLUGS_OCULTOS.join(",");
    const productos = await rest("anon", "GET", `products?select=slug&slug=in.(${lista})`);
    expect(productos.status).toBe(200);
    expect(filas(productos.json)).toEqual([]);

    const vista = await rest("anon", "GET", `catalog_products?select=slug&slug=in.(${lista})`);
    expect(vista.status).toBe(200);
    expect(filas(vista.json)).toEqual([]);
  });

  test("solo se ven los 29 productos visibles", async () => {
    const productos = await rest("anon", "GET", "products?select=slug");
    expect(filas(productos.json)).toHaveLength(TOTAL_VISIBLES);
    const vista = await rest("anon", "GET", "catalog_products?select=slug");
    expect(filas(vista.json)).toHaveLength(TOTAL_VISIBLES);
  });

  test("no se lee la categoría inactiva y sí las 8 activas", async () => {
    const inactiva = await rest("anon", "GET", `categories?select=slug&slug=eq.${SLUG_CATEGORIA_INACTIVA}`);
    expect(filas(inactiva.json)).toEqual([]);
    const activas = await rest("anon", "GET", "categories?select=slug");
    expect(filas(activas.json)).toHaveLength(CATEGORIAS_VISIBLES.length);
  });

  test("las variantes de productos visibles se leen y la configuración es pública", async () => {
    const variantes = await rest("anon", "GET", "product_variants?select=id");
    expect(filas(variantes.json)).toHaveLength(9);
    const configuracion = await rest("anon", "GET", "settings?select=store_name,whatsapp_number");
    expect(filas(configuracion.json)).toEqual([
      { store_name: SETTINGS_EJEMPLO.storeName, whatsapp_number: SETTINGS_EJEMPLO.whatsappNumber },
    ]);
  });
});

test.describe("CA-11 escrituras con la clave anon", () => {
  const tablas: Array<{ nombre: string; cuerpo: Record<string, unknown>; filtro: string; cambio: Record<string, unknown> }> = [
    { nombre: "categories", cuerpo: { slug: "intruso", name: "Intruso" }, filtro: "slug=eq.cuadernos", cambio: { name: "Hackeada" } },
    { nombre: "products", cuerpo: { slug: "intruso", name: "Intruso", price: 1 }, filtro: "slug=eq.carpeta-n3", cambio: { price: 1 } },
    {
      nombre: "product_variants",
      cuerpo: { attribute_name: "Tipo", value: "Intruso" },
      filtro: "attribute_name=eq.Tipo",
      cambio: { value: "Hackeada" },
    },
    { nombre: "settings", cuerpo: { id: 2, store_name: "x" }, filtro: "id=eq.1", cambio: { hero_title: "Hackeado" } },
    { nombre: "catalog_products", cuerpo: { slug: "intruso" }, filtro: "slug=eq.carpeta-n3", cambio: { name: "Hackeado" } },
  ];

  for (const tabla of tablas) {
    test(`POST, PATCH y DELETE rechazados en ${tabla.nombre}`, async () => {
      const insercion = await rest("anon", "POST", tabla.nombre, tabla.cuerpo);
      expect(insercion.status, "POST").toBeGreaterThanOrEqual(400);

      const modificacion = await rest("anon", "PATCH", `${tabla.nombre}?${tabla.filtro}`, tabla.cambio);
      expect(modificacion.status, "PATCH").toBeGreaterThanOrEqual(400);

      const borrado = await rest("anon", "DELETE", `${tabla.nombre}?${tabla.filtro}`);
      expect(borrado.status, "DELETE").toBeGreaterThanOrEqual(400);
    });
  }

  test("después de los intentos los datos siguen intactos", async () => {
    const configuracion = await rest("anon", "GET", "settings?select=hero_title");
    expect(filas(configuracion.json)).toEqual([{ hero_title: SETTINGS_EJEMPLO.heroTitle }]);
    const productos = await rest("anon", "GET", "products?select=slug");
    expect(filas(productos.json)).toHaveLength(TOTAL_VISIBLES);
    const variantes = await rest("anon", "GET", "product_variants?select=id");
    expect(filas(variantes.json)).toHaveLength(9);
  });
});
