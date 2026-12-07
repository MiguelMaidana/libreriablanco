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

// CA-15 (carrito-checkout): las tablas de la compra no se leen ni se escriben con la clave anónima.
test.describe("CA-15 tablas de la compra con la clave anon", () => {
  const tablasCompra = [
    { nombre: "customers", cuerpo: { first_name: "x", last_name: "y", email: "intruso@e2e.example", phone: "1" } },
    { nombre: "orders", cuerpo: { order_number: "LB-1", total: 1 } },
    { nombre: "order_items", cuerpo: { product_name_snapshot: "x", unit_price: 1, quantity: 1 } },
    { nombre: "withdrawal_requests", cuerpo: { confirmation_code: "ARR-AAAAAAAA", order_number_entered: "LB-1", email: "a@e2e.example" } },
  ];

  for (const tabla of tablasCompra) {
    test(`${tabla.nombre}: ni se lee ni se escribe`, async () => {
      const lectura = await rest("anon", "GET", `${tabla.nombre}?select=*`);
      expect(lectura.status, "GET").toBeGreaterThanOrEqual(400);

      const insercion = await rest("anon", "POST", tabla.nombre, tabla.cuerpo);
      expect(insercion.status, "POST").toBeGreaterThanOrEqual(400);

      const modificacion = await rest("anon", "PATCH", `${tabla.nombre}?id=not.is.null`, { updated_at: "2026-01-01T00:00:00Z" });
      expect(modificacion.status, "PATCH").toBeGreaterThanOrEqual(400);

      const borrado = await rest("anon", "DELETE", `${tabla.nombre}?id=not.is.null`);
      expect(borrado.status, "DELETE").toBeGreaterThanOrEqual(400);
    });
  }

  test("rpc/create_order está denegada para anon", async () => {
    const respuesta = await rest("anon", "POST", "rpc/create_order", {
      p_client_request_id: "00000000-0000-4000-8000-000000000000",
      p_contact: {},
      p_billing: null,
      p_items: [],
      p_subtotal: 1,
      p_total: 1,
    });
    expect(respuesta.status).toBeGreaterThanOrEqual(400);
  });

  test("las columnas nuevas de settings se leen pero no se escriben", async () => {
    const lectura = await rest("anon", "GET", "settings?select=transfer_alias,pickup_text,whatsapp_proof_template");
    expect(lectura.status).toBe(200);
    expect(filas(lectura.json)).toHaveLength(1);

    const modificacion = await rest("anon", "PATCH", "settings?id=eq.1", { transfer_alias: "intruso" });
    expect(modificacion.status, "PATCH").toBeGreaterThanOrEqual(400);

    const despues = await rest("anon", "GET", "settings?select=transfer_alias");
    expect(filas(despues.json)).toEqual([{ transfer_alias: "libreria.blanco.ejemplo" }]);
  });
});

test.describe("CA-20 tablas administrativas sin acceso público", () => {
  const tablasAdmin = ["roles", "permissions", "role_permissions", "admin_profiles", "audit_logs"];

  for (const tabla of tablasAdmin) {
    test(`${tabla}: anon no puede leer ni modificar`, async () => {
      const lectura = await rest("anon", "GET", `${tabla}?select=*`);
      expect(lectura.status).toBeGreaterThanOrEqual(400);
      const escritura = await rest("anon", "POST", tabla, {});
      expect(escritura.status).toBeGreaterThanOrEqual(400);
      const cambio = await rest("anon", "PATCH", `${tabla}?id=not.is.null`, {});
      expect(cambio.status).toBeGreaterThanOrEqual(400);
      const borrado = await rest("anon", "DELETE", `${tabla}?id=not.is.null`);
      expect(borrado.status).toBeGreaterThanOrEqual(400);
    });
  }

  test("rpc/admin_create_role está denegada para anon", async () => {
    const respuesta = await rest("anon", "POST", "rpc/admin_create_role", { p_actor: null, p_name: "x", p_permissions: [] });
    expect(respuesta.status).toBeGreaterThanOrEqual(400);
  });
});

// admin-catalogo: costo, historial de precios y reservas de subida no se tocan con la clave anónima;
// las fotos solo se leen de productos visibles y nunca se escriben.
test.describe("admin-catalogo: tablas nuevas con la clave anon", () => {
  const tablasSinAcceso = [
    { nombre: "product_costs", cuerpo: { product_id: "00000000-0000-4000-8000-000000000000", cost: 1 } },
    { nombre: "product_price_history", cuerpo: { product_id: "00000000-0000-4000-8000-000000000000", field: "PRICE", new_value: 1 } },
    { nombre: "product_image_uploads", cuerpo: { path: "productos/00000000-0000-4000-8000-000000000000.png" } },
  ];

  for (const tabla of tablasSinAcceso) {
    test(`${tabla.nombre}: anon no puede leer ni escribir`, async () => {
      const lectura = await rest("anon", "GET", `${tabla.nombre}?select=*`);
      expect(lectura.status, "GET").toBeGreaterThanOrEqual(400);
      const insercion = await rest("anon", "POST", tabla.nombre, tabla.cuerpo);
      expect(insercion.status, "POST").toBeGreaterThanOrEqual(400);
      const cambio = await rest("anon", "PATCH", `${tabla.nombre}?product_id=not.is.null`, {});
      expect(cambio.status, "PATCH").toBeGreaterThanOrEqual(400);
      const borrado = await rest("anon", "DELETE", `${tabla.nombre}?product_id=not.is.null`);
      expect(borrado.status, "DELETE").toBeGreaterThanOrEqual(400);
    });
  }

  test("product_images: se leen solo las fotos de productos visibles y no se escribe", async () => {
    const lectura = await rest("anon", "GET", "product_images?select=product_id,path");
    expect(lectura.status).toBe(200);
    const visibles = await rest("anon", "GET", "products?select=id");
    const idsVisibles = new Set(filas(visibles.json).map((fila) => String(fila.id)));
    for (const foto of filas(lectura.json)) expect(idsVisibles.has(String(foto.product_id)), "foto de un producto oculto").toBe(true);

    const insercion = await rest("anon", "POST", "product_images", { product_id: "00000000-0000-4000-8000-000000000000", path: "productos/x.png" });
    expect(insercion.status, "POST").toBeGreaterThanOrEqual(400);
    const cambio = await rest("anon", "PATCH", "product_images?id=not.is.null", { alt_text: "x" });
    expect(cambio.status, "PATCH").toBeGreaterThanOrEqual(400);
    const borrado = await rest("anon", "DELETE", "product_images?id=not.is.null");
    expect(borrado.status, "DELETE").toBeGreaterThanOrEqual(400);
  });

  test("las columnas de costo no existen en la vista pública y las funciones admin_catalog_* están denegadas", async () => {
    const vista = await rest("anon", "GET", "catalog_products?select=cost");
    expect(vista.status).toBeGreaterThanOrEqual(400);
    const productos = await rest("anon", "GET", "products?select=cost");
    expect(productos.status).toBeGreaterThanOrEqual(400);
    const funcion = await rest("anon", "POST", "rpc/admin_catalog_create_category", { p_actor: null, p_input: {} });
    expect(funcion.status).toBeGreaterThanOrEqual(400);
    const vistaAdmin = await rest("anon", "GET", "admin_products_view?select=id");
    expect(vistaAdmin.status).toBeGreaterThanOrEqual(400);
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
