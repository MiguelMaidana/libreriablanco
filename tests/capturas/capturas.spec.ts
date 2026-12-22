import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import { crearSuperAdminE2e, loginAdminE2e, type AdminE2e } from "../e2e/helpers/admin";
import { abrirFactura, completarDatos, lineaDe, sembrarCarrito } from "../e2e/helpers/pedidos";
import { rest } from "../e2e/helpers/supabase-local";

// Genera docs/capturas/*.png con los datos de supabase/capturas/datos-demo.sql. No limpia: es una base de demostración.
const DESTINO = process.env.CAPTURAS_DESTINO ?? "docs/capturas/";
const ID = (n: string) => `dd000000-0000-4000-8000-0000000002${n.slice(-2)}`;

async function foto(page: Page, nombre: string, opciones: { completa?: boolean } = {}) {
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.evaluate(() => document.fonts?.ready);
  await page.screenshot({ path: `${DESTINO}${nombre}.png`, fullPage: opciones.completa ?? false, animations: "disabled" });
}
async function fotoDe(elemento: Locator, nombre: string) {
  await elemento.scrollIntoViewIfNeeded();
  await elemento.screenshot({ path: `${DESTINO}${nombre}.png`, animations: "disabled" });
}
/** La sección (o el bloque contenedor) que tiene un encabezado con ese texto. */
function seccion(page: Page, titulo: RegExp): Locator {
  return page.locator("section, form, fieldset, article").filter({ has: page.getByRole("heading", { name: titulo }) }).last();
}

let admin: AdminE2e;

test.describe.configure({ mode: "serial" });

test("tienda", async ({ page, browser }) => {
  await page.goto("/");
  await foto(page, "tienda-inicio");
  await page.goto("/producto/producto-de-ejemplo-04");
  await foto(page, "tienda-ficha-producto");
  await page.goto("/terminos-y-condiciones");
  await foto(page, "tienda-terminos");
  await page.goto("/privacidad");
  await foto(page, "tienda-privacidad");
  await page.goto("/libro-de-quejas");
  await foto(page, "tienda-libro-de-quejas");
  await page.goto("/arrepentimiento");
  await foto(page, "tienda-arrepentimiento");
  // Sucursales: /contacto con Murguiondo y Chilavert (mapas embebidos) y el pie de página.
  // Ventana alta: los mapas (iframes con carga diferida) quedan visibles y cargados en la captura completa.
  await page.setViewportSize({ width: 1366, height: 2300 });
  await page.goto("/contacto");
  for (const mapa of await page.locator("iframe").all()) {
    await mapa.scrollIntoViewIfNeeded();
    await mapa.contentFrame().locator("body *").first().waitFor({ timeout: 20_000 }).catch(() => undefined);
    await page.waitForTimeout(3000);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await foto(page, "tienda-contacto", { completa: true });
  await page.setViewportSize({ width: 1366, height: 900 });
  await fotoDe(page.locator("footer").last(), "tienda-pie");

  const movil = await browser.newContext({ ...devices["iPhone 13"], locale: "es-AR" });
  const telefono = await movil.newPage();
  await telefono.goto("/");
  await foto(telefono, "tienda-inicio-movil");
  await movil.close();

  const compra = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: "es-AR" });
  const cliente = await compra.newPage();
  await sembrarCarrito(cliente, [await lineaDe("producto-de-ejemplo-01", { cantidad: 2 }), await lineaDe("producto-de-ejemplo-02")]);
  await cliente.goto("/carrito");
  await foto(cliente, "tienda-carrito");
  await cliente.goto("/checkout");
  await completarDatos(cliente, { nombre: "Ana", apellido: "Gómez", email: "ana.gomez@cliente.example", telefono: "11 5555-1001" });
  await foto(cliente, "tienda-checkout", { completa: true });
  await fotoDe(cliente.locator('section[aria-labelledby="titulo-retiro"]'), "tienda-checkout-retiro");
  await abrirFactura(cliente);
  await cliente.getByLabel("CUIT").fill("30712345678");
  await cliente.getByLabel("Condición fiscal").selectOption("RESPONSABLE_INSCRIPTO");
  await cliente.getByLabel("Razón social").fill("Papelera Sur S.A. (ejemplo)");
  await fotoDe(cliente.locator("details", { hasText: "¿Necesitás factura A?" }), "tienda-checkout-factura-a");
  await compra.close();

  const transferencia = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: "es-AR" });
  const comprador = await transferencia.newPage();
  await sembrarCarrito(comprador, [await lineaDe("producto-de-ejemplo-04"), await lineaDe("producto-de-ejemplo-10", { cantidad: 2 })]);
  await comprador.goto("/checkout");
  await completarDatos(comprador, { nombre: "Julieta", apellido: "Ríos", email: "julieta.rios@cliente.example", telefono: "11 5555-1010" });
  await comprador.getByRole("button", { name: /Confirmar pedido/ }).click();
  await comprador.waitForURL("**/compra-exitosa**");
  await foto(comprador, "tienda-compra-transferencia", { completa: true });
  await transferencia.close();
});

