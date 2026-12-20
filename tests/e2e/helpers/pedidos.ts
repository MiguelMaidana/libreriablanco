import { execFileSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";
import { DOMINIO_EMAIL_PRUEBA, SETTINGS_EJEMPLO, TEXTOS_COMPRA, TRANSFERENCIA_EJEMPLO } from "../datos-ejemplo";
import { exigirSupabaseLocal, rest } from "./supabase-local";

/**
 * Helpers de los specs de compra: carrito sembrado en el navegador, formulario, lectura de pedidos con la service role
 * LOCAL por REST y limpieza de los datos de prueba (por el dominio de email `@e2e.example`).
 * Nunca imprimen claves; `exigirSupabaseLocal` corta si la base no es local.
 */

const CLAVE_CARRITO = "lb-carrito-v1";
export const NOMBRE_CAMPO_TRAMPA = "ref_interna_k3";

type Fila = Record<string, unknown>;

function filas(json: unknown): Fila[] {
  return Array.isArray(json) ? (json as Fila[]) : [];
}

export type LineaSembrada = {
  productoId: string;
  varianteId: string | null;
  slug: string;
  nombre: string;
  variante: string | null;
  precio: number;
  cantidad: number;
};

export type DatosComprador = { nombre: string; apellido: string; email: string; telefono: string };

/** Email de prueba único por llamada, siempre dentro del dominio que limpia `limpiarDatosDePrueba`. */
export function emailPrueba(etiqueta: string): string {
  const azar = Math.random().toString(36).slice(2, 8);
  return `${etiqueta}-${azar}@${DOMINIO_EMAIL_PRUEBA}`;
}

export function compradorPrueba(etiqueta: string, cambios: Partial<DatosComprador> = {}): DatosComprador {
  return { nombre: "Ana", apellido: "Prueba", email: emailPrueba(etiqueta), telefono: "11 5555-0000", ...cambios };
}

/** Producto del catálogo público (clave anónima) por slug, con sus variantes. */
export async function productoPorSlug(slug: string): Promise<{
  id: string;
  nombre: string;
  precio: number;
  variantes: Array<{ id: string; atributo: string; valor: string }>;
}> {
  const producto = filas((await rest("anon", "GET", `catalog_products?select=id,name,effective_price&slug=eq.${slug}`)).json)[0];
  expect(producto, `producto ${slug} en el seed`).toBeTruthy();
  const id = String(producto.id);
  const variantes = filas((await rest("anon", "GET", `product_variants?select=id,attribute_name,value&product_id=eq.${id}`)).json);
  return {
    id,
    nombre: String(producto.name),
    precio: Number(producto.effective_price),
    variantes: variantes.map((variante) => ({
      id: String(variante.id),
      atributo: String(variante.attribute_name),
      valor: String(variante.value),
    })),
  };
}

/** Arma una línea de carrito igual a la que guarda la tienda. */
export async function lineaDe(slug: string, opciones: { variante?: string; cantidad?: number; precio?: number } = {}): Promise<LineaSembrada> {
  const producto = await productoPorSlug(slug);
  const variante = opciones.variante ? producto.variantes.find((candidata) => candidata.valor === opciones.variante) : null;
  if (opciones.variante) expect(variante, `variante ${opciones.variante} de ${slug}`).toBeTruthy();
  return {
    productoId: producto.id,
    varianteId: variante ? variante.id : null,
    slug,
    nombre: producto.nombre,
    variante: variante ? `${variante.atributo}: ${variante.valor}` : null,
    precio: opciones.precio ?? producto.precio,
    cantidad: opciones.cantidad ?? 1,
  };
}

/** Siembra el carrito en `localStorage` antes de que cargue cualquier página. */
export async function sembrarCarrito(page: Page, lineas: ReadonlyArray<LineaSembrada | unknown>): Promise<void> {
  await page.addInitScript(
    ({ clave, contenido }) => {
      // Solo la primera vez por contexto: así un recargo no pisa el carrito ya modificado.
      if (!window.sessionStorage.getItem("e2e-carrito-sembrado")) {
        window.localStorage.setItem(clave, contenido);
        window.sessionStorage.setItem("e2e-carrito-sembrado", "1");
      }
    },
    { clave: CLAVE_CARRITO, contenido: JSON.stringify(lineas) },
  );
}

export async function leerCarritoGuardado(page: Page): Promise<unknown> {
  const crudo = await page.evaluate((clave) => window.localStorage.getItem(clave), CLAVE_CARRITO);
  return crudo ? JSON.parse(crudo) : [];
}

export async function completarDatos(page: Page, datos: DatosComprador): Promise<void> {
  await page.getByLabel("Nombre", { exact: true }).fill(datos.nombre);
  await page.getByLabel("Apellido", { exact: true }).fill(datos.apellido);
  await page.getByLabel("Email", { exact: true }).fill(datos.email);
  await page.getByLabel("Teléfono", { exact: true }).fill(datos.telefono);
}

export async function abrirFactura(page: Page): Promise<void> {
  await page.locator("summary", { hasText: "¿Necesitás factura A?" }).click();
  await expect(page.getByLabel("CUIT")).toBeVisible();
}

/** Completa el campo trampa como lo haría un script (el comprador real nunca lo ve ni puede enfocarlo). */
export async function llenarCampoTrampa(page: Page, valor: string): Promise<void> {
  await page.locator(`input[name="${NOMBRE_CAMPO_TRAMPA}"]`).evaluate((elemento, texto) => {
    const entrada = elemento as HTMLInputElement;
    const asignar = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    asignar?.call(entrada, texto);
    entrada.dispatchEvent(new Event("input", { bubbles: true }));
  }, valor);
}

/** Número de pedido y token del enlace de `/compra-exitosa?token=...` ya abierto. */
export function tokenDeUrl(url: string): string {
  return new URL(url).searchParams.get("token") ?? "";
}

// ---------- Lectura y modificación de la base local (service role LOCAL) ----------

export async function pedidosDe(email: string): Promise<Fila[]> {
  const respuesta = await rest("servicio", "GET", `orders?select=*&contact_email=eq.${encodeURIComponent(email.toLowerCase())}&order=created_at.asc`);
  expect(respuesta.status).toBe(200);
  return filas(respuesta.json);
}

export async function pedidoPorToken(token: string): Promise<Fila | undefined> {
  const respuesta = await rest("servicio", "GET", `orders?select=*&public_token=eq.${token}`);
  return filas(respuesta.json)[0];
}

export async function itemsDe(pedidoId: string): Promise<Fila[]> {
  const respuesta = await rest("servicio", "GET", `order_items?select=*&order_id=eq.${pedidoId}&order=product_name_snapshot.asc`);
  expect(respuesta.status).toBe(200);
  return filas(respuesta.json);
}

export async function clientesDe(email: string): Promise<Fila[]> {
  const respuesta = await rest("servicio", "GET", `customers?select=*&email=eq.${encodeURIComponent(email.toLowerCase())}`);
  expect(respuesta.status).toBe(200);
  return filas(respuesta.json);
}

export async function solicitudesDe(email: string): Promise<Fila[]> {
  const respuesta = await rest("servicio", "GET", `withdrawal_requests?select=*&email=eq.${encodeURIComponent(email.toLowerCase())}`);
  expect(respuesta.status).toBe(200);
  return filas(respuesta.json);
}

export async function modificar(ruta: string, cuerpo: Record<string, unknown>): Promise<void> {
  const respuesta = await rest("servicio", "PATCH", ruta, cuerpo);
  expect(respuesta.status, `PATCH ${ruta.split("?")[0]}`).toBeLessThan(300);
}

/** Valores de `settings` del seed: se restauran en `finally` después de cada prueba que los cambia. */
export async function restaurarSettings(): Promise<void> {
  await modificar("settings?id=eq.1", {
    whatsapp_number: SETTINGS_EJEMPLO.whatsappNumber,
    transfer_alias: TRANSFERENCIA_EJEMPLO.alias,
    transfer_cbu: TRANSFERENCIA_EJEMPLO.cbu,
    transfer_holder: TRANSFERENCIA_EJEMPLO.holder,
    transfer_bank: TRANSFERENCIA_EJEMPLO.bank,
    transfer_instructions: TRANSFERENCIA_EJEMPLO.instructions,
    whatsapp_proof_template: TEXTOS_COMPRA.plantillaComprobante,
    whatsapp_shipping_template: TEXTOS_COMPRA.plantillaEnvio,
    pickup_text: TEXTOS_COMPRA.textoRetiro,
    // Columnas de admin-pedidos (valores por defecto de la migración).
    whatsapp_general_template: "Hola, quería hacer una consulta.",
    purchase_enabled: true,
    // Columnas de sucursales-informativas: el seed no carga Chilavert ni enlaces manuales.
    chilavert_branch_name: null,
    chilavert_address: null,
    chilavert_phone: null,
    chilavert_opening_hours: null,
    chilavert_whatsapp_number: null,
    murguiondo_maps_url: null,
    chilavert_maps_url: null,
  });
  const restauradas = await rest("servicio", "GET", "settings?select=chilavert_branch_name,chilavert_address,chilavert_phone,chilavert_opening_hours,chilavert_whatsapp_number,murguiondo_maps_url,chilavert_maps_url&id=eq.1");
  expect(restauradas.status, "leer columnas de sucursales").toBe(200);
  const fila = (Array.isArray(restauradas.json) ? restauradas.json[0] : null) as Record<string, unknown> | null;
  for (const columna of ["chilavert_branch_name", "chilavert_address", "chilavert_phone", "chilavert_opening_hours", "chilavert_whatsapp_number", "murguiondo_maps_url", "chilavert_maps_url"]) {
    expect(fila?.[columna], `restaurar settings.${columna}`).toBeNull();
  }
  const mail = await rest("servicio", "PATCH", "mail_notification_settings?id=eq.1", {
    notification_email: null,
    customer_email_enabled: false,
    sender_email: "onboarding@resend.dev",
    version: 1,
  });
  expect(mail.status, "restaurar configuración privada de notificaciones").toBeLessThan(300);
}

export function validarDockerLocal(endpoint: string) {
  if (!/^(?:unix:\/\/\/[^:\s]+|npipe:\/\/\/\/\.\/pipe\/[\w.-]+)$/.test(endpoint)) {
    throw new Error("La limpieza fiscal requiere un socket local de Docker.");
  }
  return endpoint;
}

// Solo se ejecuta para pedidos sintéticos de esta suite. El rol del servicio no puede borrar auditoría.
function limpiarEventosFiscales(pedidos: Fila[]) {
  exigirSupabaseLocal();
  const propios = pedidos.filter(p => typeof p.contact_email === "string" && p.contact_email.startsWith("fiscal-e2e-"));
  if (!propios.length) return;
  for (const p of propios) {
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(String(p.id)) ||
        !/^fiscal-e2e-[a-z0-9-]+@e2e\.example$/.test(String(p.contact_email))) throw new Error("Pedido fiscal de prueba inválido.");
  }
  try {
    const endpoint = validarDockerLocal(process.env.DOCKER_HOST || execFileSync("docker", [
      "context", "inspect", "--format", "{{.Endpoints.docker.Host}}",
    ], { encoding: "utf8" }).trim());
    const env = { ...process.env };
    delete env.DOCKER_CONTEXT;
    delete env.DOCKER_HOST;
    for (let i=0; i<propios.length; i+=40) {
      const lote = propios.slice(i,i+40);
      execFileSync("docker", ["--host", endpoint, "exec", "-i", "supabase_db_libreria-blanco",
        "psql", "-X", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-v", "lote="+JSON.stringify(lote)],
        { env, stdio: ["pipe","pipe","pipe"], input: [
          "begin;",
          "create temp table candidatos on commit drop as select * from jsonb_to_recordset(:'lote'::jsonb) as p(id uuid,contact_email text);",
          "select o.id from public.orders o join candidatos c using(id) for update of o;",
          "select 1 / (count(*) = (select count(*) from candidatos))::int from public.orders o join candidatos c using(id,contact_email)",
          "where o.contact_email ~ '^fiscal-e2e-[a-z0-9-]+@e2e[.]example$';",
          "delete from public.order_fiscal_events e using candidatos c where e.order_id=c.id;",
          "commit;",
        ].join("\n") });
    }
  } catch {
    throw new Error("Falló la limpieza fiscal local. Se conservaron pedidos y perfiles.");
  }
}

/** Borra los datos de prueba (email `@e2e.example`) en el orden de las claves foráneas. */
export async function limpiarDatosDePrueba(alcance?: "fiscal"): Promise<void> {
  exigirSupabaseLocal();
  const patron = alcance === "fiscal" ? "fiscal-e2e-*@" + DOMINIO_EMAIL_PRUEBA : `*@${DOMINIO_EMAIL_PRUEBA}`;

  const consulta = await rest("servicio", "GET", `orders?select=id,contact_email&contact_email=like.${patron}`);
  expect(consulta.status, "buscar pedidos de prueba").toBe(200);
  const pedidos = filas(consulta.json);
  limpiarEventosFiscales(pedidos);
  // También hay solicitudes de prueba sin pedido asociado.
  const solicitudesPrevias = await rest("servicio", "DELETE", "withdrawal_requests?email=like." + patron);
  expect(solicitudesPrevias.status, "limpiar withdrawal_requests").toBeLessThan(300);
  if (pedidos.length > 0) {
    const ids = pedidos.map((pedido) => String(pedido.id)).join(",");
    // Un webhook puede estar asociado solo al intento, sin order_id.
    const intentos = await rest("servicio", "GET", `mp_payment_attempts?select=id&order_id=in.(${ids})`);
    expect(intentos.status, "buscar intentos de prueba").toBe(200);
    const idsIntentos = filas(intentos.json).map(intento => String(intento.id));
    if (idsIntentos.length) {
      const eventos = await rest("servicio", "DELETE", `mp_webhook_events?order_id=is.null&attempt_id=in.(${idsIntentos.join(",")})`);
      expect(eventos.status, "limpiar eventos de intentos de prueba").toBeLessThan(300);
    }
    // Devoluciones, incidencias y eventos pueden referenciar el intento de pago.
    for (const tabla of [
      "withdrawal_requests", "order_refunds", "mp_payment_incidents", "mp_webhook_events",
      "mp_payment_attempts", "arca_invoices", "order_items",
    ]) {
      const resultado = await rest("servicio", "DELETE", `${tabla}?order_id=in.(${ids})`);
      expect(resultado.status, `limpiar ${tabla}`).toBeLessThan(300);
    }
    const borrados = await rest("servicio", "DELETE", `orders?id=in.(${ids})`);
    expect(borrados.status, "limpiar orders").toBeLessThan(300);
  }
  const clientes = await rest("servicio", "DELETE", `customers?email=like.${patron}`);
  expect(clientes.status, "limpiar customers").toBeLessThan(300);
}
