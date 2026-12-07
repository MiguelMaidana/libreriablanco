import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Guardas estáticas de las migraciones de admin-catalogo (no necesitan Supabase). Complementan al pgTAP.

const raiz = resolve(__dirname, "../..");
const leer = (...partes: string[]) => readFileSync(join(raiz, ...partes), "utf8");

const ESQUEMA = "20261205120000_admin_catalogo_esquema.sql";
const FUNCIONES = "20261205120100_admin_catalogo_funciones.sql";
const PEDIDO = "20261205120200_create_order_snapshots.sql";

const esquema = leer("supabase", "migrations", ESQUEMA);
const funciones = leer("supabase", "migrations", FUNCIONES);
const pedido = leer("supabase", "migrations", PEDIDO);
const manifest = leer("build", "manifest.md");

describe("migración de esquema de admin-catalogo", () => {
  const tablasNuevas = ["product_costs", "product_price_history", "product_images", "product_image_uploads"];

  it("crea las cuatro tablas nuevas con RLS habilitado y sin políticas de escritura", () => {
    for (const tabla of tablasNuevas) {
      expect(esquema).toMatch(new RegExp(`create\\s+table\\s+public\\.${tabla}\\b`, "i"));
      expect(esquema, `${tabla} sin RLS`).toMatch(
        new RegExp(`alter\\s+table\\s+public\\.${tabla}\\s+enable\\s+row\\s+level\\s+security`, "i"),
      );
    }
    expect(esquema).not.toMatch(/create\s+policy[^;]*for\s+(insert|update|delete|all)/i);
  });

  it("el costo y el historial no se conceden a anon ni a authenticated", () => {
    for (const tabla of ["product_costs", "product_price_history", "product_image_uploads"]) {
      const concesion = new RegExp(`grant\\s+[a-z, ]+\\s+on\\s+(?:table\\s+)?public\\.${tabla}\\s+to\\s+[a-z_, ]*(anon|authenticated)`, "i");
      expect(esquema, `${tabla} concedida a anon/authenticated`).not.toMatch(concesion);
    }
  });

  it("catalog_products se reemplaza conservando security_invoker = true", () => {
    expect(esquema).toMatch(/create\s+or\s+replace\s+view\s+public\.catalog_products\s+with\s*\(\s*security_invoker\s*=\s*true\s*\)/i);
  });

  it("la alícuota de IVA tiene su CHECK (21, 10.5 o 0) y el valor por defecto 21", () => {
    expect(esquema).toMatch(/vat_rate\s+numeric\(4,\s*2\)\s+not\s+null\s+default\s+21/i);
    expect(esquema).toMatch(/check\s*\(\s*vat_rate\s+in\s*\(\s*21,\s*10\.5,\s*0\s*\)\s*\)/i);
    expect(esquema).toMatch(/vat_rate_snapshot\s+is\s+null\s+or\s+vat_rate_snapshot\s+in\s*\(\s*21,\s*10\.5,\s*0\s*\)/i);
  });

  it("define los índices únicos de SKU y de nombre de categoría", () => {
    expect(esquema).toMatch(/products_sku_unico/);
    expect(esquema).toMatch(/categories_name_unico/);
  });

  it("la vista pública no expone el costo ni el código de barras", () => {
    const vista = esquema.slice(esquema.search(/create\s+or\s+replace\s+view\s+public\.catalog_products/i));
    const publica = vista.slice(0, vista.search(/admin_products_view/i));
    expect(publica).not.toMatch(/product_costs|\bcost\b|barcode/i);
  });
});

