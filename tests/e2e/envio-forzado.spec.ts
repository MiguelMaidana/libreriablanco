import { expect, test, type Page, type Request } from "@playwright/test";
import { PRODUCTOS } from "./datos-ejemplo";
import {
  completarDatos,
  compradorPrueba,
  itemsDe,
  leerCarritoGuardado,
  limpiarDatosDePrueba,
  lineaDe,
  pedidoPorToken,
  pedidosDe,
  clientesDe,
  restaurarSettings,
  sembrarCarrito,
  solicitudesDe,
  tokenDeUrl,
  emailPrueba,
  type LineaSembrada,
} from "./helpers/pedidos";
import { exigirSupabaseLocal } from "./helpers/supabase-local";

// QA de carrito-checkout: "envío forzado" de las Server Actions. El diseño supuso que el e2e no podía forzar un POST de
// acción a mano; sí se puede interceptando la petición real del navegador (page.route) y adulterando su cuerpo antes de
// que llegue al servidor. Así se prueba el cableado real (acción + validación + catálogo + base), no solo la orquestación
// con dependencias falsas. Proyecto "mutaciones-forzados": escribe en la base LOCAL, en serie, y limpia los datos de
// prueba (@e2e.example) en `afterAll`.

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

test.beforeAll(async () => {
  exigirSupabaseLocal();
  await limpiarDatosDePrueba();
});

test.afterAll(async () => {
  await limpiarDatosDePrueba();
  await restaurarSettings();
});

type Objeto = Record<string, unknown>;
const MENSAJE_ERROR = "No pudimos completar la operación. Intentá nuevamente.";

function esAccion(peticion: Request): boolean {
  return peticion.method() === "POST" && Boolean(peticion.headers()["next-action"]);
}

/**
 * Intercepta el POST de la Server Action de `ruta` y deja que `alterar` modifique el primer argumento (la entrada del
 * formulario) antes de enviarlo. La petición real del navegador sigue su camino con el cuerpo adulterado.
 */
async function forzarAccion(page: Page, ruta: "checkout" | "arrepentimiento", alterar: (entrada: Objeto) => void): Promise<void> {
  await page.route(`**/${ruta}`, async (route) => {
    const peticion = route.request();
    const cuerpo = peticion.postData();
    if (!esAccion(peticion) || !cuerpo) {
      await route.continue();
      return;
    }
    const argumentos = JSON.parse(cuerpo) as unknown[];
    alterar(argumentos[0] as Objeto);
    await route.continue({ postData: JSON.stringify(argumentos) });
  });
}

const lineaEnviada = (entrada: Objeto): Objeto => (entrada.lineas as Objeto[])[0];

async function enviarYEsperarRespuesta(page: Page, boton: string): Promise<void> {
  await Promise.all([
    page.waitForResponse((respuesta) => esAccion(respuesta.request())),
    page.getByRole("button", { name: boton }).click(),
  ]);
}

async function prepararCheckout(page: Page, lineas: LineaSembrada[], email: string): Promise<void> {
  await sembrarCarrito(page, lineas);
  await page.goto("/checkout");
  await completarDatos(page, { ...compradorPrueba("forzado"), email });
}

