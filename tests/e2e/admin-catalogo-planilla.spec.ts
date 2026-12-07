import { expect, test, type Page } from "@playwright/test";
import { crearAdminE2e, limpiarAdminsE2e, loginAdminE2e, type AdminE2e } from "./helpers/admin";
import {
  costoDeProductoE2e,
  crearCategoriaE2e,
  crearProductoE2e,
  limpiarCatalogoE2e,
  nombreE2e,
  PREFIJO_E2E,
  productoPorNombreE2e,
  type CategoriaE2e,
} from "./helpers/catalogo";
import { exigirSupabaseLocal } from "./helpers/supabase-local";

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const ENCABEZADO = "sku;nombre;categoría;precio;oferta;costo;disponible;publicado;destacado;novedad;marca;descripción;isbn;código de barras;autor;editorial;iva";

let admin: AdminE2e;
let categoria: CategoriaE2e;

test.beforeAll(async () => {
  exigirSupabaseLocal();
  await limpiarAdminsE2e();
  admin = await crearAdminE2e("catalogo-planilla");
  categoria = await crearCategoriaE2e("planilla");
});

test.afterAll(async () => {
  await limpiarCatalogoE2e([admin.id]);
  await limpiarAdminsE2e();
});

function csv(...filas: string[]): { name: string; mimeType: string; buffer: Buffer } {
  return { name: "planilla.csv", mimeType: "text/csv", buffer: Buffer.from([ENCABEZADO, ...filas].join("\r\n"), "utf8") };
}

async function elegirYPrevisualizar(page: Page, archivo: { name: string; mimeType: string; buffer: Buffer }): Promise<void> {
  await page.goto("/admin/productos/planilla");
  await page.locator("#archivo-planilla").setInputFiles(archivo);
  await page.getByRole("button", { name: "Ver vista previa" }).click();
}

test("la plantilla se descarga con encabezados, la columna iva y un ejemplo en 21", async ({ page }) => {
  await loginAdminE2e(page, admin);
  const respuesta = await page.request.get("/admin/productos/planilla/plantilla");
  expect(respuesta.status()).toBe(200);
  expect(respuesta.headers()["content-type"]).toContain("text/csv");
  expect(respuesta.headers()["cache-control"]).toContain("no-store");
  const cuerpo = await respuesta.text();
  expect(cuerpo.charCodeAt(0)).toBe(0xfeff);
  expect(cuerpo).toContain("iva");
  expect(cuerpo).toContain("21");
});

test("alta de productos nuevos: vista previa, confirmación y datos guardados", async ({ page }) => {
  const uno = nombreE2e("planilla uno");
  const dos = nombreE2e("planilla dos");
  await loginAdminE2e(page, admin);
  await elegirYPrevisualizar(
    page,
    csv(
      `${PREFIJO_E2E}-P1;${uno};${categoria.nombre};1.500,50;;800;Sí;Sí;No;No;Marca;Descripción;;;;;10,5`,
      `${PREFIJO_E2E}-P2;${dos};${categoria.nombre};900;700;;Sí;No;No;Sí;;;;;;;21`,
    ),
  );
  await expect(page.getByTestId("vista-previa-planilla")).toContainText("2 altas");
  await expect(page.getByTestId("fila-alta")).toHaveCount(2);
  expect(await productoPorNombreE2e(uno)).toBeNull();

  await page.getByRole("button", { name: "Confirmar y cargar" }).click();
  await expect(page.getByTestId("resultado-planilla")).toContainText("2 productos nuevos");

  const filaUno = await productoPorNombreE2e(uno);
  expect(Number(filaUno?.price)).toBe(1500.5);
  expect(Number(filaUno?.vat_rate)).toBe(10.5);
  expect(filaUno?.is_published).toBe(true);
  expect(await costoDeProductoE2e(String(filaUno?.id))).toBe(800);
  const filaDos = await productoPorNombreE2e(dos);
  expect(Number(filaDos?.promo_price)).toBe(700);
  expect(filaDos?.is_published).toBe(false);
  expect(filaDos?.is_new).toBe(true);
});

