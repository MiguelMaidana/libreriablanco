import { randomUUID } from "node:crypto";
import jsQR from "jsqr";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { crearAdminConPermisosE2e, limpiarAdminsE2e, loginAdminE2e, type AdminE2e } from "./helpers/admin";
import { compradorPrueba, completarDatos, itemsDe, limpiarDatosDePrueba, lineaDe, pedidoPorToken, sembrarCarrito, tokenDeUrl } from "./helpers/pedidos";
import { exigirSupabaseLocal, rest } from "./helpers/supabase-local";
import { PRODUCTOS } from "./datos-ejemplo";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const VIEW = [{ module: "INVOICES", action: "VIEW" }];
const VIEW_CREATE = [...VIEW, { module: "INVOICES", action: "CREATE" }];
const MARCA_PRIVADA = "marcador-interno-e2e-no-publico";
const CUIT_FICTICIO = "20123456789";
const CAE_FICTICIO = "12345678901234";

type Fila = Record<string, unknown>;
type PedidoE2e = { id: string; numero: string; email: string; total: number; itemId: string; nombreItem: string; cantidad: number; subtotal: number; alicuota: number };
let soloVer: AdminE2e;
let puedeEmitir: AdminE2e;
let idsPedidosConFactura: string[] = [];

async function hacerPedido(browser: Browser, etiqueta: string, confirmado: boolean): Promise<PedidoE2e> {
  const producto = await lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Rayado" });
  const comprador = compradorPrueba(etiqueta);
  const contexto = await browser.newContext({ baseURL: test.info().project.use.baseURL as string });
  const page = await contexto.newPage();
  try {
    await sembrarCarrito(page, [producto]);
    await page.goto("/checkout");
    await completarDatos(page, comprador);
    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await page.waitForURL(/\/compra-exitosa\?token=/);
    const pedido = (await pedidoPorToken(tokenDeUrl(page.url()))) as Fila | undefined;
    expect(pedido).toBeTruthy();
    const items = await itemsDe(String(pedido!.id));
    expect(items).toHaveLength(1);
    if (confirmado) {
      const actualizado = await rest("servicio", "PATCH", `orders?id=eq.${pedido!.id}`, {
        status: "CONFIRMED", payment_confirmed_at: new Date().toISOString(),
      });
      expect(actualizado.status).toBeLessThan(300);
    }
    const item = items[0];
    expect(item.vat_rate_snapshot).not.toBeNull();
    const pedidoId = String(pedido!.id);
    return {
      id: pedidoId, numero: String(pedido!.order_number), email: comprador.email, total: Number(pedido!.total), itemId: String(item.id),
      nombreItem: String(item.product_name_snapshot), cantidad: Number(item.quantity), subtotal: Number(item.subtotal), alicuota: Number(item.vat_rate_snapshot),
    };
  } finally {
    await contexto.close();
  }
}

let siguienteComprobante = 909;

async function sembrarFacturaAutorizada(pedido: PedidoE2e): Promise<void> {
  const numeroComprobante = siguienteComprobante++;
  const total = Number(pedido.total.toFixed(2));
  const payload = {
    issuerCuit: CUIT_FICTICIO, issuerCondition: "RESPONSABLE_INSCRIPTO", pointOfSale: 1, voucherType: "B", voucherNumber: numeroComprobante,
    documentType: 99, documentNumber: "0", condition: "CONSUMIDOR_FINAL", businessName: null, date: "20261207", total,
    privateMarker: MARCA_PRIVADA,
  };
  const alta = await rest("servicio", "POST", "arca_invoices?select=id", {
    order_id: pedido.id, issuer_cuit: CUIT_FICTICIO, point_of_sale: 1, voucher_type: 6, voucher_number: numeroComprobante,
    status: "authorized", payload, cae: CAE_FICTICIO, cae_expires_on: "2026-12-31", total,
    created_by: soloVer.id,
  });
  expect(alta.status).toBeLessThan(300);
  const factura = Array.isArray(alta.json) ? alta.json[0] as Fila : null;
  expect(factura?.id).toBeTruthy();
  const subtotal = Number(pedido.subtotal.toFixed(2));
  const alicuota = pedido.alicuota;
  const base = alicuota === 21 ? Number((subtotal / 1.21).toFixed(2)) : alicuota === 10.5 ? Number((subtotal / 1.105).toFixed(2)) : 0;
  const iva = alicuota === 0 ? 0 : Number((subtotal - base).toFixed(2));
  const item = await rest("servicio", "POST", "arca_invoice_items", {
    invoice_id: String(factura!.id), order_item_id: pedido.itemId, description: pedido.nombreItem, quantity: pedido.cantidad,
    original_vat_rate: alicuota, applied_vat_rate: alicuota, subtotal, taxable_base: base, vat_amount: iva,
    exempt_amount: alicuota === 0 ? subtotal : 0,
  });
  expect(item.status).toBeLessThan(300);
  idsPedidosConFactura.push(pedido.id);
}

