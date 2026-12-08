import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  crearAdminConPermisosE2e,
  crearAdminE2e,
  crearSuperAdminE2e,
  limpiarAdminsE2e,
  loginAdminE2e,
  type AdminE2e,
} from "./helpers/admin";
import {
  completarProductoMinimoE2e,
  crearCategoriaE2e,
  crearProductoE2e,
  fotosDeProductoE2e,
  limpiarCatalogoE2e,
  nombreE2e,
  PNG_MINIMO,
  PREFIJO_E2E,
  productoPorNombreE2e,
  registrarRutaSubidaE2e,
  type CategoriaE2e,
  type ProductoE2e,
} from "./helpers/catalogo";
import { exigirSupabaseLocal, rest } from "./helpers/supabase-local";

// QA de admin-catalogo: criterios que los specs del desarrollador no cubrían de punta a punta (CA-02, CA-03, CA-10, CA-19,
// CA-21, CA-22, CA-23, CA-26, D-17 y la alícuota de IVA con solo Productos -> Editar). Todo lo que crea lleva el prefijo
// E2E-CAT-* y se limpia al final. Datos ficticios.

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const SOLO_ORDENES = [{ module: "ORDERS", action: "VIEW" }];
const EDITOR_SIN_PRECIOS = [
  { module: "PRODUCTS", action: "VIEW" },
  { module: "PRODUCTS", action: "EDIT" },
  { module: "CATEGORIES", action: "VIEW" },
];

let superadmin: AdminE2e;
let catalogo: AdminE2e;
let otro: AdminE2e;
let temporal: AdminE2e;
let editor: AdminE2e;
let categoria: CategoriaE2e;
let rapido: ProductoE2e;

test.beforeAll(async () => {
  exigirSupabaseLocal();
  await limpiarAdminsE2e();
  superadmin = await crearSuperAdminE2e("qa-cat-sa");
  catalogo = await crearAdminE2e("qa-cat-completo");
  otro = await crearAdminConPermisosE2e("qa-cat-otro", SOLO_ORDENES);
  temporal = await crearAdminConPermisosE2e("qa-cat-temporal", SOLO_ORDENES);
  editor = await crearAdminConPermisosE2e("qa-cat-editor", EDITOR_SIN_PRECIOS);
  const marcada = await rest("servicio", "PATCH", `admin_profiles?id=eq.${temporal.id}`, { must_change_password: true });
  if (marcada.status >= 300) throw new Error("No se pudo marcar la contraseña temporal del usuario de prueba.");
  categoria = await crearCategoriaE2e("qa");
  rapido = await crearProductoE2e("rapido", categoria.id, { precio: 3000, publicado: true });
});

test.afterAll(async () => {
  await limpiarCatalogoE2e([superadmin.id, catalogo.id, otro.id, temporal.id, editor.id]);
  await limpiarAdminsE2e();
});

const filaProducto = (page: Page, nombre: string): Locator => page.locator("tr[data-testid='fila-producto']").filter({ hasText: nombre });

async function medir(localizador: Locator): Promise<{ alto: number; centroY: number; radio: string; fuente: string; peso: string }> {
  return localizador.evaluate((elemento) => {
    const caja = elemento.getBoundingClientRect();
    const estilo = getComputedStyle(elemento);
    return { alto: caja.height, centroY: caja.top + caja.height / 2, radio: estilo.borderTopLeftRadius, fuente: estilo.fontSize, peso: estilo.fontWeight };
  });
}

// --- CA-21 ------------------------------------------------------------------------------------------------------------------

test("CA-21: la tarjeta de acceso queda centrada en 375 y 1280 px, con la diana y la marca una sola vez", async ({ page }) => {
  const tamanos = [
    { ancho: 375, alto: 800 },
    { ancho: 1280, alto: 800 },
  ];
  for (const { ancho, alto } of tamanos) {
    await page.setViewportSize({ width: ancho, height: alto });
    await page.goto("/admin/login");
    const tarjeta = page.locator("section").filter({ has: page.getByTestId("marca-admin") });
    await expect(tarjeta).toHaveCount(1);
    await expect(page.getByTestId("marca-admin").locator("svg")).toHaveCount(1);
    await expect(page.getByText("Librería Blanco", { exact: true })).toHaveCount(1);

    const caja = await tarjeta.boundingBox();
    expect(caja, `${ancho}px`).not.toBeNull();
    if (!caja) continue;
    expect(Math.abs(caja.x + caja.width / 2 - ancho / 2), `centro horizontal a ${ancho}px`).toBeLessThanOrEqual(2);
    expect(Math.abs(caja.y + caja.height / 2 - alto / 2), `centro vertical a ${ancho}px`).toBeLessThanOrEqual(24);
    expect(caja.x, `margen izquierdo a ${ancho}px`).toBeGreaterThanOrEqual(8);
    expect(caja.x + caja.width, `margen derecho a ${ancho}px`).toBeLessThanOrEqual(ancho - 8);
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(desborde, `sin scroll horizontal a ${ancho}px`).toBeLessThanOrEqual(1);
  }
});

