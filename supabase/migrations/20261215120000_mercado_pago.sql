begin;

alter table public.orders drop constraint if exists orders_payment_method_valido;
alter table public.orders
  add constraint orders_payment_method_valido
  check (payment_method in ('BANK_TRANSFER', 'MERCADO_PAGO'));

alter table public.orders drop constraint if exists orders_status_valido;
alter table public.orders
  add constraint orders_status_valido
  check (status in ('NEW', 'CONFIRMED', 'COMPLETED', 'CANCELLED'));

-- El historial admite cambios automáticos verificados, sin atribuirlos a una persona.
alter table public.order_status_history
  alter column actor_id drop not null,
  add column origin text not null default 'ADMIN' check (origin in ('ADMIN', 'MERCADO_PAGO')),
  add column provider_reference text;
alter table public.order_status_history
  add constraint order_status_history_actor_origin_valido
  check ((origin = 'ADMIN' and actor_id is not null and provider_reference is null)
      or (origin = 'MERCADO_PAGO' and actor_id is null and provider_reference is not null));

create table public.mp_payment_attempts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  attempt_number integer not null check (attempt_number > 0),
  status text not null check (status in ('creating', 'pending', 'uncertain', 'rejected', 'approved', 'refunded', 'charged_back', 'failed')),
  preference_id text unique,
  sandbox_init_point text,
  payment_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (order_id, attempt_number)
);

create index mp_payment_attempts_order_latest_idx
  on public.mp_payment_attempts (order_id, attempt_number desc);

create unique index mp_payment_attempts_abierto_unico
  on public.mp_payment_attempts (order_id)
  where status in ('creating', 'pending', 'uncertain');

create table public.mp_webhook_events (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  topic text not null check (topic in ('payment', 'topic_claims_integration_wh', 'topic_chargebacks_wh')),
  resource_id text not null,
  payment_reference text,
  provider_status text,
  order_id uuid references public.orders(id),
  attempt_id uuid references public.mp_payment_attempts(id),
  outcome text not null,
  received_at timestamptz not null default now()
);

create table public.mp_payment_incidents (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  attempt_id uuid references public.mp_payment_attempts(id),
  incident_key text not null unique,
  kind text not null check (kind in ('late_approval', 'refund', 'chargeback', 'claim', 'amount_mismatch', 'currency_mismatch')),
  provider_reference text not null,
  status text not null,
  created_at timestamptz not null default now()
);

create index mp_webhook_events_unmatched_payment_idx
  on public.mp_webhook_events (payment_reference, received_at)
  where outcome = 'unmatched' and topic in ('topic_claims_integration_wh', 'topic_chargebacks_wh');

-- Confirma una transición automática en el mismo bloqueo de fila del pedido.
create function public.mp_agregar_historial_confirmacion()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_reference text;
begin
  if old.status = 'NEW' and new.status = 'CONFIRMED' and new.payment_method = 'MERCADO_PAGO' then
    select a.payment_id into v_reference from public.mp_payment_attempts a
      where a.order_id = new.id and a.status = 'approved'
      order by a.attempt_number desc limit 1;
    if v_reference is null then raise exception 'mp_referencia_confirmacion_faltante'; end if;
    insert into public.order_status_history(order_id, from_status, to_status, actor_id, reason, origin, provider_reference)
      values (new.id, old.status, new.status, null, null, 'MERCADO_PAGO', v_reference);
  end if;
  return new;
end;
$$;
create trigger orders_mp_historial_confirmacion
  after update of status on public.orders for each row
  execute function public.mp_agregar_historial_confirmacion();

create function public.mp_versionar_confirmacion()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'NEW' and new.status = 'CONFIRMED' and new.payment_method = 'MERCADO_PAGO' then
    new.version := old.version + 1;
  end if;
  return new;
end;
$$;
create trigger orders_mp_version_confirmacion
  before update of status on public.orders for each row
  execute function public.mp_versionar_confirmacion();