async function decodificarQr(page: Page): Promise<string> {
  const imagen = page.getByRole("img", { name: "Código QR para verificar esta factura en ARCA" });
  await expect(imagen).toBeVisible();
  const pixels = await imagen.evaluate(async (element) => {
    const img = element as HTMLImageElement;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D no disponible");
    context.drawImage(img, 0, 0);
    const data = context.getImageData(0, 0, canvas.width, canvas.height);
    return { width: canvas.width, height: canvas.height, data: Array.from(data.data) };
  });
  const decoded = jsQR(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height);
  expect(decoded, "el QR renderizado debe decodificarse en el navegador").toBeTruthy();
  return decoded!.data;
}

async function borrarFacturasPropias(): Promise<void> {
  if (!idsPedidosConFactura.length) return;
  const filtro = `in.(${idsPedidosConFactura.join(",")})`;
  const borrado = await rest("servicio", "DELETE", `arca_invoices?order_id=${filtro}`);
  expect(borrado.status).toBeLessThan(300);
  idsPedidosConFactura = [];
}

async function sembrarPedidosPendientes(cantidad: number): Promise<{ email: string; telefonos: string; pedidos: Array<{ id: string; numero: string }> }> {
  const comprador = compradorPrueba("factura-lista-pendientes");
  const altaCliente = await rest("servicio", "POST", "customers?select=id", {
    first_name: comprador.nombre, last_name: comprador.apellido, email: comprador.email, phone: comprador.telefono,
  });
  expect(altaCliente.status).toBeLessThan(300);
  const cliente = Array.isArray(altaCliente.json) ? altaCliente.json[0] as Fila : null;
  expect(cliente?.id).toBeTruthy();
  const ahora = Date.now();
  const filas = Array.from({ length: cantidad }, (_, indice) => ({
    client_request_id: randomUUID(), customer_id: String(cliente!.id), status: "CONFIRMED", subtotal: 1250, total: 1250,
    payment_method: "BANK_TRANSFER", payment_confirmed_at: new Date(ahora - (cantidad - indice) * 60_000).toISOString(),
    contact_first_name: "Contacto", contact_last_name: "Privado", contact_email: comprador.email,
    contact_phone: comprador.telefono, billing_tax_condition: "RESPONSABLE_INSCRIPTO",
  }));
  const altaPedidos = await rest("servicio", "POST", "orders?select=id,order_number", filas);
  expect(altaPedidos.status).toBeLessThan(300);
  const pedidos = Array.isArray(altaPedidos.json)
    ? (altaPedidos.json as Fila[]).map((pedido) => ({ id: String(pedido.id), numero: String(pedido.order_number) }))
    : [];
  expect(pedidos).toHaveLength(cantidad);
  return { email: comprador.email, telefonos: comprador.telefono, pedidos };
}

test.beforeAll(async () => {
  exigirSupabaseLocal();
  await limpiarDatosDePrueba();
  await limpiarAdminsE2e();
  soloVer = await crearAdminConPermisosE2e("factura-solo-ver", VIEW);
  puedeEmitir = await crearAdminConPermisosE2e("factura-ver-emitir", VIEW_CREATE);
});

test.afterAll(async () => {
  await borrarFacturasPropias();
  await limpiarDatosDePrueba();
  await limpiarAdminsE2e();
});

