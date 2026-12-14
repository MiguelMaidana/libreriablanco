import { test, expect } from "@playwright/test";
import { crearAdminConPermisosE2e, limpiarAdminsE2e, loginAdminE2e } from "./helpers/admin";
import { exigirSupabaseLocal, rest } from "./helpers/supabase-local";
import {
  emailPrueba,
  lineaDe,
  sembrarCarrito,
  solicitudesDe,
  compradorPrueba,
  completarDatos,
  itemsDe,
  pedidoPorToken,
  tokenDeUrl,
  limpiarDatosDePrueba,
} from "./helpers/pedidos";
import { PRODUCTOS } from "./datos-ejemplo";

test.setTimeout(120000);
test.beforeAll(() => {
  exigirSupabaseLocal();
});

test("R8 · solicitud sin pedido conocido conserva el código y deja visible el fallo de correo", async ({
  page,
}) => {
  const email = emailPrueba("revocacion-legal");
  try {
    await page.goto("/arrepentimiento");
    await page.getByLabel("Número de pedido").fill("LB-0000000");
    await page.getByLabel("Email con el que compraste").fill(email);
    await page.getByRole("button", { name: "Enviar solicitud" }).click();
    const codigo = page.getByTestId("codigo-constancia");
    await expect(codigo).toHaveText(/^ARR-/);
    const solicitudes = await solicitudesDe(email);
    expect(solicitudes).toHaveLength(1);
    expect(solicitudes[0].confirmation_code).toBe((await codigo.innerText()).trim());
    await expect
      .poll(async () => {
        const respuesta = await rest(
          "servicio",
          "GET",
          "legal_receipts?select=state&withdrawal_id=eq." + solicitudes[0].id,
        );
        return respuesta.json;
      })
      .toEqual([{ state: "failed" }]);
  } finally {
    await rest("servicio", "DELETE", "withdrawal_requests?email=eq." + encodeURIComponent(email));
  }
});