describe("migración de funciones de admin-catalogo", () => {
  it("todas las funciones admin_catalog_* son security invoker con search_path vacío", () => {
    const funcionesCreadas = [...funciones.matchAll(/create\s+function\s+public\.(admin_catalog_[a-z_]+)/gi)].length;
    expect(funcionesCreadas).toBeGreaterThanOrEqual(30);
    expect([...funciones.matchAll(/set\s+search_path\s*=\s*''/gi)]).toHaveLength(funcionesCreadas);
    expect(funciones).not.toMatch(/security\s+definer/i);
  });

  it("solo service_role las ejecuta (revoke a public, anon y authenticated y grant a service_role)", () => {
    expect(funciones).toMatch(/like\s+'admin\\_catalog\\_%'/i);
    expect(funciones).toMatch(/revoke\s+all\s+on\s+function\s+%s\s+from\s+public,\s*anon,\s*authenticated/i);
    expect(funciones).toMatch(/grant\s+execute\s+on\s+function\s+%s\s+to\s+service_role/i);
  });

  it("ninguna nombra el lock global de usuarios y roles ni usa admin_require_actor", () => {
    const codigo = funciones.replace(/--.*$/gm, "");
    expect(codigo).not.toMatch(/2026120401/);
    expect(codigo).not.toMatch(/admin_require_actor/);
    expect(funciones).toMatch(/admin_catalog_actor_permissions/);
  });

  it("las funciones de fotos validan la forma del path y operan sobre reservas del mismo actor", () => {
    expect(funciones).toMatch(/admin_catalog_photo_path_ok/);
    expect(funciones).toMatch(/admin_user_id\s*=\s*p_actor/i);
  });
});

describe("migración de create_order de admin-catalogo", () => {
  it("conserva la firma, es security invoker y solo service_role la ejecuta", () => {
    expect(pedido).toMatch(
      /create\s+or\s+replace\s+function\s+public\.create_order\(\s*p_client_request_id\s+uuid,\s*p_contact\s+jsonb,\s*p_billing\s+jsonb,\s*p_items\s+jsonb,\s*p_subtotal\s+numeric,\s*p_total\s+numeric\s*\)/i,
    );
    expect(pedido).toMatch(/security\s+invoker/i);
    expect(pedido).toMatch(/set\s+search_path\s*=\s*''/i);
    expect(pedido).toMatch(/revoke\s+all\s+on\s+function\s+public\.create_order\(uuid, jsonb, jsonb, jsonb, numeric, numeric\)\s+from\s+public,\s*anon,\s*authenticated/i);
    expect(pedido).toMatch(/grant\s+execute\s+on\s+function\s+public\.create_order\(uuid, jsonb, jsonb, jsonb, numeric, numeric\)\s+to\s+service_role/i);
  });

  it("completa unit_cost_snapshot desde product_costs y vat_rate_snapshot desde products.vat_rate", () => {
    expect(pedido).toMatch(/unit_cost_snapshot/);
    expect(pedido).toMatch(/product_costs/);
    expect(pedido).toMatch(/vat_rate_snapshot/);
    expect(pedido).toMatch(/vat_rate/);
  });
});

describe("migraciones existentes y manifiesto", () => {
  it("ninguna migración anterior a admin-catalogo nombra lo nuevo", () => {
    const anteriores = readdirSync(join(raiz, "supabase", "migrations"))
      .filter((nombre) => nombre.endsWith(".sql") && nombre < "20261205")
      .map((nombre) => leer("supabase", "migrations", nombre))
      .join("\n");
    expect(anteriores).not.toMatch(/admin_catalog_|product_costs|product_price_history|product_image_uploads|vat_rate/);
  });

  it("el manifiesto referencia las tres migraciones en orden y los tres pasos", () => {
    const posiciones = [ESQUEMA, FUNCIONES, PEDIDO].map((nombre) => manifest.indexOf(nombre));
    for (const posicion of posiciones) expect(posicion).toBeGreaterThan(-1);
    expect([...posiciones].sort((a, b) => a - b)).toEqual(posiciones);
    expect(manifest).toContain("## 2026-12-05 · admin-catalogo");
    for (const paso of [
      "01-aplicar-migraciones-admin-catalogo.md",
      "02-verificar-storage-product-images.md",
      "03-validar-catalogo-en-el-ambiente.md",
    ]) {
      expect(manifest).toContain(paso);
      expect(readFileSync(join(raiz, "build", "2026-12-05-admin-catalogo", paso), "utf8").length).toBeGreaterThan(100);
    }
  });
});