test("FAC-UI-00: el índice fiscal muestra vacíos claros sin pedidos ni comprobantes", async ({ page }) => {
  await loginAdminE2e(page, soloVer);
  await page.goto("/admin/facturas");
  await expect(page.getByRole("region", { name: "Pendientes de facturar" }).getByText("No hay pedidos pendientes de facturar.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Comprobantes emitidos" }).getByText("Todavía no se emitió ningún comprobante.")).toBeVisible();
});

test("FAC-UI-01: INVOICES:VIEW abre consulta e impresión sin ORDERS:VIEW y no expone payload ni contacto", async ({ browser, page }) => {
  const pedido = await hacerPedido(browser, "factura-privada", true);
  await sembrarFacturaAutorizada(pedido);
  await loginAdminE2e(page, soloVer);
  await page.goto(`/admin/facturas/${pedido.id}`);
  await expect(page.getByRole("heading", { name: `Pedido ${pedido.numero}` })).toBeVisible();
  await expect(page.getByText("Consulta fiscal independiente. No incluye contacto ni historial comercial.")).toBeVisible();
  await expect(page.getByText(CAE_FICTICIO)).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver comprobante imprimible" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Previsualizar factura" })).toHaveCount(0);
  const html = await page.content();
  expect(html).not.toContain(MARCA_PRIVADA);
  expect(html).not.toContain(pedido.email);
  expect(html).not.toContain("unit_cost_snapshot");

  await page.goto(`/admin/pedidos/${pedido.id}`);
  await expect(page.getByRole("heading", { name: "No tenés permiso para ver esta sección" })).toBeVisible();
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Indicadores de pedidos" })).toHaveCount(0);

  await page.goto(`/admin/facturas/${pedido.id}/imprimir`);
  await expect(page.getByRole("article", { name: "Comprobante fiscal autorizado" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Imprimir o guardar como PDF" })).toBeVisible();
  await expect(page.getByText(CUIT_FICTICIO)).toBeVisible();
  const qrUrl = await decodificarQr(page);
  const data = JSON.parse(Buffer.from(new URL(qrUrl).searchParams.get("p") ?? "", "base64").toString("utf8")) as Record<string, unknown>;
  expect(data).toMatchObject({ cuit: Number(CUIT_FICTICIO), ptoVta: 1, tipoCmp: 6, nroCmp: 909, importe: pedido.total, codAut: Number(CAE_FICTICIO) });
});

test("FAC-UI-02: ruta sin autorización completa muestra error y no monta representación imprimible", async ({ browser, page }) => {
  const pedido = await hacerPedido(browser, "factura-sin-autorizar", false);
  await loginAdminE2e(page, soloVer);
  await page.goto(`/admin/facturas/${pedido.id}`);
  await expect(page.getByRole("table", { name: "Revisión de IVA por ítem" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Previsualizar factura" })).toHaveCount(0);
  await page.goto(`/admin/facturas/${pedido.id}/imprimir`);
  await expect(page.getByText("No se puede mostrar una representación fiscal sin una autorización completa de ARCA.")).toBeVisible();
  await expect(page.getByRole("article", { name: "Comprobante fiscal autorizado" })).toHaveCount(0);
  await expect(page.getByRole("img", { name: "Código QR para verificar esta factura en ARCA" })).toHaveCount(0);
});

test("IVA bloqueado hasta confirmar el pago", async ({ browser, page }) => {
  const pedido = await hacerPedido(browser, "factura-iva-sin-pago", false);
  await loginAdminE2e(page, puedeEmitir);
  await page.goto(`/admin/facturas/${pedido.id}`);
  await expect(page.getByLabel(`Alícuota IVA de ${pedido.nombreItem}`)).toBeDisabled();
});

test("FAC-UI-03: la vista de IVA muestra snapshots por ítem y separa revisar de emitir", async ({ browser, page }) => {
  const pedido = await hacerPedido(browser, "factura-revision-iva", true);
  await loginAdminE2e(page, puedeEmitir);
  await page.goto(`/admin/facturas/${pedido.id}`);
  await expect(page.getByRole("table", { name: "Revisión de IVA por ítem" })).toBeVisible();
  const selector = page.getByLabel(`Alícuota IVA de ${pedido.nombreItem}`);
  await expect(selector).toHaveValue(String(pedido.alicuota));
  await selector.selectOption("21");
  await expect(page.getByRole("button", { name: "Previsualizar factura" })).toBeEnabled();
  // La acción de emitir llama WSAA/WSFE y requiere credenciales privadas. Este spec nunca la pulsa: no habla con ARCA.
  await expect(page.getByRole("button", { name: "Confirmar y emitir" })).toHaveCount(0);
});

test("FAC-UI-04: roles sin permiso fiscal y tienda pública no reciben contenido fiscal", async ({ browser, page }) => {
  const pedido = await hacerPedido(browser, "factura-no-permiso", true);
  await sembrarFacturaAutorizada(pedido);
  const sinPermiso = await crearAdminConPermisosE2e("factura-denegada", [{ module: "ORDERS", action: "VIEW" }]);
  await loginAdminE2e(page, sinPermiso);
  await page.goto(`/admin/facturas/${pedido.id}`);
  await expect(page.getByRole("heading", { name: "No tenés permiso para ver esta sección" })).toBeVisible();
  await page.goto(`/admin/facturas/${pedido.id}/imprimir`);
  await expect(page.getByText("No tenés permiso para ver este comprobante.")).toBeVisible();
  await page.goto(`/producto/${PRODUCTOS.rivadavia.slug}`);
  const publico = await page.locator("main").innerText();
  expect(publico).not.toContain(CUIT_FICTICIO);
  expect(publico).not.toContain(CAE_FICTICIO);
  expect(publico).not.toContain("CAE:");
});

test("FAC-UI-05: pedidos pendientes aparecen paginados sin contacto ni costos, y autorizados quedan en emitidos", async ({ browser, page }) => {
  // Parte de cero: los tests anteriores del archivo dejan pedidos confirmados sin factura que cambiarían el conteo.
  await borrarFacturasPropias();
  await limpiarDatosDePrueba();
  const directos = await sembrarPedidosPendientes(20);
  const pendiente = await hacerPedido(browser, "factura-pendiente-informativo", true);
  const autorizado = await hacerPedido(browser, "factura-autorizada-no-pendiente", true);
  await sembrarFacturaAutorizada(autorizado);
  await loginAdminE2e(page, soloVer);
  await page.goto("/admin/facturas");

  const seccionPendientes = page.getByRole("region", { name: "Pendientes de facturar" });
  const seccionEmitidos = page.getByRole("region", { name: "Comprobantes emitidos" });
  await expect(seccionPendientes.getByText(pendiente.numero, { exact: true })).toBeVisible();
  await expect(seccionPendientes.getByText(autorizado.numero, { exact: true })).toHaveCount(0);
  await expect(seccionEmitidos.getByText(autorizado.numero, { exact: true })).toBeVisible();
  await expect(seccionPendientes.getByText("Facturar es opcional", { exact: false })).toBeVisible();
  await expect(seccionPendientes.getByText("Página 1 de 2 · 21 pedidos")).toBeVisible();
  await expect(seccionPendientes.getByRole("row")).toHaveCount(21);
  await expect(seccionPendientes.getByRole("link", { name: "Previsualizar factura" }).first()).toHaveAttribute("href", new RegExp(`/admin/facturas/${pendiente.id}$`));

  const html = await page.content();
  expect(html).not.toContain(pendiente.email);
  expect(html).not.toContain(autorizado.email);
  expect(html).not.toContain(directos.email);
  expect(html).not.toContain("11 5555-0000");
  expect(html).not.toContain("Contacto Privado");
  expect(html).not.toContain("unit_cost_snapshot");
  expect(await seccionPendientes.innerText()).not.toContain("Costo");
  expect(await seccionPendientes.innerText()).not.toContain("Ganancia");
  await seccionPendientes.getByRole("link", { name: "Siguiente" }).click();
  await expect(seccionPendientes.getByText("Página 2 de 2 · 21 pedidos")).toBeVisible();
  await expect(seccionPendientes.getByText(directos.pedidos[0]!.numero, { exact: true })).toBeVisible();
  await expect(seccionPendientes.getByText(pendiente.numero, { exact: true })).toHaveCount(0);
});