// --- CA-22 ------------------------------------------------------------------------------------------------------------------

test("CA-22: las acciones de Usuarios, Roles y Productos tienen la misma altura, estilo y alineación", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await loginAdminE2e(page, superadmin);

  const medidas: Array<{ origen: string; alto: number; radio: string; fuente: string; peso: string }> = [];
  const anotar = async (origen: string, localizador: Locator) => {
    const medida = await medir(localizador);
    medidas.push({ origen, alto: medida.alto, radio: medida.radio, fuente: medida.fuente, peso: medida.peso });
    return medida;
  };

  await page.goto("/admin/usuarios");
  const filasUsuario = page.locator("tr[data-testid='fila-usuario']");
  await expect(filasUsuario.first()).toBeVisible();
  for (let i = 0; i < Math.min(await filasUsuario.count(), 4); i += 1) await anotar(`lista usuarios #${i}`, filasUsuario.nth(i).getByRole("link").last());

  await page.goto("/admin/roles");
  const filasRol = page.locator("tr[data-testid='fila-rol']");
  await expect(filasRol.first()).toBeVisible();
  for (let i = 0; i < Math.min(await filasRol.count(), 4); i += 1) await anotar(`lista roles #${i}`, filasRol.nth(i).getByRole("link").last());

  await page.goto(`/admin/usuarios/${otro.id}`);
  const accionesUsuario = page.getByTestId(`acciones-usuario-${otro.id}`);
  const asignar = accionesUsuario.getByRole("button", { name: "Asignar nueva contraseña temporal" });
  const deshabilitarUsuario = accionesUsuario.getByRole("button", { name: "Deshabilitar", exact: true });
  await expect(asignar).toBeVisible();
  await expect(deshabilitarUsuario).toBeVisible();
  const a = await anotar("detalle usuario: asignar temporal", asignar);
  const b = await anotar("detalle usuario: deshabilitar", deshabilitarUsuario);
  expect(Math.abs(a.centroY - b.centroY), "las acciones del usuario quedan alineadas en la misma línea").toBeLessThanOrEqual(1);

  await page.goto(`/admin/roles/${otro.roleId}`);
  await anotar("detalle rol: deshabilitar", page.getByTestId(`acciones-rol-${otro.roleId}`).getByRole("button", { name: "Deshabilitar", exact: true }));

  await page.context().clearCookies();
  await loginAdminE2e(page, catalogo);
  await page.goto(`/admin/productos?q=${encodeURIComponent(rapido.nombre)}`);
  const acciones = filaProducto(page, rapido.nombre).locator("[data-testid^='acciones-producto-']");
  await expect(acciones).toBeVisible();
  // Solo los controles visibles de la fila: el diálogo de precios (cerrado) también vive dentro de este contenedor.
  const controles = acciones.locator("a:visible, button:visible");
  const cantidad = await controles.count();
  expect(cantidad).toBeGreaterThanOrEqual(5);
  const alineacion: number[] = [];
  for (let i = 0; i < cantidad; i += 1) {
    const medida = await anotar(`producto: acción #${i}`, controles.nth(i));
    alineacion.push(medida.centroY);
  }

  const referencia = medidas[0];
  for (const medida of medidas) {
    expect(medida.alto, `${medida.origen}: alto táctil`).toBeGreaterThanOrEqual(44);
    expect(medida.alto, `${medida.origen}: misma altura`).toBeCloseTo(referencia.alto, 0);
    expect(medida.radio, `${medida.origen}: mismo radio`).toBe(referencia.radio);
    expect(medida.fuente, `${medida.origen}: misma fuente`).toBe(referencia.fuente);
    expect(medida.peso, `${medida.origen}: mismo peso`).toBe(referencia.peso);
  }
});

// --- CA-23 ------------------------------------------------------------------------------------------------------------------

