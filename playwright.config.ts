import { defineConfig, devices } from "@playwright/test";

// Carga `.env.local` si existe (los valores nunca se imprimen). Si no existe, sigue.
// Con E2E_SIN_CONFIG=1 las variables de Supabase deben estar ausentes: no se carga nada.
const sinConfiguracion = process.env.E2E_SIN_CONFIG === "1";
if (!sinConfiguracion) {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // No hay .env.local: se usan las variables del entorno del shell.
  }
}

/**
 * Guarda "solo base local": se ejecuta al evaluar la configuración, es decir, antes de levantar el
 * `webServer` y antes de cualquier spec. Compara el hostname parseado de NEXT_PUBLIC_SUPABASE_URL por
 * igualdad exacta (nunca por subcadena) y aborta si falta, no es una URL o no es local.
 * El mensaje es genérico: no imprime la URL ni ningún valor.
 */
function exigirBaseLocal(): void {
  let hostname = "";
  try {
    hostname = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname;
  } catch {
    hostname = "";
  }
  if (hostname !== "127.0.0.1" && hostname !== "localhost") {
    throw new Error(
      "Los e2e solo corren contra Supabase local: NEXT_PUBLIC_SUPABASE_URL debe apuntar a 127.0.0.1 o localhost (ver docs/desarrollo.md).",
    );
  }
}

if (!sinConfiguracion) exigirBaseLocal();

const puerto = Number(process.env.E2E_PORT ?? 3000);
const baseURL = `http://localhost:${puerto}`;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL,
    actionTimeout: 15_000,
    navigationTimeout: 45_000,
  },
  projects: sinConfiguracion
    ? [
        {
          name: "sin-configuracion",
          use: { ...devices["Desktop Chrome"] },
          testMatch: "**/sin-configuracion.spec.ts",
        },
      ]
    : [
        {
          name: "chromium",
          use: { ...devices["Desktop Chrome"] },
          testIgnore: [
            "**/experiencia-mobile.spec.ts",
            "**/cumplimiento-legal.spec.ts",
            "**/cambios-en-base.spec.ts",
            "**/pedidos.spec.ts",
            "**/arrepentimiento.spec.ts",
            "**/envio-forzado.spec.ts",
            "**/admin-acceso.spec.ts",
            "**/admin-gestion.spec.ts",
            "**/admin-seguridad.spec.ts",
            "**/admin-pendientes-heredados.spec.ts",
            "**/admin-catalogo-*.spec.ts",
            "**/admin-pedidos.spec.ts",
            "**/admin-facturas.spec.ts",
            "**/control-fiscal.spec.ts",
            "**/admin-pedidos-qa.spec.ts",
            "**/mercado-pago-admin.spec.ts",
            "**/cancelaciones-devoluciones.spec.ts",
            "**/sin-configuracion.spec.ts",
            "**/sucursales-informativas.spec.ts",
          ],
        },
        {
          name: "mobile-chromium",
          use: { ...devices["Pixel 7"], viewport: { width: 360, height: 800 } },
          testMatch: "**/experiencia-mobile.spec.ts",
        },
        {
          // Modifica datos de la base local y los restaura: corre al final y en serie.
          name: "mutaciones",
          use: { ...devices["Desktop Chrome"] },
          testMatch: "**/cambios-en-base.spec.ts",
          fullyParallel: false,
          dependencies: ["chromium"],
        },
        // Los specs que escriben en la base (settings, productos, pedidos) no pueden correr a la vez entre archivos:
        // con más de un worker, `fullyParallel: false` solo serializa dentro de cada archivo. Por eso van encadenados
        // como proyectos con dependencias: cada uno empieza cuando termina el anterior.
        {
          name: "mutaciones-pedidos",
          use: { ...devices["Desktop Chrome"] },
          testMatch: "**/pedidos.spec.ts",
          fullyParallel: false,
          dependencies: ["mutaciones"],
        },
        {
          name: "mutaciones-arrepentimiento",
          use: { ...devices["Desktop Chrome"] },
          testMatch: "**/arrepentimiento.spec.ts",
          fullyParallel: false,
          dependencies: ["mutaciones-pedidos"],
        },
        {
          // QA: adultera el POST de las Server Actions (checkout y arrepentimiento); escribe en la base local.
          name: "mutaciones-forzados",
          use: { ...devices["Desktop Chrome"] },
          testMatch: "**/envio-forzado.spec.ts",
          fullyParallel: false,
          dependencies: ["mutaciones-arrepentimiento"],
        },
        {
          name: "mutaciones-admin-acceso",
          use: { ...devices["Desktop Chrome"] },
          testMatch: "**/admin-acceso.spec.ts",
          fullyParallel: false,
          dependencies: ["mutaciones-forzados"],
        },
        {
          name: "mutaciones-admin-gestion",
          use: { ...devices["Desktop Chrome"] },
          testMatch: "**/admin-gestion.spec.ts",
          fullyParallel: false,
          dependencies: ["mutaciones-admin-acceso"],
        },
        {
          name: "mutaciones-admin-seguridad",
          use: { ...devices["Desktop Chrome"] },
          testMatch: "**/admin-seguridad.spec.ts",
          fullyParallel: false,
          dependencies: ["mutaciones-admin-gestion"],
        },
        // admin-catalogo: crean y borran usuarios, categorías y productos propios; cada spec encadenado al anterior para
        // que no compitan entre archivos (con varios workers, `fullyParallel: false` solo serializa dentro de cada uno).
        ...[
          "admin-pendientes-heredados",
          "admin-catalogo-lista",
          "admin-catalogo-producto",
          "admin-catalogo-fotos",
          "admin-catalogo-categorias",
          "admin-catalogo-planilla",
          "admin-catalogo-tienda",
          "admin-catalogo-seguridad",
          "admin-catalogo-qa",
          // Estos specs limpian pedidos de prueba; van encadenados para evitar carreras entre limpiezas.
          "admin-pedidos",
          "admin-facturas",
          "control-fiscal",
          "admin-pedidos-qa",
          "mercado-pago-admin",
          "cancelaciones-devoluciones",
          "notificaciones-mail",
          "notificaciones-mail-concurrencia",
          "cumplimiento-legal",
          // Escribe `settings` (sucursales y enlaces de Maps): serie, con servidor propio (E2E_FRESH_SERVER=1).
          "sucursales-informativas",
        ].map((spec, indice, specs) => ({
          name: `mutaciones-${spec}`,
          use: { ...devices["Desktop Chrome"] },
          testMatch: `**/${spec}.spec.ts`,
          fullyParallel: false,
          dependencies: [indice === 0 ? "mutaciones-admin-seguridad" : `mutaciones-${specs[indice - 1]}`],
        })),
      ],
  webServer: {
    env: { RESEND_API_KEY: "" },
    command: sinConfiguracion ? `npx next start -p ${puerto}` : `npx next dev -p ${puerto}`,
    url: baseURL,
    reuseExistingServer: process.env.E2E_FRESH_SERVER !== "1",
    timeout: 120_000,
  },
});