test("panel", async ({ page }) => {
  admin = await crearSuperAdminE2e("capturas");
  await rest("servicio", "PATCH", `admin_profiles?id=eq.${admin.id}`, { full_name: "Equipo de la librería" });
  await page.goto("/admin/login");
  await foto(page, "admin-ingreso");
  await loginAdminE2e(page, admin);
  await foto(page, "admin-inicio-indicadores");

  await page.goto("/admin/pedidos");
  await foto(page, "admin-pedidos-lista");
  await page.goto(`/admin/pedidos/${ID("LB-2003")}`);
  await foto(page, "admin-pedido-detalle", { completa: true });
  await page.goto(`/admin/pedidos/${ID("LB-2006")}`);
  const acciones = seccion(page, /Acciones del pedido/);
  await page.getByLabel("Motivo de cancelación").selectOption("OUT_OF_STOCK");
  await acciones.getByRole("button", { name: "Cancelar pedido" }).click();
  await expect(page.getByRole("dialog").or(page.getByRole("alertdialog")).first()).toBeVisible();
  await foto(page, "admin-pedido-cancelar");
  await page.keyboard.press("Escape");

  await page.goto("/admin/devoluciones");
  await foto(page, "admin-devoluciones");
  await page.goto("/admin/arrepentimientos");
  await foto(page, "admin-arrepentimientos");

  await page.goto("/admin/facturas");
  await foto(page, "admin-facturacion-lista", { completa: true });
  const resumen = page.getByRole("heading", { name: /Resumen/ }).first();
  if (await resumen.count()) await fotoDe(seccion(page, /Resumen/), "admin-facturacion-resumen");
  else await foto(page, "admin-facturacion-resumen", { completa: true });
  await page.goto(`/admin/facturas/${ID("LB-2006")}`);
  await page.getByRole("button", { name: "Previsualizar factura" }).click();
  await expect(page.getByText(/Vista previa/)).toBeVisible();
  await foto(page, "admin-facturacion-pedido", { completa: true });
  await page.goto(`/admin/facturas/${ID("LB-2003")}/imprimir`);
  await foto(page, "admin-factura-comprobante", { completa: true });
  await page.goto(`/admin/facturas/${ID("LB-2002")}/imprimir`);
  await foto(page, "admin-factura-comprobante-b", { completa: true });

  await page.goto("/admin/quejas");
  await foto(page, "admin-quejas");
  await page.goto("/admin/productos");
  await foto(page, "admin-productos-lista");
  const producto = await rest("servicio", "GET", "products?slug=eq.producto-de-ejemplo-04&select=id");
  await page.goto(`/admin/productos/${(producto.json as { id: string }[])[0].id}`);
  await foto(page, "admin-producto-edicion");
  await page.goto("/admin/categorias");
  await foto(page, "admin-categorias");
  await page.goto("/admin/clientes");
  await foto(page, "admin-clientes");

  await page.goto("/admin/configuracion");
  await foto(page, "admin-configuracion-comercio");
  await fotoDe(page.locator('form[aria-labelledby="titulo-contacto"]'), "admin-configuracion-sucursales");
  const legal = page.getByRole("heading", { name: /legal|identificación|emisor/i }).first();
  if (await legal.count()) await fotoDe(seccion(page, /legal|identificación|emisor/i), "admin-configuracion-legal");
  const feriados = page.getByRole("heading", { name: /feriad|calendario|días no hábiles/i }).first();
  if (await feriados.count()) await fotoDe(seccion(page, /feriad|calendario|días no hábiles/i), "admin-configuracion-feriados");

  await page.goto("/admin/usuarios");
  await foto(page, "admin-usuarios");
  await page.goto("/admin/roles");
  await foto(page, "admin-roles");
});
