import { expect, test, type Browser, type Page } from "@playwright/test";
import { capturarServerAction, crearAdminConPermisosE2e, enviarServerAction, limpiarAdminsE2e, loginAdminE2e, type AdminE2e } from "./helpers/admin";
import { compradorPrueba, completarDatos, emailPrueba, itemsDe, leerCarritoGuardado, limpiarDatosDePrueba, lineaDe, modificar, pedidoPorToken, restaurarSettings, sembrarCarrito, solicitudesDe, tokenDeUrl, type LineaSembrada } from "./helpers/pedidos";
import { exigirSupabaseLocal, rest } from "./helpers/supabase-local";
import { PRODUCTOS } from "./datos-ejemplo";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const PERMISOS_PEDIDOS = [
  { module: "ORDERS", action: "VIEW" }, { module: "ORDERS", action: "EDIT" }, { module: "ORDERS", action: "DELETE" }, { module: "ORDERS", action: "REFUND" },
  { module: "CUSTOMERS", action: "VIEW" }, { module: "CUSTOMERS", action: "EDIT" },
  { module: "SETTINGS", action: "VIEW" }, { module: "SETTINGS", action: "EDIT" },
  { module: "INVOICES", action: "VIEW" },
];

type Fila = Record<string, unknown>;
type PedidoE2e = { id: string; numero: string; customerId: string; email: string; itemId: string; total: number };
let admin: AdminE2e;
let secuenciaSolicitudes = 0;

async function filas(ruta: string): Promise<Fila[]> {
  const response = await rest("servicio", "GET", ruta);
  expect(response.status).toBe(200);
  return Array.isArray(response.json) ? response.json as Fila[] : [];
}

