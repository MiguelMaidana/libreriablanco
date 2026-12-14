import { defineConfig, devices } from "@playwright/test";

// Capturas de pantalla para la documentación y el video. Solo base local con `supabase/capturas/datos-demo.sql`.
// Uso: `pnpm build` y luego `pnpm exec playwright test -c playwright.capturas.config.ts` (ver docs/desarrollo.md, "Capturas").
try {
  process.loadEnvFile(".env.local");
} catch {
  // Sin .env.local se usan las variables del shell.
}
const host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://invalido").hostname;
if (host !== "127.0.0.1" && host !== "localhost") throw new Error("Las capturas solo corren contra Supabase local.");

const puerto = Number(process.env.E2E_PORT ?? 3000);
export default defineConfig({
  testDir: "tests/capturas",
  timeout: 300_000,
  expect: { timeout: 20_000 },
  workers: 1,
  reporter: "list",
  use: { baseURL: `http://localhost:${puerto}`, actionTimeout: 20_000, navigationTimeout: 60_000, locale: "es-AR" },
  projects: [{ name: "capturas", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 }, launchOptions: { args: ["--lang=es-AR"] } } }],
  webServer: {
    // CUIT y punto de venta de ejemplo: la vista previa no llama a ARCA (sin certificado no se puede emitir).
    env: { RESEND_API_KEY: "", ARCA_CUIT: "20123456786", ARCA_PUNTO_VENTA: "1", ARCA_EMISOR_CONDICION: "RESPONSABLE_INSCRIPTO" },
    command: `npx next start -p ${puerto}`,
    url: `http://localhost:${puerto}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