/** El botón de ojo es el hermano del campo: se opera solo con teclado, cambia de nombre y no envía el formulario. */
async function comprobarOjoConTeclado(page: Page, campo: Locator): Promise<void> {
  const boton = campo.locator("xpath=following-sibling::button");
  const url = page.url();
  await campo.fill("clave-ficticia-123");
  await expect(campo).toHaveAttribute("type", "password");
  await expect(boton).toHaveAccessibleName("Mostrar contraseña");
  await expect(boton).toHaveAttribute("aria-pressed", "false");

  await boton.focus();
  await expect(boton).toBeFocused();
  await page.keyboard.press("Space");
  await expect(campo).toHaveAttribute("type", "text");
  await expect(boton).toHaveAccessibleName("Ocultar contraseña");
  await expect(boton).toHaveAttribute("aria-pressed", "true");

  await page.keyboard.press("Enter");
  await expect(campo).toHaveAttribute("type", "password");
  await expect(boton).toHaveAccessibleName("Mostrar contraseña");
  await expect(campo).toHaveValue("clave-ficticia-123");
  expect(page.url(), "el botón de ojo no envía el formulario").toBe(url);
}

test("CA-23: el ojo de contraseña funciona con teclado en alta de usuario y en nueva contraseña temporal", async ({ page }) => {
  await loginAdminE2e(page, superadmin);

  await page.goto("/admin/usuarios/nuevo");
  await comprobarOjoConTeclado(page, page.locator("#contrasenaTemporal"));

  await page.goto(`/admin/usuarios/${otro.id}`);
  await page.getByRole("button", { name: "Asignar nueva contraseña temporal" }).click();
  await comprobarOjoConTeclado(page, page.locator("#contrasenaTemporalNueva"));
});

test("CA-23: el ojo de contraseña funciona con teclado en el cambio de contraseña (los dos campos)", async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(temporal.email);
  await page.getByLabel("Contraseña").fill(temporal.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL("**/admin/cambiar-contrasena");

  await comprobarOjoConTeclado(page, page.locator("#nueva"));
  await comprobarOjoConTeclado(page, page.locator("#repeticion"));
});

// --- CA-02 / CA-20 ----------------------------------------------------------------------------------------------------------

test("CA-02 y CA-20: búsqueda sin mayúsculas ni acentos (también por autor, editorial e ISBN) y filtros en la URL", async ({ page }) => {
  const isbn = "9780306406157";
  await crearProductoE2e("Lápiz Ñandú", categoria.id, {
    precio: 900,
    extra: { author: "Gabriela Mistral", publisher: "Editorial Zorzal", isbn },
  });
  await crearProductoE2e("destacado", categoria.id, { precio: 910, extra: { is_featured: true, featured_order: 1 } });
  await crearProductoE2e("agotado", categoria.id, { precio: 920, extra: { is_available: false } });
  await crearProductoE2e("deshabilitado", categoria.id, { precio: 930, extra: { is_active: false } });

  await loginAdminE2e(page, catalogo);
  const filas = page.locator("[data-testid='fila-producto']:visible");
  const buscar = async (consulta: string) => {
    await page.goto(`/admin/productos?q=${encodeURIComponent(consulta)}`);
    await expect(page.getByRole("heading", { level: 1, name: "Productos" })).toBeVisible();
  };

  for (const consulta of [`${PREFIJO_E2E} lapiz nandu`, `${PREFIJO_E2E} LÁPIZ ÑANDÚ`, `${PREFIJO_E2E} mistral`, `${PREFIJO_E2E} zorzal`, `${PREFIJO_E2E} ${isbn}`, `${PREFIJO_E2E} 978-0-306-40615-7`]) {
    await buscar(consulta);
    await expect(filas, consulta).toHaveCount(1);
    await expect(filas.first(), consulta).toContainText(nombreE2e("Lápiz Ñandú"));
  }

  // "Todos" excluye los deshabilitados; cada filtro rápido se refleja en la URL.
  await buscar(PREFIJO_E2E);
  await expect(filas.filter({ hasText: nombreE2e("deshabilitado") })).toHaveCount(0);
  await expect(filas.filter({ hasText: nombreE2e("agotado") })).toHaveCount(1);

  const casos = [
    { filtro: "Destacados", estado: "destacados", esperado: "destacado" },
    { filtro: "No disponibles", estado: "no-disponibles", esperado: "agotado" },
    { filtro: "Deshabilitados", estado: "deshabilitados", esperado: "deshabilitado" },
  ];
  for (const caso of casos) {
    await buscar(PREFIJO_E2E);
    await page.getByRole("navigation", { name: "Filtros rápidos" }).getByRole("link", { name: caso.filtro, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`estado=${caso.estado}`));
    await expect(page).toHaveURL(/q=E2E-CAT/);
    await expect(filas, caso.filtro).toHaveCount(1);
    await expect(filas.first(), caso.filtro).toContainText(nombreE2e(caso.esperado));
  }

  // La tienda pública encuentra por autor y editorial (CA-20); el ISBN ya lo cubre admin-catalogo-tienda.
  for (const consulta of ["mistral", "zorzal"]) {
    await page.goto(`/tienda?q=${encodeURIComponent(consulta)}`);
    await expect(page.locator("article h3").filter({ hasText: nombreE2e("Lápiz Ñandú") }), consulta).toHaveCount(1);
  }
});

