import { afterEach, expect, it, vi } from "vitest";

// Solo inspecciona la configuración; no carga archivos de entorno ni abre un navegador.
vi.mock("@playwright/test", () => ({
  defineConfig: (config: unknown) => config,
  devices: { "Desktop Chrome": {}, "Pixel 7": {} },
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("H-02: control fiscal queda fuera del proyecto paralelo que comparte limpieza de pedidos", async () => {
  vi.spyOn(process, "loadEnvFile").mockImplementation(() => undefined);
  vi.stubEnv("E2E_SIN_CONFIG", "0");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  const { default: config } = await import("../../playwright.config");
  const chromium = config.projects?.find(project => project.name === "chromium");
  expect(chromium).toBeDefined();
  // Este proyecto usa testDir completo y no tiene testMatch: la exclusión es necesaria.
  expect(chromium?.testMatch).toBeUndefined();
  expect(chromium?.testIgnore).toContain("**/control-fiscal.spec.ts");
  expect(config.projects?.some(project =>
    project.testMatch === "**/control-fiscal.spec.ts" && project.fullyParallel === false
    && (project.dependencies?.length ?? 0) > 0,
  )).toBe(true);
});