test("subir el mismo archivo otra vez no cambia nada", async ({ page }) => {
  await loginAdminE2e(page, admin);
  await elegirYPrevisualizar(page, csv(`${PREFIJO_E2E}-P1;${nombreE2e("planilla uno")};${categoria.nombre};1500,50;;800;Sí;Sí;No;No;Marca;Descripción;;;;;10,5`));
  await expect(page.getByTestId("vista-previa-planilla")).toContainText("0 altas");
  await expect(page.getByTestId("vista-previa-planilla")).toContainText("1 sin cambios");
  await expect(page.getByRole("button", { name: "Confirmar y cargar" })).toHaveCount(0);
});

test("actualizar por SKU: las celdas vacías no cambian nada y «sin oferta» la quita", async ({ page }) => {
  const dos = nombreE2e("planilla dos");
  await loginAdminE2e(page, admin);
  await elegirYPrevisualizar(page, csv(`${PREFIJO_E2E.toLowerCase()}-p2;;;1000;sin oferta;;;;;;;;;;;;`));
  await expect(page.getByTestId("fila-actualizacion")).toHaveCount(1);
  await page.getByRole("button", { name: "Confirmar y cargar" }).click();
  await expect(page.getByTestId("resultado-planilla")).toContainText("1 actualizado");

  const fila = await productoPorNombreE2e(dos);
  expect(Number(fila?.price)).toBe(1000);
  expect(fila?.promo_price).toBeNull();
  expect(fila?.is_new).toBe(true);
  expect(Number(fila?.vat_rate)).toBe(21);
});

test("las filas con error se explican y no se cargan; las válidas sí", async ({ page }) => {
  const valido = nombreE2e("planilla valido");
  await loginAdminE2e(page, admin);
  await elegirYPrevisualizar(
    page,
    csv(
      `${PREFIJO_E2E}-OK;${valido};${categoria.nombre};400;;;Sí;No;No;No;;;;;;;21`,
      `${PREFIJO_E2E}-MAL1;${nombreE2e("planilla mal categoria")};Categoría que no existe;400;;;Sí;No;No;No;;;;;;;21`,
      `${PREFIJO_E2E}-MAL2;${nombreE2e("planilla mal oferta")};${categoria.nombre};400;500;;Sí;No;No;No;;;;;;;21`,
    ),
  );
  await expect(page.getByTestId("fila-alta")).toHaveCount(1);
  await expect(page.getByTestId("fila-error")).toHaveCount(2);
  await expect(page.getByTestId("errores-planilla")).toContainText("La categoría no existe o está deshabilitada.");
  await expect(page.getByTestId("errores-planilla")).toContainText("menor al precio");

  await page.getByRole("button", { name: "Confirmar y cargar" }).click();
  await expect(page.getByTestId("resultado-planilla")).toContainText("1 producto nuevo");
  expect(await productoPorNombreE2e(valido)).not.toBeNull();
  expect(await productoPorNombreE2e(nombreE2e("planilla mal categoria"))).toBeNull();
});

test("un archivo que no es un CSV de texto se rechaza con un mensaje", async ({ page }) => {
  await loginAdminE2e(page, admin);
  await elegirYPrevisualizar(page, { name: "roto.csv", mimeType: "text/csv", buffer: Buffer.from([0xff, 0xfe, 0xfd, 0x00, 0x80, 0x81]) });
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByTestId("vista-previa-planilla")).toHaveCount(0);
});

test("mover un producto existente a una categoría deshabilitada se rechaza en esa fila", async ({ page }) => {
  const inactiva = await crearCategoriaE2e("planilla-inactiva", { activa: false });
  const existente = await crearProductoE2e("planilla-existente", categoria.id, { sku: `${PREFIJO_E2E}-EX` });
  await loginAdminE2e(page, admin);
  await elegirYPrevisualizar(page, csv(`${PREFIJO_E2E}-EX;;${inactiva.nombre};;;;;;;;;;;;;;`));
  await expect(page.getByTestId("fila-error")).toHaveCount(1);
  expect(existente.id).toBeTruthy();
});