// --- CA-03 y CA-18 ----------------------------------------------------------------------------------------------------------

test("CA-03 y CA-18: disponibilidad, publicación y destacado desde la lista cambian la tienda y quedan auditados", async ({ page }) => {
  const nombre = rapido.nombre;
  await loginAdminE2e(page, catalogo);
  await page.goto(`/admin/productos?q=${encodeURIComponent(nombre)}`);
  const boton = (etiqueta: string) => filaProducto(page, nombre).getByRole("button", { name: `${etiqueta}: ${nombre}`, exact: true });

  // Disponibilidad
  await boton("Marcar no disponible").click();
  await expect(boton("Marcar disponible")).toBeVisible();
  expect((await productoPorNombreE2e(nombre))?.is_available).toBe(false);
  await page.goto(`/producto/${rapido.slug}`);
  await expect(page.getByText("Sin disponibilidad").first()).toBeVisible();
  await page.goto(`/admin/productos?q=${encodeURIComponent(nombre)}`);
  await boton("Marcar disponible").click();
  await expect(boton("Marcar no disponible")).toBeVisible();
  await page.goto(`/producto/${rapido.slug}`);
  await expect(page.getByText("✓ Disponible").first()).toBeVisible();

  // Publicación: despublicar saca el producto de la tienda y publicar lo devuelve.
  await page.goto(`/admin/productos?q=${encodeURIComponent(nombre)}`);
  await boton("Despublicar").click();
  await expect(boton("Publicar")).toBeVisible();
  expect((await page.goto(`/producto/${rapido.slug}`))?.status()).toBe(404);
  await page.goto(`/admin/productos?q=${encodeURIComponent(nombre)}`);
  await boton("Publicar").click();
  await expect(boton("Despublicar")).toBeVisible();
  expect((await page.goto(`/producto/${rapido.slug}`))?.status()).toBe(200);

  // Destacado
  await page.goto(`/admin/productos?q=${encodeURIComponent(nombre)}`);
  await boton("Destacar").click();
  await expect(boton("Quitar destacado")).toBeVisible();
  expect((await productoPorNombreE2e(nombre))?.is_featured).toBe(true);
  await boton("Quitar destacado").click();
  await expect(boton("Destacar")).toBeVisible();
  const final = await productoPorNombreE2e(nombre);
  expect(final?.is_featured).toBe(false);
  expect(final?.featured_order).toBeNull();

  // Auditoría: una fila por cada tipo de cambio.
  const auditoria = await rest("servicio", "GET", `audit_logs?select=action&entity_id=eq.${rapido.id}`);
  expect(auditoria.status).toBe(200);
  const acciones = new Set((Array.isArray(auditoria.json) ? auditoria.json : []).map((fila) => String((fila as { action: unknown }).action)));
  for (const accion of ["PRODUCT_AVAILABILITY_CHANGE", "PRODUCT_PUBLISH_CHANGE", "PRODUCT_FEATURED_CHANGE"]) {
    expect(acciones.has(accion), accion).toBe(true);
  }
});

// --- D-17 -------------------------------------------------------------------------------------------------------------------

test("D-17: publicar un producto de una categoría deshabilitada se permite, avisa y el producto sigue fuera de la tienda", async ({ page }) => {
  const inactiva = await crearCategoriaE2e("qa-inactiva", { activa: false });
  const producto = await crearProductoE2e("d17", inactiva.id, { publicado: false });
  await loginAdminE2e(page, catalogo);
  await page.goto(`/admin/productos?q=${encodeURIComponent(producto.nombre)}`);
  const fila = filaProducto(page, producto.nombre);
  await expect(fila.getByTestId("aviso-categoria")).toBeVisible();

  await fila.getByRole("button", { name: `Publicar: ${producto.nombre}`, exact: true }).click();
  await expect(fila.getByRole("button", { name: `Despublicar: ${producto.nombre}`, exact: true })).toBeVisible();
  await expect(fila.getByText("No se verá en la tienda hasta rehabilitar la categoría.").first()).toBeVisible();
  expect((await productoPorNombreE2e(producto.nombre))?.is_published).toBe(true);
  expect((await page.goto(`/producto/${producto.slug}`))?.status()).toBe(404);
});

