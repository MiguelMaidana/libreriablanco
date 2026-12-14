import { expect, test, type Page } from "@playwright/test";
import { crearAdminConPermisosE2e, limpiarAdminsE2e, loginAdminE2e } from "./helpers/admin";
import { abrirFactura, compradorPrueba, completarDatos, itemsDe, limpiarDatosDePrueba, lineaDe, pedidoPorToken,
  sembrarCarrito, tokenDeUrl, validarDockerLocal } from "./helpers/pedidos";
import { rest } from "./helpers/supabase-local";
import { PRODUCTOS } from "./datos-ejemplo";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);
test.beforeEach(async () => { await limpiarDatosDePrueba("fiscal"); });
test.afterEach(async () => {
  await limpiarDatosDePrueba("fiscal");
  await limpiarAdminsE2e();
});

async function venta(page: Page) {
  const comprador = compradorPrueba("fiscal-e2e-venta");
  await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 })]);
  await page.goto("/checkout");
  await completarDatos(page, comprador);
  await abrirFactura(page);
  await page.getByLabel("CUIT").fill("20123456780");
  await page.getByRole("button", { name: "Confirmar pedido" }).click();
  await expect(page.getByLabel("CUIT")).toBeFocused();
  await page.locator("summary", { hasText: "¿Necesitás factura A?" }).click();
  await page.getByRole("button", { name: "Confirmar pedido" }).click();
  await page.waitForURL(/\/compra-exitosa\?token=/);
  const pedido = await pedidoPorToken(tokenDeUrl(page.url()));
  expect(pedido?.billing_document_type).toBeNull();
  const id = String(pedido?.id);
  expect((await rest("servicio","PATCH","orders?id=eq."+id, {
    status: "CONFIRMED", payment_confirmed_at: new Date().toISOString(),
  })).status).toBeLessThan(300);
  return { id, numero: String(pedido?.order_number), total: Number(pedido?.total) };
}

const lectura = [{ module: "INVOICES", action: "VIEW" }];
const escritura = [...lectura, { module: "INVOICES", action: "CREATE" }];

test("CA-01/02/04/05 caja, historial y reversión entre ambos paneles", async ({ page }) => {
  const pedido = await venta(page);
  const admin = await crearAdminConPermisosE2e("control", [...escritura, { module: "ORDERS", action: "VIEW" }]);
  await loginAdminE2e(page,admin);
  await page.goto("/admin/pedidos/"+pedido.id);
  await page.getByLabel("Número de comprobante").fill("T-123");
  await page.getByRole("button", { name: "Registrar estado fiscal" }).click();
  await expect(page.getByText("Deshacer y volver a Pendiente")).toBeVisible();
  await page.goto("/admin/facturas?estadoFiscal=counter");
  await expect(page.getByRole("region",{ name: "Pendientes de facturar" }).getByText(pedido.numero)).toHaveCount(0);
  await page.getByRole("link",{ name: pedido.numero, exact: true }).click();
  await expect(page.getByRole("button",{ name: "Previsualizar factura" })).toHaveCount(0);
  await expect(page.getByText(/Vista previa|Confirmar y emitir/)).toHaveCount(0);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await page.getByText("Historial fiscal").click();
  await expect(page.getByText(/T-123/)).toBeVisible();
  await page.getByText("Deshacer y volver a Pendiente").click();
  await page.getByLabel("Resolución fiscal").selectOption("unbilled");
  await page.getByLabel("Motivo").fill("Caso sintético");
  await page.getByRole("button",{ name: "Registrar estado fiscal" }).click();
  await expect(page.getByText("Deshacer y volver a Pendiente")).toBeVisible();
  await expect(page.getByText(/Previsualizar factura|Vista previa|Confirmar y emitir/)).toHaveCount(0);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await page.goto("/admin/pedidos/"+pedido.id);
  await page.getByText("Historial fiscal").click();
  await expect(page.getByRole("region",{ name: "Estado fiscal" }).getByRole("listitem")).toHaveCount(3);
  await expect(page.getByText(/Caso sintético/)).toBeVisible();
});

test("CA-06 solo lectura y guarda de Docker", async ({ page }) => {
  expect(() => validarDockerLocal("tcp://example.invalid")).toThrow();
  const pedido = await venta(page);
  const admin = await crearAdminConPermisosE2e("consulta", lectura);
  await loginAdminE2e(page,admin);
  await page.goto("/admin/facturas/"+pedido.id);
  await expect(page.getByRole("heading",{name:"Estado fiscal"})).toBeVisible();
  await expect(page.getByText("Registrar estado fiscal")).toHaveCount(0);
  expect((await rest("servicio","POST","rpc/fiscal_change",{
    p_actor: admin.id,p_order: pedido.id,p_version:0,p_state:"counter",p_note:null,
  })).status).toBeGreaterThanOrEqual(400);
});

for (const reserva of [false,true]) {
  test("CA-03/04 una sola resolución concurrente con " + (reserva ? "reserva ARCA local" : "otro registro"), async ({ page }) => {
    const pedido = await venta(page);
    const actor = await crearAdminConPermisosE2e("concurrencia",escritura);
    const [item] = await itemsDe(pedido.id);
    const base = { p_actor: actor.id, p_order: pedido.id };
    const manual = (p_state: string) => rest("servicio","POST","rpc/fiscal_change",{ ...base,p_state,p_note:null,p_version:0 });
    const monto = pedido.total;
    const reservar = () => rest("servicio","POST","rpc/arca_reservar_factura",{
      ...base,p_issuer_cuit:"20123456786",p_point_of_sale:99999,p_voucher_type:6,p_last_authorized:500,
      p_new_confirmation:false,p_payload:{total:monto,items:[{order_item_id:item.id,description:"Prueba",
        quantity:1,original_vat_rate:item.vat_rate_snapshot,applied_vat_rate:0,subtotal:monto,taxable_base:0,vat_amount:0,exempt_amount:monto}]},
    });
    const resultados = await Promise.all([manual("counter"),reserva ? reservar() : manual("unbilled")]);
    expect(resultados.filter(r=>r.status<300)).toHaveLength(1);
    expect(resultados.find(r=>r.status>=400)?.json).toMatchObject({message:"fiscal_conflict"});
  });
}

test("CA-04/05 cancelación simultánea excluye la venta y permite deshacer si ganó caja", async ({ page }) => {
  const pedido = await venta(page);
  const actor = await crearAdminConPermisosE2e("cancelacion", [...escritura, { module: "ORDERS", action: "REFUND" }]);
  const base = { p_actor: actor.id, p_order: pedido.id };
  const [cancelacion, caja] = await Promise.all([
    rest("servicio", "POST", "rpc/admin_cancel_order", {
      ...base, p_version: 1, p_reason_code: "OTHER", p_reason: "Prueba", p_confirm: true,
    }),
    rest("servicio", "POST", "rpc/fiscal_change", { ...base, p_version: 0, p_state: "counter", p_note: null }),
  ]);
  expect(cancelacion.status).toBeLessThan(300);
  if (caja.status < 300) {
    const vuelta = await rest("servicio", "POST", "rpc/fiscal_change", {
      ...base, p_version: caja.json, p_state: "pending", p_note: null,
    });
    expect(vuelta.status).toBeLessThan(300);
  } else {
    expect(caja.json).toMatchObject({ message: "fiscal_conflict" });
  }
  await loginAdminE2e(page, actor);
  await page.goto("/admin/facturas");
  await expect(page.getByRole("region", {name:"Control fiscal por fecha de cobro"})).toBeVisible();
  await expect(page.getByText(pedido.numero, {exact:true})).toHaveCount(0);
});