-- La confirmación manual solo corresponde a transferencias; conserva CAS y bloqueo fiscal.
create or replace function public.admin_order_transition(p_actor uuid, p_order uuid, p_version integer, p_to text, p_reason text default null)
returns integer language plpgsql security invoker set search_path = '' as $$
declare v_order public.orders; v_permission text;
begin
  v_permission := case when p_to = 'CANCELLED' then 'DELETE' else 'EDIT' end;
  perform public.admin_require_actor(p_actor, 'ORDERS', v_permission);
  select * into v_order from public.orders where id = p_order for update;
  if not found then raise exception 'admin_no_encontrado'; end if;
  if v_order.version <> p_version then raise exception 'admin_conflicto'; end if;
  if p_to = 'CONFIRMED' and v_order.payment_method <> 'BANK_TRANSFER' then raise exception 'pedido_confirmacion_manual_no_permitida'; end if;
  if not ((v_order.status = 'NEW' and p_to in ('CONFIRMED','CANCELLED')) or
          (v_order.status = 'CONFIRMED' and p_to in ('COMPLETED','CANCELLED'))) then
    raise exception 'pedido_transicion_invalida';
  end if;
  if p_to = 'CANCELLED' then
    if p_reason is null or char_length(btrim(p_reason)) not between 1 and 1000 then raise exception 'pedido_motivo_requerido'; end if;
    perform 1 from public.arca_invoices i where i.order_id = p_order for update;
    if exists (select 1 from public.arca_invoices i where i.order_id = p_order and i.status in ('reserved','uncertain','requires_review','authorized'))
       or exists (select 1 from public.arca_invoice_attempts a join public.arca_invoices i on i.id=a.invoice_id
                  where i.order_id=p_order and a.status in ('reserved','uncertain','requires_review')) then
      raise exception 'pedido_bloqueado_por_factura';
    end if;
  end if;
  update public.orders set status=p_to,
    payment_confirmed_at=case when p_to='CONFIRMED' then now() else payment_confirmed_at end,
    completed_at=case when p_to='COMPLETED' then now() else completed_at end,
    cancellation_reason=case when p_to='CANCELLED' then btrim(p_reason) else cancellation_reason end,
    version=version+1, updated_at=now()
  where id=p_order;
  insert into public.order_status_history(order_id,from_status,to_status,actor_id,reason)
    values(p_order,v_order.status,p_to,p_actor,case when p_to='CANCELLED' then btrim(p_reason) else null end);
  perform public.admin_write_audit(p_actor,'ORDER_STATUS_CHANGE','ORDER',p_order,
    jsonb_build_object('status',v_order.status,'fields',jsonb_build_array('status')),
    jsonb_build_object('status',p_to,'fields',jsonb_build_array('status')));
  return p_version+1;
end; $$;

alter table public.mp_payment_attempts enable row level security;
alter table public.mp_webhook_events enable row level security;
alter table public.mp_payment_incidents enable row level security;

revoke all on public.mp_payment_attempts, public.mp_webhook_events, public.mp_payment_incidents from public, anon, authenticated;
grant select, insert, update, delete on public.mp_payment_attempts, public.mp_webhook_events, public.mp_payment_incidents to service_role;

create function public.mp_cliente_tiene_pago_abierto(p_email text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.orders o
    join public.mp_payment_attempts a on a.order_id = o.id
    where o.contact_email = lower(btrim(p_email))
      and o.payment_method = 'MERCADO_PAGO'
      and a.status in ('creating', 'pending', 'uncertain')
  )
$$;

create function public.mp_bloquear_pedido_con_otro_pago_abierto()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.contact_email, 0));
  if exists (
    select 1
    from public.orders o
    join public.mp_payment_attempts a on a.order_id = o.id
    where o.contact_email = new.contact_email
      and o.payment_method = 'MERCADO_PAGO'
      and a.status in ('creating', 'pending', 'uncertain')
  ) then
    raise exception 'El cliente tiene un pago de Mercado Pago en curso'
      using errcode = '55P03';
  end if;
  return new;
end;
$$;

create trigger orders_bloquear_pago_mercado_pago_abierto
  before insert on public.orders
  for each row
  execute function public.mp_bloquear_pedido_con_otro_pago_abierto();