for (const tipo of ["A", "B"] as const) {
  test(
    "R11 · impresión privada de " + tipo + " con datos fiscales ficticios sin emisión",
    async ({ page }) => {
      const admin = await crearAdminConPermisosE2e("impresion", [
        { module: "INVOICES", action: "VIEW" },
        ...(tipo === "A"
          ? [
              { module: "INVOICES", action: "CREATE" },
              { module: "SETTINGS", action: "VIEW" },
              { module: "SETTINGS", action: "EDIT" },
            ]
          : []),
      ]);
      const original = await rest(
        "servicio",
        "GET",
        "legal_settings?id=eq.1&select=business_name,commercial_address,gross_income_registration,activity_start",
      );
      const [previo] = original.json as Record<string, string | null>[];
      let pedidoId = "";
      try {
        await sembrarCarrito(page, [
          await lineaDe(PRODUCTOS.rivadavia.slug, { variante: "Rayado" }),
        ]);
        await page.goto("/checkout");
        await completarDatos(page, compradorPrueba("fiscal-e2e-legal"));
        await page.getByRole("button", { name: "Confirmar pedido" }).click();
        await page.waitForURL(/\/compra-exitosa\?token=/);
        const pedido = await pedidoPorToken(tokenDeUrl(page.url()));
        if (!pedido) throw new Error("Falta el pedido de prueba");
        pedidoId = String(pedido.id);
        const [item] = await itemsDe(pedidoId);
        const total = Number(pedido.total),
          tasa = Number(item.vat_rate_snapshot);
        const neto = tasa ? Number((total / (1 + tasa / 100)).toFixed(2)) : 0;
        const iva = tasa ? Number((total - neto).toFixed(2)) : 0;
        const actualizacion = await rest("servicio", "PATCH", "orders?id=eq." + pedidoId, {
          status: "CONFIRMED",
          payment_confirmed_at: new Date().toISOString(),
        });
        expect(actualizacion.status).toBeLessThan(300);
        const payload = {
          issuerCuit: "20123456789",
          issuerCondition: "RESPONSABLE_INSCRIPTO",
          pointOfSale: 1,
          voucherType: tipo,
          voucherNumber: 9912,
          documentType: tipo === "A" ? 80 : 96,
          documentNumber: tipo === "A" ? "30712345678" : "12345678",
          condition: tipo === "A" ? "MONOTRIBUTISTA" : "CONSUMIDOR_FINAL",
          businessName: tipo === "A" ? "Receptor de prueba" : null,
          date: "20261214",
          total,
        };
        const alta = await rest("servicio", "POST", "arca_invoices?select=id", {
          order_id: pedidoId,
          issuer_cuit: payload.issuerCuit,
          point_of_sale: 1,
          voucher_type: tipo === "A" ? 1 : 6,
          voucher_number: payload.voucherNumber,
          status: "authorized",
          payload,
          cae: "12345678901234",
          cae_expires_on: "2026-12-31",
          total,
          created_by: admin.id,
        });
        expect(alta.status).toBeLessThan(300);
        const [factura] = alta.json as { id: string }[];
        const detalle = await rest("servicio", "POST", "arca_invoice_items", {
          invoice_id: factura.id,
          order_item_id: item.id,
          description: item.product_name_snapshot,
          quantity: item.quantity,
          original_vat_rate: tasa,
          applied_vat_rate: tasa,
          subtotal: total,
          taxable_base: neto,
          vat_amount: iva,
          exempt_amount: tasa ? 0 : total,
        });
        expect(detalle.status).toBeLessThan(300);
        await loginAdminE2e(page, admin);
        if (tipo === "A") {
          await page.goto("/admin/configuracion");
          const form = page.locator("form").filter({ hasText: "Guardar identificación" });
          await form.getByLabel("Razón social").fill("Emisor E2E legal");
          await form.getByLabel("Domicilio comercial").fill("Calle de prueba 123");
          await form.getByLabel("Ingresos brutos").fill("IIBB-123");
          await form.getByLabel(/Inicio de actividades/).fill("01/04/1995");
          await form.getByText("Guardar identificación").click();
          await expect(form.getByLabel("Razón social")).toHaveValue("Emisor E2E legal");
          await expect
            .poll(
              async () =>
                (await rest("servicio", "GET", "legal_settings?id=eq.1&select=activity_start"))
                  .json,
            )
            .toEqual([{ activity_start: "1995-04-01" }]);
          await page.reload();
          await expect(form.getByLabel(/Inicio de actividades/)).toHaveValue("01/04/1995");
        }
        for (const ruta of ["", "/imprimir"]) {
          await page.goto("/admin/facturas/" + pedidoId + ruta);
          if (ruta) await page.emulateMedia({ media: "print" });
          else
            await expect(
              page.getByRole("link", { name: "Ver comprobante imprimible" }),
            ).toBeVisible();
          await expect(
            page.getByText(tipo === "A" ? "CUIT: 30-71234567-8" : "DNI: 12345678", { exact: true }),
          ).toBeVisible();
          await expect(
            page.getByText(
              "Condición frente al IVA: " + (tipo === "A" ? "Monotributista" : "Consumidor final"),
              { exact: true },
            ),
          ).toBeVisible();
          await expect(page.getByText(/Documento: (80|96)/)).toHaveCount(0);
          // QA H-04: la factura ya emitida conserva el emisor copiado al emitir; el cambio de Configuración no la altera.
          await expect(page.getByText("Emisor E2E legal")).toHaveCount(0);
          await expect(
            page
              .getByText(String(previo.business_name))
              .first(),
          ).toBeVisible();
          await expect(
            page.getByText(
              "Domicilio comercial: " +
                previo.commercial_address,
            ),
          ).toBeVisible();
          await expect(
            page.getByText(
              "Ingresos brutos: " + previo.gross_income_registration,
            ),
          ).toBeVisible();
          await expect(
            page.getByText(
              "Inicio de actividades: " +
                (previo.activity_start?.split("-").reverse().join("/") ?? "(ejemplo)"),
            ),
          ).toBeVisible();
          await expect(
            page.getByText(/Vista previa|Previsualizar factura|Confirmar y emitir/),
          ).toHaveCount(0);
          await expect(page.getByRole("checkbox")).toHaveCount(0);
        }
        await expect(page.getByRole("img", { name: /Código QR/ })).toBeVisible();
        if (tipo === "A") {
          await expect(page.getByText(/IVA Contenido/)).toHaveCount(0);
          await page.emulateMedia({ media: "screen" });
          for (const [previous_state, next_state] of [
            ["pending", "counter"],
            ["counter", "review"],
          ]) {
            const evento = await rest("servicio", "POST", "order_fiscal_events", {
              order_id: pedidoId,
              actor_id: admin.id,
              previous_state,
              next_state,
            });
            expect(evento.status).toBeLessThan(300);
          }
          await page.goto("/admin/facturas/" + pedidoId);
          await expect(page.getByRole("button", { name: "Resolver revisión" })).toBeVisible();
          await expect(
            page.getByRole("link", { name: "Ver comprobante imprimible" }),
          ).toBeVisible();
          await expect(
            page.getByText(/Vista previa|Previsualizar factura|Confirmar y emitir/),
          ).toHaveCount(0);
          await expect(page.getByRole("checkbox")).toHaveCount(0);
          return;
        }
        await expect(
          page.getByText("Régimen de Transparencia Fiscal al Consumidor (Ley 27.743)"),
        ).toBeVisible();
        await expect(page.getByText(/IVA Contenido/)).toContainText(
          iva.toLocaleString("es-AR", { minimumFractionDigits: 2 }),
        );
        // Formato de la factura B real de ARCA: totales con "Importe Otros Tributos", sin línea aparte.
        await expect(page.getByText(/Importe Otros Tributos/)).toBeVisible();
        await expect(page.getByText(/Otros Impuestos Nacionales Indirectos/)).toHaveCount(0);
      } finally {
        if (tipo === "A")
          await rest(
            "servicio",
            "PATCH",
            "legal_settings?id=eq.1&business_name=eq.Emisor%20E2E%20legal",
            previo,
          );
        if (pedidoId) await rest("servicio", "DELETE", "arca_invoices?order_id=eq." + pedidoId);
        await limpiarDatosDePrueba("fiscal");
        await limpiarAdminsE2e();
      }
    },
  );
}
for (const width of [320, 390, 1280]) {
  test("R1, R2, R4–R9 · tienda de " + width + " px", async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto("/");
    const boton = page.getByTestId("revocacion-inicial");
    await expect(boton).toHaveText("BOTÓN DE ARREPENTIMIENTO");
    await expect(boton).toBeInViewport({ ratio: 1 });
    const pie = page.getByRole("contentinfo");
    await expect(pie).toContainText("CUIT");
    await expect(pie).toContainText("Data Fiscal");
    await expect(pie.getByRole("link", { name: /Dirección General/ })).toHaveAttribute(
      "href",
      /^https:\/\/buenosaires\.gob\.ar\//,
    );
    await expect(pie.getByRole("link", { name: /Defensa de las y los/ })).toHaveAttribute(
      "href",
      "https://autogestion.produccion.gob.ar/consumidores",
    );
    await expect(pie.getByRole("link", { name: "libro de quejas on-line" })).toHaveAttribute(
      "href",
      "/libro-de-quejas",
    );
    await expect(page.getByText(/PRECIO SIN IMPUESTOS NACIONALES/).first()).toBeVisible();
    await boton.click();
    await expect(page.getByRole("main")).toContainText("10 días corridos");
    await pie.getByText("Términos y condiciones").click();
    await expect(page.getByRole("main")).toContainText("Ley 25.542");
    await pie.getByText("Política de privacidad").click();
    await expect(page.getByRole("main")).toContainText("Órgano de Control");
    await expect(page.getByRole("main")).not.toContainText(/borrador/i);
    await page.goto("/contacto");
    await expect(page.getByRole("main")).toContainText("Área responsable");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  });
  test("R3/R7 · precios y aceptación sin paso adicional " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 });
    await sembrarCarrito(page, [await lineaDe(PRODUCTOS.ledesmaEspiral.slug)]);
    for (const ruta of [
      "/tienda",
      "/producto/" + PRODUCTOS.ledesmaEspiral.slug,
      "/carrito",
      "/checkout",
    ]) {
      await page.goto(ruta);
      await expect(page.getByText(/PRECIO SIN IMPUESTOS NACIONALES/).first()).toBeVisible();
    }
    const texto = page.getByText(/Al confirmar aceptás los/).filter({ visible: true });
    await expect(texto).toHaveCount(1);
    await expect(texto.getByRole("link")).toHaveCount(2);
    await expect(page.getByRole("checkbox", { name: /acepto|términos|privacidad/i })).toHaveCount(
      0,
    );
    await expect(page.getByText(/Usamos tus datos para procesar/)).toBeVisible();
    if (process.env.E2E_MP_UI === "1") {
      await page.getByRole("radio", { name: /Mercado Pago/ }).check();
      await expect(page.getByRole("button", { name: "Pagar con Mercado Pago" })).toBeVisible();
      await expect(texto).toBeVisible();
    }
  });
}

