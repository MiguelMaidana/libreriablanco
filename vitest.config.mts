import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      "server-only": fileURLToPath(new URL("./tests/unit/helpers/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    // Varios tests recorren todos los archivos del repo (reglas de AGENTS.md, tokens, migraciones):
    // con la máquina cargada superaban los 5 s por defecto y daban fallas falsas en la regresión.
    testTimeout: 30_000,
  },
});
