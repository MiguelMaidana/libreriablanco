import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const raiz = resolve(__dirname, "../..");
const leer = (...partes: string[]) => readFileSync(resolve(raiz, ...partes), "utf8");

describe("documentación de admin-catalogo", () => {
  it("AGENTS.md y docs/desarrollo.md nombran el servicio nuevo del catálogo y el costo aislado", () => {
    const agentes = leer("AGENTS.md");
    const desarrollo = leer("docs", "desarrollo.md");
    expect(agentes).toContain("services/admin-catalogo-datos.ts");
    expect(agentes).toContain("product_costs");
    expect(agentes).toContain("/admin/productos");
    expect(desarrollo).toContain("### Catálogo del panel");
    expect(desarrollo).toContain("services/admin-catalogo-datos.ts");
    expect(desarrollo).toContain("product_costs");
  });

  it("el comentario del cliente con service role nombra al servicio del catálogo", () => {
    const cliente = leer("lib", "supabase", "admin.ts");
    expect(cliente).toContain("services/admin-catalogo-datos.ts");
    expect(cliente).toContain("services/admin-datos.ts");
    expect(cliente).toContain("services/compra-datos.ts");
  });

  it("existe el servicio de datos del catálogo y usa server-only", () => {
    const ruta = resolve(raiz, "services", "admin-catalogo-datos.ts");
    expect(existsSync(ruta)).toBe(true);
    expect(leer("services", "admin-catalogo-datos.ts")).toContain('import "server-only"');
  });
});