test("R7 · carrito antiguo sin neto inventado si cambió el precio", async ({ page }) => {
  const linea = await lineaDe(PRODUCTOS.ledesmaEspiral.slug);
  await sembrarCarrito(page, [{ ...linea, precio: linea.precio + 1 }]);
  await page.goto("/carrito");
  const fila = page.getByTestId("linea-carrito");
  await expect(fila).toContainText("Precio cambiado o no disponible");
  await expect(fila).not.toContainText("PRECIO SIN IMPUESTOS NACIONALES");
});

test("R5 · editar calendario exige SETTINGS:EDIT y persiste los cambios", async ({ page }) => {
  const fecha = "2098-06-12";
  const recurso = "non_working_days?day=eq." + fecha;
  const previa = await rest("servicio", "GET", recurso);
  expect(previa.json).toEqual([]);
  const original = await rest("servicio", "GET", "legal_settings?select=reviews");
  const [anterior] = original.json as { reviews: Record<string, unknown> }[];
  expect(anterior.reviews["2098"]).toBeUndefined();
  try {
    await loginAdminE2e(
      page,
      await crearAdminConPermisosE2e("editarcal", [
        { module: "SETTINGS", action: "VIEW" },
        { module: "SETTINGS", action: "EDIT" },
      ]),
    );
    await page.goto("/admin/configuracion");
    const form = page
      .locator("form")
      .filter({ has: page.getByRole("button", { name: "Guardar día" }) });
    await form.locator('input[name="day"]').fill(fecha);
    await form.locator('input[name="reason"]').fill("Inhábil de prueba");
    await form.locator('input[name="source"]').fill("Prueba local");
    await form.getByText("Guardar día").click();
    const grupo = page.locator("details").filter({ hasText: "Inhábil de prueba" });
    await expect(grupo).toHaveCount(1);
    await page.reload();
    await grupo.locator("summary").click();
    await grupo.getByRole("button", { name: "Eliminar " + fecha }).click();
    await expect(grupo).toHaveCount(0);
  } finally {
    await rest("servicio", "DELETE", recurso + "&source=eq.Prueba%20local");
    await limpiarAdminsE2e();
  }
});

