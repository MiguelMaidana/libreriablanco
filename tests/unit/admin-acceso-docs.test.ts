import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const raiz = resolve(__dirname, "../..");
const leer = (...partes: string[]) => readFileSync(resolve(raiz, ...partes), "utf8");

describe("documentación de admin-acceso (CA-30)", () => {
  const spec = leer("docs", "referencia", "LIBRERIA_BLANCO_MASTER_SPEC_v0.4.md");
  const agentes = leer("AGENTS.md");
  const desarrollo = leer("docs", "desarrollo.md");
  const manifest = leer("build", "manifest.md");

  it("agrega cuatro notas fechadas en las secciones de roles, diseño, menú y usuarios/roles", () => {
    const notas = spec.match(/Nota \(2026-12-04, feature admin-acceso\):/g) ?? [];
    expect(notas).toHaveLength(4);
    expect(spec).toContain("Productos, Precios, Categorías, Pedidos, Clientes, Configuración y Usuarios/Roles");
    expect(spec).toContain("un único rol");
    expect(spec).toContain("contraseñas temporales requieren cambio obligatorio");
    expect(spec).toContain("solo secciones disponibles según permisos e incluye Usuarios y Roles");
    expect(spec).toContain("solo puede administrar o asignar roles cuyos permisos sean subconjunto");
    expect((spec.match(/Nota \(2026-12-03, feature carrito-checkout\):/g) ?? [])).toHaveLength(3);
  });

  it("documenta el acceso administrativo, la service role en servidor y la regla de no incluir seed", () => {
    expect(agentes).toContain("/admin/login");
    expect(agentes).toContain("services/admin-datos.ts");
    expect(agentes).toContain("Nunca ejecutar `supabase db push --include-seed`");
    expect(desarrollo).toContain("### Panel de administración");
    expect(desarrollo).toContain("03-crear-primer-superadministrador.md");
    expect(desarrollo).toContain("services/admin-datos.ts");
  });

  it("corrige el paso 02 de carrito-checkout y declara los pasos de admin-acceso", () => {
    const pasoCheckout = leer("build", "2026-12-03-carrito-checkout", "02-cargar-datos-de-transferencia-y-textos.md");
    expect(manifest).toContain("## 2026-12-04 · admin-acceso");
    expect(manifest).toContain("20261204120000_admin_acceso.sql");
    expect(manifest).toContain("20261204120100_correcciones_carrito_checkout.sql");
    expect(manifest).toContain("03-crear-primer-superadministrador.md");
    expect(manifest).toContain("la compra de prueba se realiza después del paso 03");
    expect(pasoCheckout).toContain("Después de completar el paso 03 de esta feature");
  });
});