-- La firma histórica crea transferencias y no permite reutilizar su idempotency key para un pedido MP.
-- Se conserva el snapshot de costo/IVA y la pausa del contrato vigente de admin-pedidos.
create or replace function public.create_order(
  p_client_request_id uuid,
  p_contact jsonb,
  p_billing jsonb,
  p_items jsonb,
  p_subtotal numeric,
  p_total numeric
)
returns table(order_number text, public_token uuid, total numeric, ya_existia boolean)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_customer_id uuid;
  v_order public.orders%rowtype;
  v_suma numeric;
  v_items integer;
  v_enabled boolean;
begin
  if p_client_request_id is null then raise exception 'create_order: client_request_id es obligatorio' using errcode='22004'; end if;
  if p_contact is null or jsonb_typeof(p_contact)<>'object' then raise exception 'create_order: p_contact debe ser un objeto' using errcode='22023'; end if;
  if p_billing is not null and jsonb_typeof(p_billing)<>'object' then raise exception 'create_order: p_billing debe ser un objeto' using errcode='22023'; end if;
  if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'create_order: p_items debe ser una lista con al menos un ítem' using errcode='22023'; end if;

  select o.* into v_order from public.orders o where o.client_request_id=p_client_request_id for update;
  if found then
    if v_order.payment_method <> 'BANK_TRANSFER' then raise exception 'create_order: la clave ya fue usada con otro medio de pago' using errcode='23505'; end if;
    return query select v_order.order_number,v_order.public_token,v_order.total,true;
    return;
  end if;

  select s.purchase_enabled into v_enabled from public.settings s where s.id=1 for update;
  if v_enabled is distinct from true then raise exception 'compra_pausada'; end if;
  insert into public.customers(first_name,last_name,email,phone,document_type,document_number,tax_condition,business_name)
    values(p_contact->>'first_name',p_contact->>'last_name',p_contact->>'email',p_contact->>'phone',p_billing->>'document_type',p_billing->>'document_number',p_billing->>'tax_condition',p_billing->>'business_name') on conflict(email) do nothing;
  select c.id into v_customer_id from public.customers c where c.email=p_contact->>'email';
  if v_customer_id is null then raise exception 'create_order: no se pudo resolver el cliente' using errcode='23502'; end if;
  insert into public.orders(client_request_id,customer_id,subtotal,total,contact_first_name,contact_last_name,contact_email,contact_phone,billing_document_type,billing_document_number,billing_tax_condition,billing_business_name)
    values(p_client_request_id,v_customer_id,p_subtotal,p_total,p_contact->>'first_name',p_contact->>'last_name',p_contact->>'email',p_contact->>'phone',p_billing->>'document_type',p_billing->>'document_number',p_billing->>'tax_condition',p_billing->>'business_name')
    on conflict(client_request_id) do nothing returning * into v_order;
  if not found then
    select o.* into v_order from public.orders o where o.client_request_id=p_client_request_id for update;
    if v_order.payment_method <> 'BANK_TRANSFER' then raise exception 'create_order: la clave ya fue usada con otro medio de pago' using errcode='23505'; end if;
    return query select v_order.order_number,v_order.public_token,v_order.total,true;
    return;
  end if;
  insert into public.order_items(order_id,product_id,variant_id,product_name_snapshot,sku_snapshot,variant_attribute_snapshot,variant_value_snapshot,unit_cost_snapshot,vat_rate_snapshot,unit_price,quantity,subtotal)
  select v_order.id,(i->>'product_id')::uuid,(i->>'variant_id')::uuid,i->>'product_name',i->>'sku',i->>'variant_attribute',i->>'variant_value',
    (select pc.cost from public.product_costs pc where pc.product_id=(i->>'product_id')::uuid),(select p.vat_rate from public.products p where p.id=(i->>'product_id')::uuid),
    (i->>'unit_price')::numeric,(i->>'quantity')::integer,(i->>'unit_price')::numeric*(i->>'quantity')::integer from jsonb_array_elements(p_items) i;
  select coalesce(sum(oi.subtotal),0),count(*) into v_suma,v_items from public.order_items oi where oi.order_id=v_order.id;
  if v_items<>jsonb_array_length(p_items) or v_suma<>p_subtotal or v_suma<>p_total then raise exception 'create_order: la suma de los ítems no coincide con el subtotal y el total' using errcode='23514'; end if;
  return query select v_order.order_number,v_order.public_token,v_order.total,false;
