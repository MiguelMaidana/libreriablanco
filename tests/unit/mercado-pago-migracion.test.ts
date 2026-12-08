import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const raiz = resolve(__dirname, "../..");
const ruta = "supabase/migrations/20261215120000_mercado_pago.sql";
const sql = readFileSync(resolve(raiz, ruta), "utf8");

describe("migración de Mercado Pago", () => {
  it("usa timestamp posterior a admin-pedidos y mantiene una transacción", () => {
    const timestamp = ruta.match(/^supabase\/migrations\/(\d{14})_mercado_pago\.sql$/)?.[1];
    expect(timestamp).toBeDefined();
    expect(Number(timestamp)).toBeGreaterThanOrEqual(20261215000000);
    expect(sql.trimStart()).toMatch(/^begin;/i);
    expect(sql.trimEnd()).toMatch(/commit;$/i);
  });

  it("habilita RLS, bloquea acceso público y limita RPC a service_role", () => {
    for (const tabla of ["mp_payment_attempts", "mp_webhook_events", "mp_payment_incidents"]) {
      expect(sql).toContain("alter table public." + tabla + " enable row level security");
    }
    expect(sql).toContain("from public, anon, authenticated");
    expect(sql).not.toMatch(/grant\s+execute[^;]*\bto\s+[^;]*\b(anon|authenticated|public)\b/i);
  });

  it("serializa intentos y resultados con bloqueo de la fila de pedido", () => {
    expect(sql).toContain("for update");
    expect(sql).toContain("mp_payment_attempts_abierto_unico");
    expect(sql).toContain("unique (order_id, attempt_number)");
    expect(sql).toContain("unique");
    expect(sql).toContain("status = 'CONFIRMED'");
    expect(sql).toContain("event_key text not null unique");
    expect(sql).toContain("incident_key text not null unique");
    expect(sql).toContain("create trigger orders_bloquear_pago_mercado_pago_abierto");
    expect(sql).toContain("pg_advisory_xact_lock(hashtextextended(new.contact_email, 0))");
    expect(sql).toContain("mp_cliente_tiene_pago_abierto");
    expect(sql).toContain("on conflict (event_key) do nothing");
    expect(sql).toContain("on conflict (incident_key) do nothing");
    expect(sql).toContain("v_order.status = 'NEW'");
    expect(sql).toContain("'late_approval'");
  });
});