test.describe("checkout: el servidor no confía en lo que manda el navegador", () => {
  test("un precio adulterado no crea el pedido: se muestra el precio real y el carrito conserva el vigente", async ({ page }) => {
    const ledesma = await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 2 });
    const email = emailPrueba("precio");
    await forzarAccion(page, "checkout", (entrada) => {
      lineaEnviada(entrada).precioVisto = 1;
    });
    await prepararCheckout(page, [ledesma], email);

    await enviarYEsperarRespuesta(page, "Confirmar pedido");

    const aviso = page.getByRole("alert").filter({ hasText: "Actualizamos tu carrito" });
    await expect(aviso).toContainText(/El precio de .+ cambió/);
    expect(await pedidosDe(email)).toHaveLength(0);
    expect(await clientesDe(email)).toHaveLength(0);
    const guardado = (await leerCarritoGuardado(page)) as LineaSembrada[];
    expect(guardado[0].precio).toBe(ledesma.precio);
    expect(guardado[0].cantidad).toBe(2);
  });

  test("campos extra de total, subtotal, precio y nombre se ignoran: el pedido guarda el total y el nombre de la base", async ({ page }) => {
    const ledesma = await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 2 });
    const email = emailPrueba("extras");
    await forzarAccion(page, "checkout", (entrada) => {
      entrada.total = 1;
      entrada.subtotal = 1;
      entrada.estado = "COMPLETED";
      entrada.status = "COMPLETED";
      Object.assign(lineaEnviada(entrada), { precio: 1, nombre: "Hackeado", sku: "HACK", total: 1 });
    });
    await prepararCheckout(page, [ledesma], email);

    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await page.waitForURL(/\/compra-exitosa\?token=/);

    const pedido = await pedidoPorToken(tokenDeUrl(page.url()));
    expect(pedido).toBeTruthy();
    expect(Number(pedido?.total)).toBe(ledesma.precio * 2);
    expect(pedido?.status).toBe("NEW");
    const items = await itemsDe(String(pedido?.id));
    expect(items).toHaveLength(1);
    expect(items[0].product_name_snapshot).toBe(PRODUCTOS.ledesmaEspiral.nombre);
    expect(items[0].sku_snapshot).not.toBe("HACK");
    expect(Number(items[0].unit_price)).toBe(ledesma.precio);
  });

  test("cantidades fuera de 1 a 99, decimales o no numéricas se rechazan sin crear el pedido", async ({ page }) => {
    const ledesma = await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 });
    const email = emailPrueba("cantidad");
    let cantidadForzada: unknown = 1000;
    await forzarAccion(page, "checkout", (entrada) => {
      lineaEnviada(entrada).cantidad = cantidadForzada;
    });
    await prepararCheckout(page, [ledesma], email);

    for (const valor of [1000, 100, 0, -1, 2.5, "abc"]) {
      cantidadForzada = valor;
      await enviarYEsperarRespuesta(page, "Confirmar pedido");
      await expect(page.getByRole("alert").filter({ hasText: MENSAJE_ERROR }), `cantidad ${String(valor)}`).toBeVisible();
      await expect(page).toHaveURL(/\/checkout$/);
      expect(await pedidosDe(email), `cantidad ${String(valor)}`).toHaveLength(0);
    }
  });

  test("un producto inventado es 'no disponible': no se crea nada y se avisa", async ({ page }) => {
    const ledesma = await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 });
    const email = emailPrueba("inventado");
    await forzarAccion(page, "checkout", (entrada) => {
      lineaEnviada(entrada).productoId = "00000000-0000-4000-8000-000000000999";
    });
    await prepararCheckout(page, [ledesma], email);

    await enviarYEsperarRespuesta(page, "Confirmar pedido");

    await expect(page.getByRole("alert").filter({ hasText: "ya no está disponible" })).toBeVisible();
    expect(await pedidosDe(email)).toHaveLength(0);
  });

  test("sin clave de solicitud (idempotencia) no se crea el pedido y se muestra el mensaje amigable", async ({ page }) => {
    const ledesma = await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 });
    const email = emailPrueba("sinclave");
    await forzarAccion(page, "checkout", (entrada) => {
      delete entrada.claveSolicitud;
    });
    await prepararCheckout(page, [ledesma], email);

    await enviarYEsperarRespuesta(page, "Confirmar pedido");

    await expect(page.getByRole("alert").filter({ hasText: MENSAJE_ERROR })).toBeVisible();
    expect(await pedidosDe(email)).toHaveLength(0);
  });

  test("campos que exceden el largo máximo se rechazan con el error en cada campo", async ({ page }) => {
    const ledesma = await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 });
    const email = emailPrueba("largos");
    const emailLargo = `${"e".repeat(245)}@e2e.example`;
    await forzarAccion(page, "checkout", (entrada) => {
      entrada.nombre = "N".repeat(61);
      entrada.apellido = "A".repeat(61);
      entrada.email = emailLargo;
      entrada.telefono = "1".repeat(31);
    });
    await prepararCheckout(page, [ledesma], email);

    await enviarYEsperarRespuesta(page, "Confirmar pedido");

    for (const campo of ["nombre", "apellido", "email", "telefono"]) {
      await expect(page.locator(`#${campo}-error`), campo).toContainText(/máximo|válido/);
    }
    expect(await pedidosDe(email)).toHaveLength(0);
    expect(await pedidosDe(emailLargo)).toHaveLength(0);
  });

  test("datos fiscales forzados con la factura plegada: DNI de 6 dígitos o CUIT de 10 se rechazan", async ({ page }) => {
    const ledesma = await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 });
    const email = emailPrueba("fiscalmal");
    let documento: Objeto = { tipoDocumento: "DNI", numeroDocumento: "123456" };
    await forzarAccion(page, "checkout", (entrada) => {
      Object.assign(entrada, { facturaAbierta: true, ...documento });
    });
    await prepararCheckout(page, [ledesma], email);

    for (const caso of [
      { tipoDocumento: "DNI", numeroDocumento: "123456" },
      { tipoDocumento: "CUIT", numeroDocumento: "2012345678" },
      { tipoDocumento: "PASAPORTE", numeroDocumento: "12345678" },
    ]) {
      documento = caso;
      await enviarYEsperarRespuesta(page, "Confirmar pedido");
      await expect(page.getByRole("alert").filter({ hasText: "Revisá los datos marcados" }), JSON.stringify(caso)).toBeVisible();
      expect(await pedidosDe(email), JSON.stringify(caso)).toHaveLength(0);
    }
  });

  test("un CUIT de 11 dígitos con verificador incorrecto se acepta y se guarda normalizado (R-A3)", async ({ page }) => {
    const ledesma = await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 });
    const email = emailPrueba("cuit");
    await forzarAccion(page, "checkout", (entrada) => {
      Object.assign(entrada, {
        facturaAbierta: true,
        tipoDocumento: "CUIT",
        numeroDocumento: "20-12345678-0",
        condicionFiscal: "MONOTRIBUTISTA",
        razonSocial: "  Prueba SRL  ",
      });
    });
    await prepararCheckout(page, [ledesma], email);

    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await page.waitForURL(/\/compra-exitosa\?token=/);

    const pedido = await pedidoPorToken(tokenDeUrl(page.url()));
    expect(pedido?.billing_document_type).toBe("CUIT");
    expect(pedido?.billing_document_number).toBe("20123456780");
    expect(pedido?.billing_tax_condition).toBe("MONOTRIBUTISTA");
    expect(pedido?.billing_business_name).toBe("Prueba SRL");
    const cliente = (await clientesDe(email))[0];
    expect(cliente.document_number).toBe("20123456780");
    expect(cliente.business_name).toBe("Prueba SRL");
  });

  test("un reenvío idéntico de la misma petición (misma clave de solicitud) no duplica el pedido", async ({ page }) => {
    const ledesma = await lineaDe(PRODUCTOS.ledesmaEspiral.slug, { cantidad: 1 });
    const email = emailPrueba("replay");
    const tokens: string[] = [];
    await page.route("**/checkout", async (route) => {
      if (!esAccion(route.request())) {
        await route.continue();
        return;
      }
      const primera = await route.fetch();
      const segunda = await route.fetch();
      for (const respuesta of [primera, segunda]) {
        const token = (await respuesta.text()).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
        if (token) tokens.push(token);
      }
      await route.fulfill({ response: segunda });
    });
    await prepararCheckout(page, [ledesma], email);

    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await page.waitForURL(/\/compra-exitosa\?token=/);

    expect(tokens).toHaveLength(2);
    expect(tokens[1]).toBe(tokens[0]);
    expect(await pedidosDe(email)).toHaveLength(1);
    expect(await clientesDe(email)).toHaveLength(1);
  });
});