// --- CA-10 ------------------------------------------------------------------------------------------------------------------

const urlPublica = (ruta: string): string => `${exigirSupabaseLocal()}/storage/v1/object/public/product-images/${ruta}`;

test("CA-10: reordenar cambia la foto principal en la tienda y quitar una foto guardada borra el archivo del bucket", async ({ page }) => {
  const nombre = nombreE2e("fotos-orden");
  await loginAdminE2e(page, catalogo);
  await page.goto("/admin/productos/nuevo");
  await completarProductoMinimoE2e(page, { nombre, categoria: categoria.nombre, precio: "1500" });
  await page.getByLabel("Mostrar en la tienda").check();
  for (let i = 0; i < 2; i += 1) {
    await page.getByTestId("entrada-fotos").setInputFiles({ name: `orden-${i}.png`, mimeType: "image/png", buffer: PNG_MINIMO });
    await expect(page.getByTestId("foto-producto")).toHaveCount(i + 1);
  }
  await page.getByRole("button", { name: "Guardar producto" }).click();
  await page.waitForURL(/\/admin\/productos\?aviso=producto-guardado/);

  const producto = await productoPorNombreE2e(nombre);
  expect(producto).not.toBeNull();
  const id = String(producto?.id);
  const inicial = await fotosDeProductoE2e(id);
  expect(inicial).toHaveLength(2);
  const [primera, segunda] = inicial.map((fila) => String(fila.path));
  registrarRutaSubidaE2e(primera);
  registrarRutaSubidaE2e(segunda);
  expect(producto?.image_path).toBe(primera);

  // Reordenar: la segunda pasa a ser la principal.
  await page.goto(`/admin/productos/${id}`);
  await page.getByRole("button", { name: "Subir la foto 2" }).click();
  await page.getByRole("button", { name: "Guardar producto" }).click();
  await expect(page.getByText("Producto guardado.")).toBeVisible();
  const reordenadas = await fotosDeProductoE2e(id);
  expect(reordenadas.map((fila) => String(fila.path))).toEqual([segunda, primera]);
  expect((await productoPorNombreE2e(nombre))?.image_path).toBe(segunda);
  await page.goto(`/producto/${(await productoPorNombreE2e(nombre))?.slug}`);
  const origen = (await page.getByTestId("foto-principal").getAttribute("src")) ?? "";
  expect(decodeURIComponent(origen)).toContain(segunda);

  // Quitar una foto guardada: el archivo sale del bucket (la limpieza corre después de la respuesta).
  expect((await fetch(urlPublica(primera), { method: "HEAD" })).status).toBe(200);
  await page.goto(`/admin/productos/${id}`);
  await page.getByRole("button", { name: "Quitar la foto 2" }).click();
  await page.getByRole("button", { name: "Guardar producto" }).click();
  await expect(page.getByText("Producto guardado.")).toBeVisible();
  expect((await fotosDeProductoE2e(id)).map((fila) => String(fila.path))).toEqual([segunda]);
  await expect.poll(async () => (await fetch(urlPublica(primera), { method: "HEAD" })).status, { timeout: 30_000 }).not.toBe(200);
  expect((await fetch(urlPublica(segunda), { method: "HEAD" })).status).toBe(200);
});

// --- CA-19 ------------------------------------------------------------------------------------------------------------------

function cabecerasStorage(rol: "anon" | "servicio"): Record<string, string> {
  const clave = rol === "anon" ? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY : process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!clave) throw new Error("Faltan las claves de Supabase local para los e2e.");
  const cabeceras: Record<string, string> = { apikey: clave };
  if (clave.startsWith("eyJ")) cabeceras.Authorization = `Bearer ${clave}`;
  return cabeceras;
}