end;
$$;

-- Firma nueva: fija el medio y reserva el intento en la misma transacción de creación.
-- La firma histórica de seis argumentos de create_order sigue creando transferencias.
create function public.create_order(
  p_client_request_id uuid,
  p_contact jsonb,
  p_billing jsonb,
  p_items jsonb,
  p_subtotal numeric,
  p_total numeric,
  p_payment_method text
)
returns table(order_number text, public_token uuid, total numeric, ya_existia boolean)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_customer_id uuid;
  v_order public.orders%rowtype;
  v_suma numeric;
  v_items integer;
  v_enabled boolean;
begin
  if p_payment_method is null or p_payment_method not in ('BANK_TRANSFER', 'MERCADO_PAGO') then
    raise exception 'create_order: medio de pago inválido' using errcode='22023';
  end if;
  if p_client_request_id is null then raise exception 'create_order: client_request_id es obligatorio' using errcode='22004'; end if;
  if p_contact is null or jsonb_typeof(p_contact)<>'object' then raise exception 'create_order: p_contact debe ser un objeto' using errcode='22023'; end if;
  if p_billing is not null and jsonb_typeof(p_billing)<>'object' then raise exception 'create_order: p_billing debe ser un objeto' using errcode='22023'; end if;
  if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'create_order: p_items debe ser una lista con al menos un ítem' using errcode='22023'; end if;

  select o.* into v_order from public.orders o where o.client_request_id=p_client_request_id for update;
  if found then
    if v_order.payment_method <> p_payment_method then raise exception 'create_order: la clave ya fue usada con otro medio de pago' using errcode='23505'; end if;
    return query select v_order.order_number,v_order.public_token,v_order.total,true;
    return;
  end if;

  select s.purchase_enabled into v_enabled from public.settings s where s.id=1 for update;
  if v_enabled is distinct from true then raise exception 'compra_pausada'; end if;
  insert into public.customers(first_name,last_name,email,phone,document_type,document_number,tax_condition,business_name)
    values(p_contact->>'first_name',p_contact->>'last_name',p_contact->>'email',p_contact->>'phone',p_billing->>'document_type',p_billing->>'document_number',p_billing->>'tax_condition',p_billing->>'business_name') on conflict(email) do nothing;
  select c.id into v_customer_id from public.customers c where c.email=p_contact->>'email';
  if v_customer_id is null then raise exception 'create_order: no se pudo resolver el cliente' using errcode='23502'; end if;
  insert into public.orders(client_request_id,customer_id,subtotal,total,contact_first_name,contact_last_name,contact_email,contact_phone,billing_document_type,billing_document_number,billing_tax_condition,billing_business_name,payment_method)
    values(p_client_request_id,v_customer_id,p_subtotal,p_total,p_contact->>'first_name',p_contact->>'last_name',p_contact->>'email',p_contact->>'phone',p_billing->>'document_type',p_billing->>'document_number',p_billing->>'tax_condition',p_billing->>'business_name',p_payment_method)
    on conflict(client_request_id) do nothing returning * into v_order;
  if not found then
    select o.* into v_order from public.orders o where o.client_request_id=p_client_request_id for update;
    if v_order.payment_method <> p_payment_method then raise exception 'create_order: la clave ya fue usada con otro medio de pago' using errcode='23505'; end if;
    return query select v_order.order_number,v_order.public_token,v_order.total,true;
    return;
  end if;
  insert into public.order_items(order_id,product_id,variant_id,product_name_snapshot,sku_snapshot,variant_attribute_snapshot,variant_value_snapshot,unit_cost_snapshot,vat_rate_snapshot,unit_price,quantity,subtotal)
  select v_order.id,(i->>'product_id')::uuid,(i->>'variant_id')::uuid,i->>'product_name',i->>'sku',i->>'variant_attribute',i->>'variant_value',
    (select pc.cost from public.product_costs pc where pc.product_id=(i->>'product_id')::uuid),(select p.vat_rate from public.products p where p.id=(i->>'product_id')::uuid),
    (i->>'unit_price')::numeric,(i->>'quantity')::integer,(i->>'unit_price')::numeric*(i->>'quantity')::integer from jsonb_array_elements(p_items) i;
  select coalesce(sum(oi.subtotal),0),count(*) into v_suma,v_items from public.order_items oi where oi.order_id=v_order.id;
  if v_items<>jsonb_array_length(p_items) or v_suma<>p_subtotal or v_suma<>p_total then raise exception 'create_order: la suma de los ítems no coincide con el subtotal y el total' using errcode='23514'; end if;

  if p_payment_method = 'MERCADO_PAGO' then
    insert into public.mp_payment_attempts(order_id,attempt_number,status)
      values(v_order.id,1,'creating');
  end if;
  return query select v_order.order_number,v_order.public_token,v_order.total,false;
