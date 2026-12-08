import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { exigirSupabaseLocal, rest } from "./helpers/supabase-local";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

type Fila = Record<string, unknown>;

function filas(value: unknown): Fila[] { return Array.isArray(value) ? value as Fila[] : []; }

test("MMAIL-E2E-02: dos RPC HTTP concurrentes con la misma clave crean un único pedido", async () => {
  exigirSupabaseLocal();
  const productoResponse = await rest("anon", "GET", "catalog_products?select=id,name,effective_price&is_available=eq.true&limit=1");
  expect(productoResponse.status).toBe(200);
  const product = filas(productoResponse.json)[0];
  expect(product).toBeTruthy();

  const requestId = randomUUID();
  const email = `mail-concurrencia-${requestId}@e2e.example`;
  const unitPrice = Number(product.effective_price);
  const item = { product_id: product.id, variant_id: null, product_name: product.name, sku: null,
    variant_attribute: null, variant_value: null, unit_price: unitPrice, quantity: 1 };
  const body = {
    p_client_request_id: requestId,
    p_contact: { first_name: "Prueba", last_name: "Concurrencia", email, phone: "1155550000" },
    p_billing: null, p_items: [item], p_subtotal: unitPrice, p_total: unitPrice,
  };

  let orderId: string | null = null;
  try {
    const responses = await Promise.all([
      rest("servicio", "POST", "rpc/create_order", body),
      rest("servicio", "POST", "rpc/create_order", body),
    ]);
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    // PostgREST returns one row for each RPC response; accept either a response object or nested returned row.
    const raw = responses.map((response) => filas(response.json)[0]).filter(Boolean);
    expect(raw).toHaveLength(2);
    expect(raw.filter((row) => row.ya_existia === false)).toHaveLength(1);
    expect(raw.filter((row) => row.ya_existia === true)).toHaveLength(1);
    expect(raw[0]?.order_number).toBe(raw[1]?.order_number);
    expect(raw[0]?.public_token).toBe(raw[1]?.public_token);
    const encontrados = await rest("servicio", "GET", `orders?select=id&client_request_id=eq.${requestId}`);
    expect(encontrados.status).toBe(200);
    const orders = filas(encontrados.json);
    expect(orders).toHaveLength(1);
    orderId = String(orders[0]!.id);
    const items = await rest("servicio", "GET", `order_items?select=id&order_id=eq.${orderId}`);
    expect(items.status).toBe(200);
    expect(filas(items.json)).toHaveLength(1);
  } finally {
    const encontrados = await rest("servicio", "GET", `orders?select=id&client_request_id=eq.${requestId}`);
    const ids = filas(encontrados.json).map((row) => String(row.id));
    if (ids.length) {
      const joined = ids.join(",");
      await rest("servicio", "DELETE", `order_items?order_id=in.(${joined})`);
      await rest("servicio", "DELETE", `orders?id=in.(${joined})`);
    }
    await rest("servicio", "DELETE", `customers?email=eq.${encodeURIComponent(email)}`);
  }
});
