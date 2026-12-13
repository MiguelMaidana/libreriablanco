import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { crearAdminConPermisosE2e, limpiarAdminsE2e, loginAdminE2e } from "./helpers/admin";
import { compradorPrueba, completarDatos, leerCarritoGuardado, limpiarDatosDePrueba, lineaDe, pedidoPorToken, sembrarCarrito, tokenDeUrl } from "./helpers/pedidos";
import { exigirSupabaseLocal, rest } from "./helpers/supabase-local";
import { PRODUCTOS } from "./datos-ejemplo";

test.setTimeout(120_000);
let pedidoMpId: string | null = null;

test.beforeEach(() => exigirSupabaseLocal());
test.afterEach(async () => {
  try {
    if (pedidoMpId) {
      await rest("servicio", "DELETE", `mp_payment_incidents?order_id=eq.${pedidoMpId}`);
      await rest("servicio", "DELETE", `mp_webhook_events?order_id=eq.${pedidoMpId}`);
      await rest("servicio", "DELETE", `mp_payment_attempts?order_id=eq.${pedidoMpId}`);
      pedidoMpId = null;
    }
    await limpiarDatosDePrueba();
  } finally { await limpiarAdminsE2e(); }
});

test("detalle administrativo muestra intentos e incidencias ficticias de Mercado Pago", async ({ page }) => {
  const comprador = compradorPrueba("mercado-pago-admin");
  const producto = await lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Rayado" });
  await sembrarCarrito(page, [producto]);
  await page.goto("/checkout");
  await completarDatos(page, comprador);
  await page.getByRole("button", { name: "Confirmar pedido" }).click();
  await page.waitForURL(/\/compra-exitosa\?token=/);
  const pedido = await pedidoPorToken(tokenDeUrl(page.url()));
  if (!pedido) throw new Error("El checkout no dejó el pedido de prueba.");
  pedidoMpId = String(pedido.id);

  const medio = await rest("servicio", "PATCH", `orders?id=eq.${pedido.id}`, { payment_method: "MERCADO_PAGO" });
  expect(medio.status).toBe(200);
  const intento = await rest("servicio", "POST", "mp_payment_attempts", {
    order_id: pedido.id, attempt_number: 1, status: "charged_back", payment_id: "pay-e2e-ficticio",
  });
  expect(intento.status).toBe(201);
  const incidencia = await rest("servicio", "POST", "mp_payment_incidents", {
    order_id: pedido.id, incident_key: `chargeback:e2e-${pedido.id}`, kind: "chargeback",
    provider_reference: "claim-e2e-ficticio", status: "opened",
  });
  expect(incidencia.status).toBe(201);

  const admin = await crearAdminConPermisosE2e("mercado-pago-admin", [
    { module: "ORDERS", action: "VIEW" }, { module: "ORDERS", action: "EDIT" },
  ]);
  await loginAdminE2e(page, admin);
  await page.goto(`/admin/pedidos/${pedido.id}`);
  await expect(page.getByRole("heading", { name: "Mercado Pago" })).toBeVisible();
  await expect(page.getByText("Estado del pago: Contracargo")).toBeVisible();
  await expect(page.getByText("pay-e2e-ficticio")).toBeVisible();
  await expect(page.getByText("claim-e2e-ficticio")).toBeVisible();
  await expect(page.getByText("Incidencias para revisión manual")).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirmar pago", exact: true })).toHaveCount(0);
});

test("MP-QA-UI-09: aprobación recibida por polling vacía únicamente el carrito asociado", async ({ page }) => {
  const comprador = compradorPrueba("mercado-pago-polling-qa");
  const producto = await lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Rayado" });
  await sembrarCarrito(page, [producto]);
  await page.goto("/checkout");
  await completarDatos(page, comprador);
  await page.getByRole("button", { name: "Confirmar pedido" }).click();
  await page.waitForURL(/\/compra-exitosa\?token=/);
  const token = tokenDeUrl(page.url());
  const pedido = await pedidoPorToken(token);
  if (!pedido) throw new Error("No se creó el pedido ficticio de QA.");
  pedidoMpId = String(pedido.id);
  const intentoId = randomUUID();
  expect((await rest("servicio", "PATCH", `orders?id=eq.${pedidoMpId}`, { payment_method: "MERCADO_PAGO" })).status).toBe(200);
  expect((await rest("servicio", "POST", "mp_payment_attempts", {
    id: intentoId, order_id: pedidoMpId, attempt_number: 1, status: "pending",
  })).status).toBe(201);
  // Fixture de retorno: conservar el carrito y la misma asociación que guarda el checkout MP.
  await page.evaluate(({ token, producto }) => {
    localStorage.setItem("lb-carrito-v1", JSON.stringify([producto]));
    sessionStorage.setItem("lb-mp-carrito-" + token, JSON.stringify([{
      productoId: producto.productoId, varianteId: producto.varianteId,
      cantidad: producto.cantidad, precio: producto.precio,
    }]));
  }, { token, producto });
  await page.goto(`/compra-exitosa?token=${token}`);
  await expect(page.getByText("Estamos verificando tu pago", { exact: true })).toBeVisible();
  expect(await leerCarritoGuardado(page)).toHaveLength(1);
  expect((await rest("servicio", "POST", "rpc/mp_registrar_pago", {
    p_event_key: `payment:qa-polling-${pedidoMpId}:approved`, p_payment_id: `qa-polling-${pedidoMpId}`,
    p_external_reference: intentoId, p_status: "approved", p_amount: Number(pedido.total), p_currency: "ARS",
    p_status_detail: "accredited", p_refunded_amount: null,
  })).status).toBeLessThan(300);
  await expect(page.getByText("Pago aprobado", { exact: true })).toBeVisible();
  await expect.poll(() => leerCarritoGuardado(page)).toEqual([]);
  await expect.poll(() => page.evaluate((token) => sessionStorage.getItem("lb-mp-carrito-" + token), token)).toBeNull();
});
