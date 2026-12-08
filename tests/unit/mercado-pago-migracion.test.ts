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
    for (const rpc of ["mp_registrar_pago", "mp_registrar_incidencia"]) {
      const definicion = sql.match(
        new RegExp("create\\s+(?:or\\s+replace\\s+)?function\\s+public\\." + rpc + "\\([\\s\\S]*?\\$\\$;", "i"),
      )?.[0];
      expect(definicion).toMatch(
        /on conflict \(event_key\) do update set outcome = 'received'(?:,\s*payment_reference = excluded\.payment_reference,\s*provider_status = excluded\.provider_status)?\s+where public\.mp_webhook_events\.outcome = 'unmatched';\s+if not found then return; end if;/i,
      );
    }
    expect(sql).toContain("on conflict (incident_key) do nothing");
    expect(sql).toContain("v_order.status = 'NEW'");
    expect(sql).toContain("'late_approval'");
  });

  it("reconcilia el historial y bloquea la confirmación manual de Mercado Pago", () => {
    const adminPedidos = readFileSync(resolve(raiz, "supabase/migrations/20261211120000_admin_pedidos.sql"), "utf8");
    expect(sql).toContain("alter column actor_id drop not null");
    expect(sql).toContain("origin in ('ADMIN', 'MERCADO_PAGO')");
    expect(sql).toContain("provider_reference");
    expect(sql).toContain("create trigger orders_mp_historial_confirmacion");
    expect(sql).toContain("create trigger orders_mp_version_confirmacion");
    expect(sql).toContain("p_to = 'CONFIRMED' and v_order.payment_method <> 'BANK_TRANSFER'");
    expect(sql).toContain("for update");
    const transferencia = sql.match(
      /create or replace function public\.create_order\(\s*p_client_request_id uuid,\s*p_contact jsonb,\s*p_billing jsonb,\s*p_items jsonb,\s*p_subtotal numeric,\s*p_total numeric\s*\)[\s\S]*?\$\$;/i,
    )?.[0];
    expect(transferencia).toMatch(/security invoker\s+set search_path = ''/i);
    expect(transferencia).toContain("v_order.payment_method <> 'BANK_TRANSFER'");
    expect(transferencia).toMatch(/where o\.client_request_id=p_client_request_id for update/i);
    expect(adminPedidos).toContain("'PRODUCT_IMPORT','ORDER_STATUS_CHANGE','WITHDRAWAL_ATTEND','CUSTOMER_UPDATE','SETTINGS_UPDATE'");
    expect(adminPedidos).toContain("'ADMIN_USER','ROLE','PRODUCT','CATEGORY','PRODUCT_IMPORT','ORDER','WITHDRAWAL_REQUEST','CUSTOMER','SETTINGS'");
  });

  it("fija el medio y reserva el intento MP dentro de create_order", () => {
    const alta = sql.match(
      /create function public\.create_order\(\s*p_client_request_id uuid,\s*p_contact jsonb,\s*p_billing jsonb,\s*p_items jsonb,\s*p_subtotal numeric,\s*p_total numeric,\s*p_payment_method text\s*\)[\s\S]*?\$\$;/i,
    )?.[0];
    expect(alta).toMatch(/security invoker\s+set search_path = ''\s+as \$\$/i);
    expect(alta).toContain("if v_order.payment_method <> p_payment_method then");
    expect(alta).toMatch(/insert into public\.orders\([^)]*,payment_method\)\s+values\([\s\S]*?,p_payment_method\)/i);
    expect(alta).toMatch(
      /if p_payment_method = 'MERCADO_PAGO' then\s+insert into public\.mp_payment_attempts\(order_id,attempt_number,status\)\s+values\(v_order\.id,1,'creating'\);/i,
    );
    expect(sql).toContain("grant execute on function public.create_order(uuid,jsonb,jsonb,jsonb,numeric,numeric,text) to service_role");
  });

  it("protege la firma de transferencia y reconcilia incidencias asociadas a pagos", () => {
    const transferencia = sql.match(
      /create or replace function public\.create_order\(\s*p_client_request_id uuid,\s*p_contact jsonb,\s*p_billing jsonb,\s*p_items jsonb,\s*p_subtotal numeric,\s*p_total numeric\s*\)[\s\S]*?\$\$;/i,
    )?.[0];
    expect(transferencia).toContain("v_order.payment_method <> 'BANK_TRANSFER'");
    expect(sql).toContain("payment_reference text");
    expect(sql).toContain("provider_status text");
    expect(sql).toContain("mp_reconciliar_incidencias_pago");
    expect(sql).toContain("i.provider_reference = p_payment_id");
    const pago = sql.match(/create function public\.mp_registrar_pago\([\s\S]*?\$\$;/i)?.[0];
    expect(pago).toContain("perform public.mp_reconciliar_incidencias_pago(p_payment_id, v_order.id, v_attempt.id)");
    expect(pago!.indexOf("if v_attempt.payment_id is not null and v_attempt.payment_id <> p_payment_id"))
      .toBeLessThan(pago!.indexOf("if v_attempt.status in ('approved', 'refunded', 'charged_back')"));
  });

  it("permite conciliar preferencias existentes sin abrir otra durante la incertidumbre", () => {
    expect(sql).toContain("a.status in ('creating', 'rejected', 'failed', 'uncertain', 'pending')");
    expect(sql).toContain("o.payment_method = 'MERCADO_PAGO' and o.status = 'NEW'");
    expect(sql).toContain("status = case when status in ('creating', 'uncertain') then 'pending' else status end");
  });

  it("registra reclamos como reclamos, sin clasificarlos como devoluciones", () => {
    expect(sql).toContain("'late_approval', 'refund', 'chargeback', 'claim'");
    expect(sql).toContain("then 'claim' else 'chargeback' end");
  });
});