test.describe("arrepentimiento: el servidor valida el envío forzado", () => {
  test("motivo excedido y email inválido forzados no guardan la solicitud y muestran los errores por campo", async ({ page }) => {
    const email = emailPrueba("arrep-forzado");
    await forzarAccion(page, "arrepentimiento", (entrada) => {
      entrada.motivo = "m".repeat(1001);
      entrada.email = "no-es-un-email";
    });
    await page.goto("/arrepentimiento");
    await page.getByLabel("Número de pedido").fill("LB-1001");
    await page.getByLabel("Email con el que compraste").fill(email);

    await enviarYEsperarRespuesta(page, "Enviar solicitud");

    await expect(page.locator("#motivo-error")).toContainText(/máximo/);
    await expect(page.locator("#email-error")).toBeVisible();
    expect(await solicitudesDe(email)).toHaveLength(0);
    expect(await solicitudesDe("no-es-un-email")).toHaveLength(0);
  });

  test("sin campos obligatorios, la acción responde con errores y no guarda nada", async ({ page }) => {
    const email = emailPrueba("arrep-vacio");
    await forzarAccion(page, "arrepentimiento", (entrada) => {
      delete entrada.numeroPedido;
      delete entrada.email;
    });
    await page.goto("/arrepentimiento");
    await page.getByLabel("Número de pedido").fill("LB-1001");
    await page.getByLabel("Email con el que compraste").fill(email);

    await enviarYEsperarRespuesta(page, "Enviar solicitud");

    await expect(page.locator("#numeroPedido-error")).toBeVisible();
    await expect(page.locator("#email-error")).toBeVisible();
    expect(await solicitudesDe(email)).toHaveLength(0);
  });
});
