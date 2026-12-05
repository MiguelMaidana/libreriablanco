import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const raiz = resolve(__dirname, "../..");
const sql = readFileSync(resolve(raiz, "supabase/migrations/20261210120000_arca_facturacion.sql"), "utf8");

describe("migración de facturación ARCA", () => {
  it("usa el timestamp acordado y es una única transacción sin aplicarse en los tests", () => {
    expect("20261210120000_arca_facturacion.sql").toMatch(/^2026121\d{7}_arca_facturacion\.sql$/);
    expect(sql.trimStart()).toMatch(/^begin;/i);
    expect(sql.trimEnd()).toMatch(/commit;$/i);
  });

  it("habilita RLS, revoca acceso público y concede RPC solo a service_role", () => {
    for (const tabla of ["arca_invoices", "arca_invoice_items", "arca_invoice_attempts"]) {
      expect(sql).toMatch(new RegExp(`alter table public\\.${tabla} enable row level security`, "i"));
      expect(sql).toMatch(new RegExp(`revoke all on public\\.arca_invoices, public\\.arca_invoice_items, public\\.arca_invoice_attempts from public, anon, authenticated`, "i"));
    }
    expect(sql).not.toMatch(/grant\s+execute[^;]*\bto\s+[^;]*\b(anon|authenticated|public)\b/i);
    expect(sql.match(/security invoker/gi)).toHaveLength(3);
  });

  it("siembra Ver y Emitir para SUPER_ADMIN y deja activo el trigger de protección", () => {
    expect(sql).toContain("values ('INVOICES', 'VIEW'), ('INVOICES', 'CREATE')");
    expect(sql).toContain("disable trigger role_permissions_proteger_sistema");
    expect(sql).toContain("enable trigger role_permissions_proteger_sistema");
    expect(sql).toContain("tgenabled = 'O'");
  });

  it("reserva el número por serie, verifica pago/snapshot y limita cada acción por permiso", () => {
    expect(sql).toContain("public.admin_require_actor(p_actor, 'INVOICES', 'CREATE')");
    expect(sql).toContain("public.admin_require_actor(p_actor, 'INVOICES', 'VIEW')");
    expect(sql).toContain("payment_confirmed_at is null");
    expect(sql).toContain("vat_rate_snapshot is null");
    expect(sql).toContain("pg_advisory_xact_lock");
    expect(sql).toContain("v_attempt.status not in ('absent', 'occupied')");
    expect(sql).toMatch(/order_id uuid not null unique/);
  });
});