test("CA-19: con la clave anónima no se puede subir ni borrar en el bucket product-images", async () => {
  const origen = exigirSupabaseLocal();
  const nueva = `productos/${randomUUID()}.png`;
  registrarRutaSubidaE2e(nueva);
  const subida = await fetch(`${origen}/storage/v1/object/product-images/${nueva}`, {
    method: "POST",
    headers: { ...cabecerasStorage("anon"), "Content-Type": "image/png" },
    body: PNG_MINIMO,
  });
  expect(subida.status).toBeGreaterThanOrEqual(400);
  expect((await fetch(urlPublica(nueva), { method: "HEAD" })).status).not.toBe(200);

  // Un objeto que existe (subido con la service role) no lo puede borrar ni reemplazar la clave anónima.
  const existente = `productos/${randomUUID()}.png`;
  registrarRutaSubidaE2e(existente);
  const alta = await fetch(`${origen}/storage/v1/object/product-images/${existente}`, {
    method: "POST",
    headers: { ...cabecerasStorage("servicio"), "Content-Type": "image/png" },
    body: PNG_MINIMO,
  });
  expect(alta.status).toBeLessThan(300);
  const borrado = await fetch(`${origen}/storage/v1/object/product-images/${existente}`, { method: "DELETE", headers: cabecerasStorage("anon") });
  expect(borrado.status).toBeGreaterThanOrEqual(400);
  const reemplazo = await fetch(`${origen}/storage/v1/object/product-images/${existente}`, {
    method: "PUT",
    headers: { ...cabecerasStorage("anon"), "Content-Type": "image/png" },
    body: Buffer.from("no es la imagen original"),
  });
  expect(reemplazo.status).toBeGreaterThanOrEqual(400);
  const despues = await fetch(urlPublica(existente), { method: "HEAD" });
  expect(despues.status).toBe(200);
  expect(Number(despues.headers.get("content-length"))).toBe(PNG_MINIMO.length);
});

// --- D-18 / CA-09 -----------------------------------------------------------------------------------------------------------

test("D-18 y CA-09: con solo Productos -> Editar se cambia la alícuota de IVA y el precio sigue en solo lectura", async ({ page }) => {
  const producto = await crearProductoE2e("iva-editor", categoria.id, { precio: 8000, costo: 5000 });
  await loginAdminE2e(page, editor);
  await page.goto(`/admin/productos/${producto.id}`);
  await expect(page.getByTestId("precio-lectura")).toBeVisible();
  await expect(page.locator("#precio")).toHaveCount(0);
  await expect(page.locator("#alicuota")).toHaveValue("21");

  await page.locator("#alicuota").selectOption("0");
  await page.getByRole("button", { name: "Guardar producto" }).click();
  await expect(page.getByText("Producto guardado.")).toBeVisible();

  const guardado = await productoPorNombreE2e(producto.nombre);
  expect(Number(guardado?.vat_rate)).toBe(0);
  expect(Number(guardado?.price)).toBe(8000);
  const historial = await rest("servicio", "GET", `product_price_history?select=field&product_id=eq.${producto.id}`);
  expect(historial.status).toBe(200);
  expect(Array.isArray(historial.json) ? historial.json : []).toHaveLength(0);
});

// --- CA-26 ------------------------------------------------------------------------------------------------------------------

test("CA-26: el formulario de producto es usable en 375 px, con etiquetas, teclado y aviso al salir con cambios", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await loginAdminE2e(page, catalogo);
  await page.goto("/admin/productos/nuevo");
  await expect(page.getByRole("form", { name: "Agregar producto" })).toBeVisible();

  const desborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(desborde, "sin scroll horizontal").toBeLessThanOrEqual(1);
  await page.locator("details#mas-datos > summary").click();

  const analisis = await page.evaluate(() => {
    const campos = [...document.querySelectorAll<HTMLElement>("form input:not([type=hidden]), form select, form textarea")];
    const sinEtiqueta = campos
      .filter((campo) => {
        const entrada = campo as HTMLInputElement;
        return !(entrada.labels && entrada.labels.length > 0) && !campo.getAttribute("aria-label") && !campo.getAttribute("aria-labelledby");
      })
      .map((campo) => campo.id || campo.getAttribute("name") || campo.tagName);
    // Botones y campos de texto: mínimo táctil de 44 px.
    const tactiles = [...document.querySelectorAll<HTMLElement>("form button")]
      .filter((control) => control.getBoundingClientRect().height > 0 && control.getBoundingClientRect().height < 43.5)
      .map((control) => `BUTTON#${control.id || control.textContent?.trim()}`);
    const camposBajos = [...document.querySelectorAll<HTMLElement>("form input:not([type=hidden]):not([type=checkbox]):not([type=file]), form select, form textarea")]
      .filter((control) => control.getBoundingClientRect().height > 0 && control.getBoundingClientRect().height < 43.5)
      .map((control) => `${control.tagName}#${control.id}`);
    const angostos = [...document.querySelectorAll<HTMLElement>("form input[type=text], form input:not([type]), form select, form textarea")]
      .filter((control) => control.getBoundingClientRect().height > 0 && control.getBoundingClientRect().width < 250)
      .map((control) => control.id);
    return { sinEtiqueta, tactiles, camposBajos, angostos };
  });
  expect(analisis.sinEtiqueta, "campos sin etiqueta").toEqual([]);
  expect(analisis.tactiles, "botones de menos de 44 px de alto").toEqual([]);
  expect(analisis.camposBajos, "campos de menos de 44 px de alto").toEqual([]);
  expect(analisis.angostos, "campos que no ocupan la columna (una sola columna)").toEqual([]);

  // Teclado: desde el primer campo se llega al botón de guardar solo con Tab.
  await page.locator("#nombre").focus();
  let llegoAGuardar = false;
  for (let i = 0; i < 120 && !llegoAGuardar; i += 1) {
    await page.keyboard.press("Tab");
    llegoAGuardar = await page.evaluate(() => document.activeElement?.textContent?.trim() === "Guardar producto");
  }
  expect(llegoAGuardar, "Tab llega a «Guardar producto»").toBe(true);

  // Aviso al salir con cambios: al cerrar la pestaña y al seguir un enlace interno.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator("#nombre").fill("Producto sin guardar");
  const prevenido = await page.evaluate(() => {
    const evento = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(evento);
    return evento.defaultPrevented;
  });
  expect(prevenido, "beforeunload advierte con cambios").toBe(true);

  let mensaje = "";
  page.once("dialog", async (dialogo) => {
    mensaje = dialogo.message();
    await dialogo.dismiss();
  });
  await page.locator("a[href='/admin/categorias']:visible").first().click();
  expect(mensaje).toContain("cambios sin guardar");
  await expect(page).toHaveURL(/\/admin\/productos\/nuevo/);
});

