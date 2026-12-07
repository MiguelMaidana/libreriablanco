import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { crearAdminE2e, limpiarAdminsE2e, loginAdminE2e, type AdminE2e } from "./helpers/admin";
import {
  completarProductoMinimoE2e,
  crearCategoriaE2e,
  fotosDeProductoE2e,
  limpiarCatalogoE2e,
  nombreE2e,
  PNG_MINIMO,
  productoPorNombreE2e,
  registrarRutaSubidaE2e,
  slugE2e,
  type CategoriaE2e,
} from "./helpers/catalogo";
import { exigirSupabaseLocal, rest } from "./helpers/supabase-local";
import { normalizarEtag, normalizarTamano } from "../../utils/firmas-imagen";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

let admin: AdminE2e;
let categoria: CategoriaE2e;

test.beforeAll(async () => {
  exigirSupabaseLocal();
  await limpiarAdminsE2e();
  admin = await crearAdminE2e("catalogo-fotos");
  categoria = await crearCategoriaE2e("fotos");
});

test.afterAll(async () => {
  await limpiarCatalogoE2e([admin.id]);
  await limpiarAdminsE2e();
});

async function reservasDelAdmin(): Promise<Array<Record<string, unknown>>> {
  const respuesta = await rest("servicio", "GET", `product_image_uploads?select=path,status,verified_size,verified_etag&admin_user_id=eq.${admin.id}`);
  expect(respuesta.status).toBe(200);
  const filas = Array.isArray(respuesta.json) ? (respuesta.json as Array<Record<string, unknown>>) : [];
  for (const fila of filas) registrarRutaSubidaE2e(String(fila.path));
  return filas;
}

test("sube una foto con URL firmada, se confirma en el servidor y queda guardada con el producto", async ({ page }) => {
  const nombre = nombreE2e("foto");
  await loginAdminE2e(page, admin);
  await page.goto("/admin/productos/nuevo");
  await completarProductoMinimoE2e(page, { nombre, categoria: categoria.nombre, precio: "1500" });
  await page.getByLabel("Publicado en la tienda").check();

  await page.getByTestId("entrada-fotos").setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: PNG_MINIMO });
  await expect(page.getByTestId("foto-producto")).toHaveCount(1);
  await expect(page.getByTestId("mensaje-fotos")).toHaveCount(0);

  const reservas = await reservasDelAdmin();
  expect(reservas).toHaveLength(1);
  expect(String(reservas[0].path)).toMatch(/^productos\/[0-9a-f-]{36}\.png$/);
  expect(Number(reservas[0].verified_size)).toBe(PNG_MINIMO.length);
  expect(String(reservas[0].verified_etag).length).toBeGreaterThan(0);

  await page.locator("#foto-alt-0").fill("Foto de prueba");
  await page.getByRole("button", { name: "Guardar producto" }).click();
  await page.waitForURL(/\/admin\/productos\?aviso=producto-guardado/);

  const producto = await productoPorNombreE2e(nombre);
  expect(producto).not.toBeNull();
  const fotos = await fotosDeProductoE2e(String(producto?.id));
  expect(fotos).toHaveLength(1);
  expect(fotos[0].path).toBe(reservas[0].path);
  expect(fotos[0].alt_text).toBe("Foto de prueba");
  expect(producto?.image_path).toBe(reservas[0].path);

  await page.goto(`/producto/${slugE2e("foto")}`);
  await expect(page.getByTestId("galeria-producto")).toBeVisible();
  await expect(page.getByTestId("foto-principal")).toBeVisible();
});

test("un archivo que no es una imagen se rechaza aunque diga serlo y no queda guardado", async ({ page }) => {
  await loginAdminE2e(page, admin);
  await page.goto("/admin/productos/nuevo");
  await page.getByTestId("entrada-fotos").setInputFiles({ name: "falsa.png", mimeType: "image/png", buffer: Buffer.from("esto no es una imagen, es texto plano de prueba") });
  await expect(page.getByTestId("mensaje-fotos")).toContainText("no es una imagen válida");
  await expect(page.getByTestId("foto-producto")).toHaveCount(0);
});

test("un tipo no permitido se rechaza en el navegador sin pedir una subida", async ({ page }) => {
  await loginAdminE2e(page, admin);
  await page.goto("/admin/productos/nuevo");
  const antes = (await reservasDelAdmin()).length;
  await page.getByTestId("entrada-fotos").setInputFiles({ name: "documento.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 prueba") });
  await expect(page.getByTestId("mensaje-fotos")).toBeVisible();
  expect((await reservasDelAdmin()).length).toBe(antes);
});