end;
$$;

create function public.mp_reservar_intento(p_public_token uuid)
returns table (
  attempt_id uuid,
  order_number text,
  total numeric,
  status text,
  preference_id text,
  sandbox_init_point text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_attempt public.mp_payment_attempts%rowtype;
  v_next integer;
begin
  select o.* into v_order
    from public.orders o
    where o.public_token = p_public_token
    for update;
  if not found or v_order.status <> 'NEW' or v_order.payment_method <> 'MERCADO_PAGO' then
    return;
  end if;

  select a.* into v_attempt
    from public.mp_payment_attempts a
    where a.order_id = v_order.id and a.status in ('creating', 'pending', 'uncertain')
    order by a.attempt_number desc
    limit 1
    for update;
  if found then
    return query select v_attempt.id, v_order.order_number, v_order.total, v_attempt.status,
      v_attempt.preference_id, v_attempt.sandbox_init_point;
    return;
  end if;

  select coalesce(max(a.attempt_number), 0) + 1 into v_next
    from public.mp_payment_attempts a
    where a.order_id = v_order.id;
  insert into public.mp_payment_attempts (order_id, attempt_number, status)
    values (v_order.id, v_next, 'creating')
    returning * into v_attempt;
  return query select v_attempt.id, v_order.order_number, v_order.total, v_attempt.status,
    v_attempt.preference_id, v_attempt.sandbox_init_point;
end;
$$;

create function public.mp_guardar_preferencia(
  p_attempt_id uuid,
  p_preference_id text,
  p_sandbox_init_point text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.mp_payment_attempts
    set preference_id = p_preference_id,
        sandbox_init_point = p_sandbox_init_point,
        status = case when status in ('creating', 'uncertain') then 'pending' else status end,
        updated_at = now()
    where id = p_attempt_id;
  if not found then
    raise exception 'No se pudo guardar la preferencia de Mercado Pago' using errcode = 'P0001';
  end if;
end;
$$;

create function public.mp_marcar_intento_incierto(p_attempt_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.mp_payment_attempts
    set status = 'uncertain', updated_at = now()
    where id = p_attempt_id and status in ('creating', 'pending', 'uncertain')
$$;

create function public.mp_marcar_intento_fallido(p_attempt_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.mp_payment_attempts
    set status = 'failed', updated_at = now(), resolved_at = now()
    where id = p_attempt_id and status in ('creating', 'pending', 'uncertain')
$$;

create function public.mp_estado_publico(p_public_token uuid)
returns table (
  order_number text,
  total numeric,
  payment_method text,
  order_status text,
  payment_status text,
  can_retry boolean
)
language sql
security definer
set search_path = ''
as $$
  select o.order_number, o.total, o.payment_method, o.status,
    a.status,
    o.payment_method = 'MERCADO_PAGO' and o.status = 'NEW'
      and (a.status is null or a.status in ('creating', 'rejected', 'failed', 'uncertain', 'pending'))
  from public.orders o
  left join lateral (
    select p.status from public.mp_payment_attempts p
      where p.order_id = o.id order by p.attempt_number desc limit 1
  ) a on true
  where o.public_token = p_public_token
$$;

-- Se invoca manteniendo bloqueados pedido e intento, después del advisory lock del payment_id.
create function public.mp_reconciliar_incidencias_pago(p_payment_id text, p_order_id uuid, p_attempt_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event record;
  v_kind text;
begin
  for v_event in
    select e.event_key, e.topic, e.resource_id, e.provider_status
      from public.mp_webhook_events e
      where e.payment_reference = p_payment_id
        and e.topic in ('topic_claims_integration_wh', 'topic_chargebacks_wh')
        and e.outcome = 'unmatched'
      order by e.received_at, e.event_key
      for update
  loop
    v_kind := case when v_event.topic = 'topic_claims_integration_wh' then 'claim' else 'chargeback' end;
    insert into public.mp_payment_incidents (order_id, attempt_id, incident_key, kind, provider_reference, status)
      values (p_order_id, p_attempt_id, v_kind || ':' || p_payment_id || ':' || v_event.event_key, v_kind,
        v_event.resource_id, coalesce(v_event.provider_status, 'unknown'))
      on conflict (incident_key) do nothing;
    update public.mp_webhook_events
      set order_id = p_order_id, attempt_id = p_attempt_id, outcome = v_kind
      where event_key = v_event.event_key;
  end loop;
end;
$$;

create function public.mp_registrar_pago(
  p_event_key text,
  p_payment_id text,
  p_external_reference text,
  p_status text,
  p_amount numeric,
  p_currency text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.mp_payment_attempts%rowtype;
  v_order public.orders%rowtype;
  v_status text;
  v_incident_kind text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_payment_id, 0));
  insert into public.mp_webhook_events (event_key, topic, resource_id, payment_reference, provider_status, outcome)
    values (p_event_key, 'payment', p_payment_id, p_payment_id, p_status, 'received')
    on conflict (event_key) do update set outcome = 'received'
      where public.mp_webhook_events.outcome = 'unmatched';
  if not found then return; end if;

  if p_external_reference is null or p_external_reference !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    update public.mp_webhook_events set outcome = 'unmatched' where event_key = p_event_key;
    return;
  end if;
  select o.* into v_order from public.orders o
    join public.mp_payment_attempts a on a.order_id = o.id
    where a.id = p_external_reference::uuid for update of o;
  if not found then
    update public.mp_webhook_events set outcome = 'unmatched' where event_key = p_event_key;
    return;
  end if;
  select a.* into v_attempt from public.mp_payment_attempts a
    where a.id = p_external_reference::uuid for update;
  if not found then
    update public.mp_webhook_events set outcome = 'unmatched' where event_key = p_event_key;
    return;
  end if;
  update public.mp_webhook_events
    set order_id = v_order.id, attempt_id = v_attempt.id
    where event_key = p_event_key;

  if p_currency is distinct from 'ARS' then
    insert into public.mp_payment_incidents (order_id, attempt_id, incident_key, kind, provider_reference, status)
      values (v_order.id, v_attempt.id, p_event_key || ':currency', 'currency_mismatch', p_payment_id, coalesce(p_currency, 'missing'))
      on conflict (incident_key) do nothing;
    update public.mp_webhook_events set outcome = 'currency_mismatch' where event_key = p_event_key;
    return;
  end if;
  if p_amount is distinct from v_order.total then
    insert into public.mp_payment_incidents (order_id, attempt_id, incident_key, kind, provider_reference, status)
      values (v_order.id, v_attempt.id, p_event_key || ':amount', 'amount_mismatch', p_payment_id, coalesce(p_status, 'unknown'))
      on conflict (incident_key) do nothing;
    update public.mp_webhook_events set outcome = 'amount_mismatch' where event_key = p_event_key;
    return;
  end if;

  v_status := case p_status
    when 'approved' then 'approved'
    when 'rejected' then 'rejected'
    when 'cancelled' then 'rejected'
    when 'refunded' then 'refunded'
    when 'charged_back' then 'charged_back'
    when 'in_process' then 'pending'
    when 'pending' then 'pending'
    else null
  end;
  if v_status is null then
    update public.mp_webhook_events set outcome = 'unsupported_status' where event_key = p_event_key;
    return;
  end if;

  -- Un pago nuevo para la misma preferencia queda asociado como incidencia aunque su estado ya sea obsoleto.
  if v_attempt.payment_id is not null and v_attempt.payment_id <> p_payment_id then
    insert into public.mp_payment_incidents (order_id, attempt_id, incident_key, kind, provider_reference, status)
      values (v_order.id, v_attempt.id, 'additional_payment:' || p_payment_id, 'late_approval', p_payment_id, 'additional_payment')
      on conflict (incident_key) do nothing;
    perform public.mp_reconciliar_incidencias_pago(p_payment_id, v_order.id, v_attempt.id);
    update public.mp_webhook_events set outcome = 'additional_payment' where event_key = p_event_key;
    return;
  end if;

  if v_attempt.status in ('approved', 'refunded', 'charged_back') and v_status in ('pending', 'rejected')
     or v_attempt.status in ('refunded', 'charged_back') and v_status = 'approved'
     or v_attempt.status = 'charged_back' and v_status = 'refunded' then
    update public.mp_webhook_events set outcome = 'stale_status' where event_key = p_event_key;
    return;
  end if;
  if v_attempt.status = 'rejected' and v_status = 'pending' then
    update public.mp_webhook_events set outcome = 'stale_status' where event_key = p_event_key;
    return;
  end if;

  update public.mp_payment_attempts
    set payment_id = coalesce(payment_id, p_payment_id), status = v_status, updated_at = now(),
        resolved_at = case when v_status in ('approved', 'rejected', 'refunded', 'charged_back') then now() else null end
    where id = v_attempt.id;
  perform public.mp_reconciliar_incidencias_pago(p_payment_id, v_order.id, v_attempt.id);

  if v_status = 'approved' then
    if v_order.status = 'NEW' and v_order.payment_method = 'MERCADO_PAGO' then
      update public.orders
        set status = 'CONFIRMED', payment_confirmed_at = coalesce(payment_confirmed_at, now()), updated_at = now()
        where id = v_order.id and status = 'NEW';
      update public.mp_webhook_events set outcome = 'confirmed' where event_key = p_event_key;
    else
      insert into public.mp_payment_incidents (order_id, attempt_id, incident_key, kind, provider_reference, status)
        values (v_order.id, v_attempt.id, 'late_approval:' || p_payment_id, 'late_approval', p_payment_id, v_order.status)
        on conflict (incident_key) do nothing;
      update public.mp_webhook_events set outcome = 'late_approval' where event_key = p_event_key;
    end if;
  elsif v_status in ('refunded', 'charged_back') then
    v_incident_kind := case when v_status = 'refunded' then 'refund' else 'chargeback' end;
    insert into public.mp_payment_incidents (order_id, attempt_id, incident_key, kind, provider_reference, status)
      values (v_order.id, v_attempt.id, v_incident_kind || ':' || p_payment_id, v_incident_kind, p_payment_id, coalesce(p_status, 'unknown'))
      on conflict (incident_key) do nothing;
    update public.mp_webhook_events set outcome = v_incident_kind where event_key = p_event_key;
  else
    update public.mp_webhook_events set outcome = v_status where event_key = p_event_key;
  end if;
end;
$$;

create function public.mp_registrar_incidencia(
  p_event_key text,
  p_topic text,
  p_incident_id text,
  p_payment_id text,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.mp_payment_attempts%rowtype;
  v_order public.orders%rowtype;
  v_attempt_id uuid;
  v_order_id uuid;
  v_kind text;
begin
  if p_topic not in ('topic_claims_integration_wh', 'topic_chargebacks_wh') then
    raise exception 'Tópico de incidencia no válido' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_payment_id, 0));
  insert into public.mp_webhook_events (event_key, topic, resource_id, payment_reference, provider_status, outcome)
    values (p_event_key, p_topic, p_incident_id, p_payment_id, p_status, 'received')
    on conflict (event_key) do update set outcome = 'received',
      payment_reference = excluded.payment_reference, provider_status = excluded.provider_status
      where public.mp_webhook_events.outcome = 'unmatched';
  if not found then return; end if;

  select a.id, a.order_id into v_attempt_id, v_order_id
    from public.mp_payment_attempts a
    where a.payment_id = p_payment_id
       or exists (
         select 1 from public.mp_payment_incidents i
           where i.attempt_id = a.id and i.provider_reference = p_payment_id
             and i.status = 'additional_payment'
       )
    order by (a.payment_id = p_payment_id) desc
    limit 1;
  if not found then
    update public.mp_webhook_events set outcome = 'unmatched' where event_key = p_event_key;
    return;
  end if;
  select o.* into v_order from public.orders o where o.id = v_order_id for update of o;
  if not found then
    update public.mp_webhook_events set outcome = 'unmatched' where event_key = p_event_key;
    return;
  end if;
  select a.* into v_attempt from public.mp_payment_attempts a where a.id = v_attempt_id and a.order_id = v_order.id for update;
  if not found then
    update public.mp_webhook_events set outcome = 'unmatched' where event_key = p_event_key;
    return;
  end if;
  update public.mp_webhook_events
    set order_id = v_order.id, attempt_id = v_attempt.id
    where event_key = p_event_key;
  v_kind := case when p_topic = 'topic_claims_integration_wh' then 'claim' else 'chargeback' end;
  insert into public.mp_payment_incidents (order_id, attempt_id, incident_key, kind, provider_reference, status)
    values (v_order.id, v_attempt.id, v_kind || ':' || p_payment_id, v_kind, p_incident_id, coalesce(p_status, 'unknown'))
    on conflict (incident_key) do nothing;
  update public.mp_webhook_events set outcome = v_kind where event_key = p_event_key;
end;
$$;

revoke all on function public.mp_reservar_intento(uuid) from public, anon, authenticated;
revoke all on function public.create_order(uuid,jsonb,jsonb,jsonb,numeric,numeric,text) from public, anon, authenticated;
revoke all on function public.mp_agregar_historial_confirmacion() from public, anon, authenticated;
revoke all on function public.mp_versionar_confirmacion() from public, anon, authenticated;
revoke all on function public.mp_cliente_tiene_pago_abierto(text) from public, anon, authenticated;
revoke all on function public.mp_bloquear_pedido_con_otro_pago_abierto() from public, anon, authenticated;
revoke all on function public.mp_guardar_preferencia(uuid, text, text) from public, anon, authenticated;
revoke all on function public.mp_marcar_intento_incierto(uuid) from public, anon, authenticated;
revoke all on function public.mp_marcar_intento_fallido(uuid) from public, anon, authenticated;
revoke all on function public.mp_estado_publico(uuid) from public, anon, authenticated;
revoke all on function public.mp_reconciliar_incidencias_pago(text, uuid, uuid) from public, anon, authenticated;
revoke all on function public.mp_registrar_pago(text, text, text, text, numeric, text) from public, anon, authenticated;
revoke all on function public.mp_registrar_incidencia(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.mp_reservar_intento(uuid) to service_role;
grant execute on function public.create_order(uuid,jsonb,jsonb,jsonb,numeric,numeric,text) to service_role;
grant execute on function public.mp_cliente_tiene_pago_abierto(text) to service_role;
grant execute on function public.mp_guardar_preferencia(uuid, text, text) to service_role;
grant execute on function public.mp_marcar_intento_incierto(uuid) to service_role;
grant execute on function public.mp_marcar_intento_fallido(uuid) to service_role;
grant execute on function public.mp_estado_publico(uuid) to service_role;
grant execute on function public.mp_reconciliar_incidencias_pago(text, uuid, uuid) to service_role;
grant execute on function public.mp_registrar_pago(text, text, text, text, numeric, text) to service_role;
grant execute on function public.mp_registrar_incidencia(text, text, text, text, text) to service_role;

commit;