async function hacerPedido(browser: Browser, etiqueta: string, lineas?: LineaSembrada[]): Promise<PedidoE2e> {
  const carrito = lineas ?? [await lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Rayado" })];
  const comprador = compradorPrueba(etiqueta);
  const contexto = await browser.newContext({ baseURL: test.info().project.use.baseURL as string });
  const page = await contexto.newPage();
  try {
    await sembrarCarrito(page, carrito);
    await page.goto("/checkout");
    await completarDatos(page, comprador);
    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await page.waitForURL(/\/compra-exitosa\?token=/);
    const pedido = (await pedidoPorToken(tokenDeUrl(page.url()))) as Fila | undefined;
    expect(pedido).toBeTruthy();
    const items = await itemsDe(String(pedido!.id));
    expect(items.length).toBeGreaterThan(0);
    return {
      id: String(pedido!.id), numero: String(pedido!.order_number), customerId: String(pedido!.customer_id),
      email: comprador.email, itemId: String(items[0].id), total: Number(pedido!.total),
    };
  } finally {
    await contexto.close();
  }
}

async function abrirDetalle(page: Page, pedido: PedidoE2e): Promise<void> {
  await page.goto(`/admin/pedidos/${pedido.id}`);
  await expect(page.getByRole("heading", { name: `Pedido ${pedido.numero}` })).toBeVisible();
}

async function crearSolicitud(numero: string, email: string, motivo: string): Promise<string> {
  const sufijo = String.fromCharCode(65 + secuenciaSolicitudes++);
  const response = await rest("servicio", "POST", "withdrawal_requests?select=id", {
    confirmation_code: `ARR-AAAAAAA${sufijo}`,
    order_number_entered: numero, email, reason: motivo,
  });
  expect(response.status).toBeLessThan(300);
  const row = Array.isArray(response.json) ? response.json[0] as Fila : null;
  expect(row?.id).toBeTruthy();
  return String(row!.id);
}

async function limpiarDevolucionesPrueba(): Promise<void> {
  const respuesta = await rest("servicio", "GET", "orders?select=id&contact_email=like.*@e2e.example");
  const pedidos = Array.isArray(respuesta.json) ? respuesta.json as Fila[] : [];
  if (!pedidos.length) return;
  const ids = pedidos.map((pedido) => String(pedido.id)).join(",");
  const borradas = await rest("servicio", "DELETE", `order_refunds?order_id=in.(${ids})`);
  expect(borradas.status, "limpiar devoluciones e2e").toBeLessThan(300);
}

test.beforeAll(async () => {
  exigirSupabaseLocal();
  await limpiarDevolucionesPrueba();
  await limpiarDatosDePrueba();
  await limpiarAdminsE2e();
  admin = await crearAdminConPermisosE2e("pedidos-ui", PERMISOS_PEDIDOS);
});

test.afterAll(async () => {
  await limpiarDevolucionesPrueba();
  await limpiarDatosDePrueba();
  await limpiarAdminsE2e();
  await restaurarSettings();
});

test("ORD-UI-01: lista y detalle aplican permisos de costos/fiscalidad, historial y transiciones de estado", async ({ browser, page }) => {
  const pedido = await hacerPedido(browser, "pedido-estados");
  await loginAdminE2e(page, admin);
  await page.goto("/admin/pedidos");
  await expect(page.getByRole("heading", { name: "Pedidos" })).toBeVisible();
  await expect(page.getByLabel("Estado")).toHaveValue("NEW");
  await expect(page.getByRole("link", { name: pedido.numero, exact: true })).toBeVisible();
  await page.goto(`/admin/pedidos/${pedido.id}`);
  await expect(page.getByText("Los costos históricos no están disponibles con tu permiso actual.")).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Costo unitario" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Ver o emitir factura" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Historial de estados" })).toBeVisible();
  await page.getByRole("button", { name: "Confirmar pago" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("El pedido quedó actualizado.")).toBeVisible();
  await expect(page.getByText("Confirmado", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Marcar como finalizado" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("Finalizado", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirmar pago" })).toHaveCount(0);
  const historial = await filas(`order_status_history?select=to_status,actor_id&order_id=eq.${pedido.id}`);
  expect(historial.map((fila) => fila.to_status)).toEqual(["CONFIRMED", "COMPLETED"]);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Indicadores de pedidos" })).toBeVisible();
  await expect(page.getByText("Ganancia parcial", { exact: true })).toHaveCount(0);
});

test("ORD-UI-02: cancelar exige motivo, guarda la razón y rechaza una versión obsoleta", async ({ browser, page }) => {
  const pedido = await hacerPedido(browser, "pedido-cancelar");
  await loginAdminE2e(page, admin);
  await abrirDetalle(page, pedido);
  const cancelar = page.getByRole("button", { name: "Cancelar pedido" });
  await expect(cancelar).toBeDisabled();
  await page.getByLabel("Motivo de cancelación").selectOption("CUSTOMER_WITHDRAWAL");
  await cancelar.click();
  await page.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("Cancelado", { exact: true })).toBeVisible();
  expect((await filas(`orders?select=status,cancellation_reason&id=eq.${pedido.id}`))[0].cancellation_reason).toBe("Arrepentimiento del cliente");

  const obsoleto = await hacerPedido(browser, "pedido-version");
  await abrirDetalle(page, obsoleto);
  const bump = await rest("servicio", "PATCH", `orders?id=eq.${obsoleto.id}`, { version: 2 });
  expect(bump.status).toBeLessThan(300);
  await page.getByLabel("Motivo de cancelación").selectOption("CUSTOMER_WITHDRAWAL");
  await page.getByRole("button", { name: "Cancelar pedido" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("La información cambió mientras la editabas. Actualizá la página e intentá nuevamente.")).toBeVisible();
  expect((await filas(`orders?select=status&id=eq.${obsoleto.id}`))[0].status).toBe("NEW");

  const motivoLargo = await hacerPedido(browser, "pedido-motivo-largo");
  await abrirDetalle(page, motivoLargo);
  const motivoMaximo = "x".repeat(1000);
  await page.getByLabel("Motivo de cancelación").selectOption("OTHER");
  await page.getByLabel("Detalle").fill(motivoMaximo);
  await expect(page.getByLabel("Detalle")).toHaveValue(motivoMaximo);
  await page.getByRole("button", { name: "Cancelar pedido" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("Cancelado", { exact: true })).toBeVisible();
  expect((await filas(`orders?select=cancellation_reason&id=eq.${motivoLargo.id}`))[0].cancellation_reason).toBe(motivoMaximo);
});

test("DEV-UI-01: cancelar pedido pagado crea devolución pendiente y el cierre manual queda auditado", async ({ browser, page }) => {
  const pedido = await hacerPedido(browser, "devolucion-transferencia");
  await loginAdminE2e(page, admin);
  await abrirDetalle(page, pedido);
  await page.getByRole("button", { name: "Confirmar pago" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("Confirmado", { exact: true })).toBeVisible();
  await page.getByLabel("Motivo de cancelación").selectOption("CUSTOMER_WITHDRAWAL");
  await page.getByRole("button", { name: "Cancelar pedido" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("Cancelado", { exact: true })).toBeVisible();
  const devoluciones = await filas(`order_refunds?select=status,amount,payment_method&order_id=eq.${pedido.id}`);
  expect(devoluciones).toHaveLength(1);
  expect(devoluciones[0]).toMatchObject({ status: "PENDING", amount: pedido.total, payment_method: "BANK_TRANSFER" });
  await page.goto("/admin/devoluciones");
  await expect(page.getByRole("heading", { name: "Devoluciones pendientes" })).toBeVisible();
  await page.getByLabel("Referencia de devolución").fill("transferencia de prueba");
  await page.getByRole("button", { name: "Marcar como hecha" }).click();
  await expect(page.getByText("La devolución quedó registrada como hecha.")).toBeVisible();
  expect((await filas(`order_refunds?select=status,completion_origin,completion_reference,completed_by&order_id=eq.${pedido.id}`))[0]).toMatchObject({ status: "DONE", completion_origin: "ADMIN", completion_reference: "transferencia de prueba", completed_by: admin.id });
});

test("ORD-UI-03: ficha de cliente conserva el pedido original y edita contacto con versión", async ({ browser, page }) => {
  const pedido = await hacerPedido(browser, "cliente-edicion");
  const itemOriginal = (await itemsDe(pedido.id))[0];
  await loginAdminE2e(page, admin);
  await page.goto(`/admin/clientes/${pedido.customerId}`);
  await expect(page.getByRole("heading", { name: /Ana Prueba/ })).toBeVisible();
  const telefono = page.getByLabel("Teléfono", { exact: true });
  await telefono.fill("11 5555-4321");
  await page.getByLabel("Tipo de documento").selectOption("DNI");
  await page.getByLabel("Número de documento").fill("12345678");
  await page.getByLabel("Condición frente al IVA").selectOption("CONSUMIDOR_FINAL");
  await page.getByLabel("Razón social").fill("Ana Prueba E2E");
  await page.getByRole("button", { name: "Guardar datos" }).click();
  await expect(page.getByText("Los datos del cliente quedaron guardados.")).toBeVisible();
  expect((await filas(`customers?select=phone,email,document_type,document_number,tax_condition,business_name&id=eq.${pedido.customerId}`))[0]).toMatchObject({ phone: "11 5555-4321", email: pedido.email, document_type: "DNI", document_number: "12345678", tax_condition: "CONSUMIDOR_FINAL", business_name: "Ana Prueba E2E" });
  const itemDespues = (await itemsDe(pedido.id))[0];
  expect(itemDespues.product_name_snapshot).toBe(itemOriginal.product_name_snapshot);
  expect(itemDespues.unit_price).toBe(itemOriginal.unit_price);
  await expect(page.getByRole("heading", { name: "Datos fiscales registrados" })).toBeVisible();
  await page.goto("/admin/clientes?consulta=1155554321");
  await expect(page.getByRole("link", { name: /Ana Prueba/ })).toBeVisible();
});

test("ORD-UI-04: arrepentimientos coteja email y pedido y permite atender sin asociar discrepancias", async ({ browser, page }) => {
  const pedido = await hacerPedido(browser, "retiro-cotejo");
  const coincideId = await crearSolicitud(pedido.numero, pedido.email, "Pedido correcto (e2e)");
  const discrepanteEmail = emailPrueba("retiro-discrepante");
  const discrepanteId = await crearSolicitud(pedido.numero, discrepanteEmail, "Email diferente (e2e)");
  await loginAdminE2e(page, admin);
  await page.goto("/admin/arrepentimientos");
  const coincidente = page.getByRole("listitem").filter({ hasText: pedido.email });
  await expect(coincidente.getByText("Pedido y email coinciden")).toBeVisible();
  await expect(coincidente.getByRole("link", { name: `Abrir pedido ${pedido.numero}` })).toHaveAttribute("href", `/admin/pedidos/${pedido.id}?arrepentimiento=${coincideId}`);
  await coincidente.getByLabel("Nota interna (opcional)").fill("Respondimos por el canal indicado.");
  await coincidente.getByRole("button", { name: "Marcar como atendida" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("La solicitud quedó atendida.")).toBeVisible();
  expect((await filas(`withdrawal_requests?select=status,order_id,internal_note,handled_by,handled_at&id=eq.${coincideId}`))[0]).toMatchObject({ status: "ATTENDED", order_id: pedido.id, internal_note: "Respondimos por el canal indicado.", handled_by: admin.id });
  expect((await filas(`withdrawal_requests?select=handled_at&id=eq.${coincideId}`))[0].handled_at).toBeTruthy();
  const discrepante = page.getByRole("listitem").filter({ hasText: discrepanteEmail });
  await expect(discrepante.getByText("El pedido existe, pero el email no coincide")).toBeVisible();
  await expect(discrepante.getByRole("link", { name: `Abrir pedido ${pedido.numero}` })).toHaveAttribute("href", `/admin/pedidos/${pedido.id}`);
  await discrepante.getByRole("button", { name: "Marcar como atendida" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("La solicitud quedó atendida.")).toBeVisible();
  const solicitud = (await filas(`withdrawal_requests?select=status,order_id&id=eq.${discrepanteId}`))[0];
  expect(solicitud).toMatchObject({ status: "ATTENDED", order_id: null });
  expect((await solicitudesDe(pedido.email)).find((row) => row.id === coincideId)?.status).toBe("ATTENDED");
  await page.getByLabel("Estado").selectOption("ATTENDED");
  await page.getByRole("form", { name: "Filtros de arrepentimientos" }).getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page.getByText("Respondimos por el canal indicado.")).toBeVisible();
  await expect(page.getByText("Atendida por").first()).toBeVisible();
  await expect(page.getByText("Admin pedidos-ui", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Fecha de atención").first()).toBeVisible();
});

test("ORD-UI-05: configuración previsualiza plantillas, avisa de cambios y compra pausada bloquea checkout", async ({ browser, page }) => {
  // La prueba verifica una edición desde un estado conocido aunque una corrida anterior haya dejado otros textos guardados.
  await modificar("settings?id=eq.1", { whatsapp_general_template: "Hola, quería hacer una consulta." });
  await loginAdminE2e(page, admin);
  await page.goto("/admin/configuracion");
  const mensajes = page.getByRole("form", { name: "Mensajes y textos de WhatsApp" });
  const campo = mensajes.getByLabel("Mensaje general de WhatsApp");
  const vistaPrevia = mensajes.getByTestId("vista-previa-mensaje").first();
  await expect(campo).toHaveValue("Hola, quería hacer una consulta.");
  await expect(vistaPrevia).toHaveText("Hola, quería hacer una consulta.");
  // Una sola edición: reescribir hasta que pase ocultaría una entrada perdida por la UI.
  await campo.fill("Hola {pedido}: total {total}");
  await expect(campo).toHaveValue("Hola {pedido}: total {total}");
  await expect(vistaPrevia).toHaveText("Hola PED-000123: total $ 25.000");
  const salida = await page.evaluate(() => {
    const evento = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(evento);
    return evento.defaultPrevented;
  });
  expect(salida).toBe(true);
  await mensajes.getByRole("button", { name: "Guardar sección" }).click();
  await expect(mensajes.getByText("La sección de configuración quedó guardada.")).toBeVisible();

  const contextoCompra = await browser.newContext({ baseURL: test.info().project.use.baseURL as string });
  const comprador = compradorPrueba("compra-pausada");
  const producto = await lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Rayado" });
  const checkout = await contextoCompra.newPage();
  try {
    await sembrarCarrito(checkout, [producto]);
    await checkout.goto("/checkout");
    await completarDatos(checkout, comprador);
    const captura = await capturarServerAction(checkout, () => checkout.getByRole("button", { name: "Confirmar pedido" }).click());
    await modificar("settings?id=eq.1", { purchase_enabled: false });
    const respuesta = await enviarServerAction(checkout, captura, captura.body);
    expect(respuesta.status).toBe(200);
    expect(respuesta.text).toContain("compra-pausada");
    expect(await filas(`orders?select=id&contact_email=eq.${encodeURIComponent(comprador.email)}`)).toHaveLength(0);
    expect(await leerCarritoGuardado(checkout)).toHaveLength(1);
    await checkout.goto("/checkout");
    // El mensaje también está en la barra mobile (oculta en escritorio): se busca el del formulario.
    await expect(checkout.locator("#checkout-form").getByText("El comercio pausó las compras por el momento. Tu carrito sigue guardado; podés volver a intentarlo más tarde.")).toBeVisible();
    await expect(checkout.getByRole("button", { name: "Confirmar pedido" })).toHaveCount(0);
    await checkout.setViewportSize({ width: 360, height: 800 });
    const barraMobile = checkout.locator("[data-mobile-action]");
    await expect(barraMobile).toBeInViewport({ ratio: 1 });
    await expect(barraMobile).toContainText("El comercio pausó las compras");
    await expect(barraMobile.getByTestId("total-checkout-mobile")).toBeVisible();
    await checkout.goto("/carrito");
    await expect(barraMobile).toBeInViewport({ ratio: 1 });
    await expect(barraMobile).toContainText("El comercio pausó las compras");
    await expect(checkout.getByRole("link", { name: "Finalizar compra" })).toHaveCount(0);
  } finally {
    await modificar("settings?id=eq.1", { purchase_enabled: true });
    await contextoCompra.close();
  }
});

test("ORD-UI-06: permiso de solo lectura oculta acciones y campos privados", async ({ browser, page }) => {
  const pedido = await hacerPedido(browser, "pedido-lectura");
  const facturaDatos = await rest("servicio", "PATCH", `orders?id=eq.${pedido.id}`, { billing_document_type: "CUIT", billing_document_number: "20304050607", billing_tax_condition: "RESPONSABLE_INSCRIPTO", billing_business_name: "Cliente Fiscal E2E" });
  expect(facturaDatos.status).toBeLessThan(300);
  const alicuota = await rest("servicio", "PATCH", `order_items?id=eq.${pedido.itemId}`, { vat_rate_snapshot: 10.5 });
  expect(alicuota.status).toBeLessThan(300);
  const lector = await crearAdminConPermisosE2e("pedidos-lector", [
    { module: "ORDERS", action: "VIEW" }, { module: "CUSTOMERS", action: "VIEW" },
  ]);
  await loginAdminE2e(page, lector);
  await abrirDetalle(page, pedido);
  await expect(page.getByRole("button", { name: "Confirmar pago" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cancelar pedido" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Ver o emitir factura" })).toHaveCount(0);
  await expect(page.getByText("Costo unitario", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Datos fiscales informados al comprar" })).toBeVisible();
  await expect(page.getByText("Tipo de documento: CUIT")).toBeVisible();
  await expect(page.getByText("Número de documento: 20304050607")).toBeVisible();
  await expect(page.getByText("Condición frente al IVA: Responsable inscripto")).toBeVisible();
  await expect(page.getByText("Razón social: Cliente Fiscal E2E")).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "IVA histórico" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "10.5%" })).toBeVisible();
  await page.goto("/admin/configuracion");
  await expect(page.getByRole("heading", { name: "No tenés permiso para ver esta sección" })).toBeVisible();
});

test("ORD-UI-07: arrepentimientos filtra y pagina de a 20 con Pendientes como estado inicial", async ({ page }) => {
  const correos = Array.from({ length: 21 }, (_, indice) => emailPrueba(`retiro-paginacion-${indice}`));
  for (const [indice, correo] of correos.entries()) await crearSolicitud("PED-9999999", correo, `Solicitud de paginación ${indice}`);
  await loginAdminE2e(page, admin);
  await page.goto("/admin/arrepentimientos");
  await expect(page.getByLabel("Estado")).toHaveValue("PENDING");
  const solicitudes = page.getByRole("list", { name: "Solicitudes" });
  await expect(solicitudes.getByRole("listitem")).toHaveCount(20);
  const paginacion = page.getByRole("navigation", { name: "Paginación de arrepentimientos" });
  await expect(paginacion).toContainText("Página 1 de 2");
  await paginacion.getByRole("link", { name: "Siguiente" }).click();
  await expect(solicitudes.getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("navigation", { name: "Paginación de arrepentimientos" })).toContainText("Página 2 de 2");
  await page.getByLabel("Estado").selectOption("PENDING");
  await page.getByLabel("Buscar por código, número de pedido o email").fill(correos[0]);
  await page.getByRole("form", { name: "Filtros de arrepentimientos" }).getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(solicitudes.getByRole("listitem")).toHaveCount(1);
  await expect(solicitudes.getByRole("listitem").first()).toContainText(correos[0]);
});

test("ORD-UI-08: historial del cliente pagina 20 pedidos sin permiso para abrir sus detalles", async ({ browser, page }) => {
  const pedido = await hacerPedido(browser, "cliente-historial-paginado");
  const adicionales = Array.from({ length: 21 }, (_, indice) => ({
    client_request_id: `00000000-0000-4000-8000-${String(indice + 1).padStart(12, "0")}`,
    customer_id: pedido.customerId,
    status: "NEW",
    subtotal: 0,
    total: 0,
    contact_first_name: "Ana",
    contact_last_name: "Prueba",
    contact_email: emailPrueba(`historial-paginado-${indice}`),
    contact_phone: "1123456789",
  }));
  const siembra = await rest("servicio", "POST", "orders?select=id", adicionales);
  expect(siembra.status).toBeLessThan(300);
  const lector = await crearAdminConPermisosE2e("cliente-historial-sin-pedidos", [{ module: "CUSTOMERS", action: "VIEW" }]);
  await loginAdminE2e(page, lector);
  await page.goto(`/admin/clientes/${pedido.customerId}`);
  const historial = page.getByRole("list", { name: "Pedidos del cliente" });
  await expect(historial.getByRole("listitem")).toHaveCount(20);
  await expect(page.locator(`a[href^="/admin/pedidos/"]`)).toHaveCount(0);
  await expect(page.getByLabel("Tipo de documento")).toHaveCount(0);
  const paginacion = page.getByRole("navigation", { name: "Paginación del historial de pedidos" });
  await expect(paginacion).toContainText("Página 1 de 2");
  await paginacion.getByRole("link", { name: "Siguiente" }).click();
  await expect(historial.getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("navigation", { name: "Paginación del historial de pedidos" })).toContainText("Página 2 de 2");
});

test("ORD-UI-09: tablas de productos y pedidos mantienen el ancho de página a 768px", async ({ browser, page }) => {
  const pedido = await hacerPedido(browser, "resolucion-ancho-pedidos");
  await page.setViewportSize({ width: 768, height: 900 });
  await loginAdminE2e(page, admin);
  await page.goto("/admin/pedidos");
  const tablaPedidos = page.getByRole("region", { name: "Tabla de pedidos con desplazamiento horizontal" });
  expect(await tablaPedidos.getByRole("row").count()).toBeGreaterThan(1);
  await expect(tablaPedidos.getByRole("link", { name: String(pedido.numero), exact: true })).toBeVisible();
  const anchoPedidos = await page.evaluate(() => ({ documento: document.documentElement.scrollWidth, ventana: document.documentElement.clientWidth }));
  expect(anchoPedidos.documento).toBeLessThanOrEqual(anchoPedidos.ventana + 1);
  const scrollPedidos = await tablaPedidos.evaluate((region) => ({ contenido: region.scrollWidth, visible: region.clientWidth }));
  expect(scrollPedidos.contenido).toBeGreaterThan(scrollPedidos.visible);

  const contextoProductos = await browser.newContext({ baseURL: test.info().project.use.baseURL as string, viewport: { width: 768, height: 900 } });
  try {
    const paginaProductos = await contextoProductos.newPage();
    const lectorProductos = await crearAdminConPermisosE2e("resolucion-ancho-productos", [{ module: "PRODUCTS", action: "VIEW" }]);
    await loginAdminE2e(paginaProductos, lectorProductos);
    await paginaProductos.goto("/admin/productos");
    const tablaProductos = paginaProductos.getByRole("region", { name: "Tabla de productos con desplazamiento horizontal" });
    await expect(tablaProductos.getByRole("row").first()).toBeVisible();
    expect(await tablaProductos.getByRole("row").count()).toBeGreaterThan(1);
    const anchoProductos = await paginaProductos.evaluate(() => ({ documento: document.documentElement.scrollWidth, ventana: document.documentElement.clientWidth }));
    expect(anchoProductos.documento).toBeLessThanOrEqual(anchoProductos.ventana + 1);
    const scrollProductos = await tablaProductos.evaluate((region) => ({ contenido: region.scrollWidth, visible: region.clientWidth }));
    expect(scrollProductos.contenido).toBeGreaterThan(scrollProductos.visible);
  } finally {
    await contextoProductos.close();
  }
});