test("quitar una foto recién subida y cancelar la descarta en el servidor", async ({ page }) => {
  await loginAdminE2e(page, admin);
  await page.goto("/admin/productos/nuevo");
  const antes = new Set((await reservasDelAdmin()).map((fila) => String(fila.path)));
  await page.getByTestId("entrada-fotos").setInputFiles({ name: "otra.png", mimeType: "image/png", buffer: PNG_MINIMO });
  await expect(page.getByTestId("foto-producto")).toHaveCount(1);
  const nueva = (await reservasDelAdmin()).map((fila) => String(fila.path)).find((ruta) => !antes.has(ruta));
  expect(nueva).toBeTruthy();

  await page.getByRole("button", { name: "Quitar la foto 1" }).click();
  await expect(page.getByTestId("foto-producto")).toHaveCount(0);
  await expect
    .poll(async () => (await reservasDelAdmin()).find((fila) => fila.path === nueva)?.status ?? "descartada", { timeout: 20_000 })
    .not.toBe("PENDING");
});

test("el máximo de fotos por producto es 5", async ({ page }) => {
  await loginAdminE2e(page, admin);
  await page.goto("/admin/productos/nuevo");
  for (let i = 0; i < 5; i += 1) {
    await page.getByTestId("entrada-fotos").setInputFiles({ name: `f${i}.png`, mimeType: "image/png", buffer: PNG_MINIMO });
    await expect(page.getByTestId("foto-producto")).toHaveCount(i + 1);
  }
  await expect(page.getByTestId("entrada-fotos")).toBeDisabled();
  await reservasDelAdmin();
});

const CONTENEDOR_DB = "supabase_db_libreria-blanco";

/** Lee una fila de `storage.objects` (clave de metadatos, tipo JSON y valor) con `psql` dentro del contenedor local; null si Docker no está. */
function leerMetadatosDeStorage(ruta: string): { metadata: Record<string, unknown>; tipoSize: string; tipoEtag: string } | null {
  try {
    const salida = execFileSync(
      "docker",
      [
        "exec",
        CONTENEDOR_DB,
        "psql",
        "-U",
        "postgres",
        "-t",
        "-A",
        "-c",
        `select json_build_object('metadata', metadata, 'tipoSize', jsonb_typeof(metadata -> 'size'), 'tipoEtag', jsonb_typeof(metadata -> 'eTag'))::text from storage.objects where bucket_id = 'product-images' and name = '${ruta}'`,
      ],
      { encoding: "utf8" },
    );
    return JSON.parse(salida.trim()) as { metadata: Record<string, unknown>; tipoSize: string; tipoEtag: string };
  } catch {
    return null;
  }
}

// Verificación del formato real de `storage.objects.metadata` (decisión 29 del plan): claves `eTag` y `size`, su tipo y que la
// normalización de la aplicación iguale el etag y el tamaño con el encabezado `ETag` / `Content-Length` de la respuesta pública.
test("los metadatos reales de Storage se normalizan igual que el ETag de la respuesta pública", async ({ page }) => {
  await loginAdminE2e(page, admin);
  await page.goto("/admin/productos/nuevo");
  await page.getByTestId("entrada-fotos").setInputFiles({ name: "meta.png", mimeType: "image/png", buffer: PNG_MINIMO });
  await expect(page.getByTestId("foto-producto")).toHaveCount(1);
  const reservas = await reservasDelAdmin();
  const ultima = reservas[reservas.length - 1];
  const ruta = String(ultima.path);

  const publica = await fetch(`${exigirSupabaseLocal()}/storage/v1/object/public/product-images/${ruta}`, { method: "HEAD" });
  const etagHeader = publica.headers.get("etag");
  console.log(`ETAG_HEADER ${etagHeader} | content-length ${publica.headers.get("content-length")} | bytes enviados ${PNG_MINIMO.length}`);
  console.log(`VERIFICADO_EN_BASE ${JSON.stringify({ etag: ultima.verified_etag, size: ultima.verified_size })}`);
  expect(Number(publica.headers.get("content-length"))).toBe(PNG_MINIMO.length);
  expect(normalizarEtag(ultima.verified_etag)).toBe(normalizarEtag(etagHeader));
  expect(normalizarTamano(ultima.verified_size)).toBe(PNG_MINIMO.length);

  const fila = leerMetadatosDeStorage(ruta);
  test.skip(fila === null, "Sin Docker o sin el contenedor local: no se puede leer storage.objects.metadata directamente.");
  console.log(`METADATA_STORAGE ${JSON.stringify(fila)}`);
  expect(Object.keys(fila?.metadata ?? {})).toEqual(expect.arrayContaining(["eTag", "size"]));
  expect(normalizarTamano(fila?.metadata.size)).toBe(PNG_MINIMO.length);
  expect(normalizarEtag(fila?.metadata.eTag)).toBe(normalizarEtag(etagHeader));
});