test("R5 · presentación, fallo sin proveedor, reenvío manual y registro de respuesta", async ({
  page,
}) => {
  const email = emailPrueba("libro");
  const texto = "Sugerencia de prueba " + email + "\n<contenido literal>";
  try {
    await page.goto("/libro-de-quejas");
    await page.getByLabel("Nombre y apellido").fill("Persona Ficticia");
    await page.getByLabel("Número de documento").fill("00000000");
    await page.getByLabel("Teléfono").fill("1100000000");
    await page.getByLabel("Correo electrónico").fill(email);
    await page.getByLabel("Texto de la presentación").fill(texto);
    await page.getByRole("button", { name: "Enviar presentación" }).click();
    await expect(page.getByText(/Registramos tu presentación/)).toBeVisible();
    await loginAdminE2e(
      page,
      await crearAdminConPermisosE2e("libro", [
        { module: "COMPLAINTS", action: "VIEW" },
        { module: "COMPLAINTS", action: "EDIT" },
      ]),
    );
    await page.goto("/admin/quejas");
    const fila = page.getByRole("article").filter({ hasText: email });
    await expect(fila).toContainText("Vencimiento");
    await expect
      .poll(async () => {
        await page.reload();
        return fila.innerText();
      })
      .toContain("Fallido");
    await fila.getByText("Reenviar constancia").click();
    await expect(fila).toContainText("No se pudo confirmar");
    await fila.getByText("Ver presentación").click();
    await expect(fila).toContainText("<contenido literal>");
    // La hora se ingresa con precisión de segundos, después del alta.
    const hora = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 19);
    await fila.locator('input[name="at"]').fill(hora);
    await fila.getByText("Registrar respuesta").click();
    await expect(fila).toContainText("Respondida el");
    await page.goto("/admin/configuracion");
    await expect(page.getByText("No tenés permiso para ver esta sección")).toBeVisible();
  } finally {
    await rest("servicio", "DELETE", "complaints?email=eq." + encodeURIComponent(email));
    await limpiarAdminsE2e();
  }
});

test("R4/R5 · configuración no concede acceso al libro", async ({ page }) => {
  try {
    await loginAdminE2e(
      page,
      await crearAdminConPermisosE2e("calendario", [{ module: "SETTINGS", action: "VIEW" }]),
    );
    await page.goto("/admin/configuracion");
    await expect(page.getByText("Feriados y días no hábiles")).toBeVisible();
    await expect(page.getByRole("button", { name: "Guardar día" })).toBeDisabled();
    await page.goto("/admin/quejas");
    await expect(page.getByText("No tenés permiso para ver esta sección")).toBeVisible();
  } finally {
    await limpiarAdminsE2e();
  }
});