// --- D-14 -------------------------------------------------------------------------------------------------------------------

// D-14: el aviso cuenta solo los productos publicados y activos que hoy se ven en la tienda.
test("D-14: el aviso de deshabilitar una categoría cuenta solo los productos que se ven en la tienda", async ({ page }) => {
  const conteo = await crearCategoriaE2e("d14", { orden: 960 });
  await crearProductoE2e("d14-visible", conteo.id, { publicado: true });
  await crearProductoE2e("d14-oculto", conteo.id, { publicado: false });
  await crearProductoE2e("d14-deshabilitado", conteo.id, { publicado: true, extra: { is_active: false } });

  await loginAdminE2e(page, catalogo);
  await page.goto("/admin/categorias");
  const fila = page.locator("tr[data-testid='fila-categoria']").filter({ hasText: conteo.nombre });
  await fila.getByRole("button", { name: "Deshabilitar" }).click();
  await expect(fila.getByText("1 producto dejará de verse en la tienda")).toBeVisible();
});

test("QA-D02/D03: el formulario agrupa Más datos y publica por defecto en el alta", async ({ page }) => {
  await loginAdminE2e(page, catalogo);
  await page.goto("/admin/productos/nuevo");
  await expect(page.getByRole("heading", { name: "Información principal" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tienda online" })).toBeVisible();
  await expect(page.getByLabel("¿Cuánto te cuesta?")).toBeVisible();
  await expect(page.getByLabel("¿A cuánto lo vendés?")).toBeVisible();
  await expect(page.getByLabel("Mostrar en la tienda")).toBeChecked();
  await expect(page.getByLabel("Disponible en la tienda")).toBeChecked();
  await expect(page.locator("details#mas-datos > summary")).toBeVisible();
  await expect(page.locator("#mas-datos")).not.toHaveAttribute("open");
  await expect(page.locator("#sku")).toBeHidden();
  await page.locator("details#mas-datos > summary").click();
  await expect(page.locator("#sku")).toBeVisible();
});

// --- CA-07, CA-12 y D-18 ----------------------------------------------------------------------------------------------------

test("CA-07, CA-12 y D-18: el pedido guarda costo y alícuota; un producto con ventas no se elimina, se deshabilita y se rehabilita", async ({ page }) => {
  const sku = `${PREFIJO_E2E}-VTA`;
  const conVentas = await crearProductoE2e("con-ventas", categoria.id, { precio: 2000, costo: 1200, publicado: true, sku, extra: { vat_rate: 10.5 } });
  const sinCosto = await crearProductoE2e("sin-costo", categoria.id, { precio: 500, publicado: true });
  const solicitud = randomUUID();
  const email = `qa-cat-${randomUUID().slice(0, 8)}@e2e.example`;

  try {
    const pedido = await rest("servicio", "POST", "rpc/create_order", {
      p_client_request_id: solicitud,
      p_contact: { first_name: "Prueba", last_name: "Ficticia", email, phone: "1100000000" },
      p_billing: null,
      p_items: [
        { product_id: conVentas.id, variant_id: null, product_name: conVentas.nombre, sku, variant_attribute: null, variant_value: null, unit_price: 2000, quantity: 1 },
        { product_id: sinCosto.id, variant_id: null, product_name: sinCosto.nombre, sku: null, variant_attribute: null, variant_value: null, unit_price: 500, quantity: 1 },
      ],
      p_subtotal: 2500,
      p_total: 2500,
    });
    expect(pedido.status, JSON.stringify(pedido.json)).toBeLessThan(300);

    const ordenes = await rest("servicio", "GET", `orders?select=id&client_request_id=eq.${solicitud}`);
    const ordenId = String((Array.isArray(ordenes.json) ? (ordenes.json[0] as { id: unknown } | undefined) : undefined)?.id);
    const items = await rest("servicio", "GET", `order_items?select=product_id,unit_cost_snapshot,vat_rate_snapshot&order_id=eq.${ordenId}`);
    const porProducto = new Map((Array.isArray(items.json) ? items.json : []).map((fila) => [String((fila as { product_id: unknown }).product_id), fila as Record<string, unknown>]));
    expect(Number(porProducto.get(conVentas.id)?.unit_cost_snapshot)).toBe(1200);
    expect(Number(porProducto.get(conVentas.id)?.vat_rate_snapshot)).toBe(10.5);
    expect(porProducto.get(sinCosto.id)?.unit_cost_snapshot).toBeNull();
    expect(Number(porProducto.get(sinCosto.id)?.vat_rate_snapshot)).toBe(21);

    await loginAdminE2e(page, catalogo);
    await page.goto(`/admin/productos?q=${encodeURIComponent(conVentas.nombre)}`);
    const fila = filaProducto(page, conVentas.nombre);
    await fila.getByRole("button", { name: "Eliminar definitivamente" }).click();
    await fila.getByRole("button", { name: "Sí, eliminar" }).click();
    await expect(page.getByText("Este producto tiene ventas registradas. Podés ocultarlo de la tienda, pero no eliminar su historial.")).toBeVisible();
    expect((await productoPorNombreE2e(conVentas.nombre))?.id).toBe(conVentas.id);

    // Deshabilitar saca el producto de la tienda; rehabilitar lo restituye con su estado de publicación.
    await fila.getByRole("button", { name: "Deshabilitar" }).click();
    await fila.getByRole("button", { name: "Sí, deshabilitar" }).click();
    await expect(filaProducto(page, conVentas.nombre)).toHaveCount(0);
    expect((await page.goto(`/producto/${conVentas.slug}`))?.status()).toBe(404);
    await page.goto(`/admin/productos?q=${encodeURIComponent(conVentas.nombre)}&estado=deshabilitados`);
    await page.getByRole("button", { name: `Rehabilitar: ${conVentas.nombre}`, exact: true }).click();
    await expect(page.getByRole("button", { name: `Rehabilitar: ${conVentas.nombre}`, exact: true })).toHaveCount(0);
    expect((await page.goto(`/producto/${conVentas.slug}`))?.status()).toBe(200);

    // El pedido conserva sus snapshots aunque se edite el producto después.
    await rest("servicio", "PATCH", `products?id=eq.${conVentas.id}`, { vat_rate: 0 });
    await rest("servicio", "PATCH", `product_costs?product_id=eq.${conVentas.id}`, { cost: 1500 });
    const despues = await rest("servicio", "GET", `order_items?select=unit_cost_snapshot,vat_rate_snapshot&order_id=eq.${ordenId}&product_id=eq.${conVentas.id}`);
    const guardado = (Array.isArray(despues.json) ? despues.json[0] : null) as Record<string, unknown> | null;
    expect(Number(guardado?.unit_cost_snapshot)).toBe(1200);
    expect(Number(guardado?.vat_rate_snapshot)).toBe(10.5);
  } finally {
    const ordenes = await rest("servicio", "GET", `orders?select=id&client_request_id=eq.${solicitud}`);
    for (const orden of Array.isArray(ordenes.json) ? ordenes.json : []) {
      const id = String((orden as { id: unknown }).id);
      await rest("servicio", "DELETE", `order_items?order_id=eq.${id}`);
      await rest("servicio", "DELETE", `orders?id=eq.${id}`);
    }
    await rest("servicio", "DELETE", `customers?email=eq.${email}`);
  }
});
