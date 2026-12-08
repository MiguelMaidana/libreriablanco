begin;

alter table public.orders drop constraint if exists orders_payment_method_valido;
alter table public.orders
  add constraint orders_payment_method_valido
  check (payment_method in ('BANK_TRANSFER', 'MERCADO_PAGO'));

alter table public.orders drop constraint if exists orders_status_valido;
alter table public.orders
  add constraint orders_status_valido
  check (status in ('NEW', 'CONFIRMED', 'COMPLETED', 'CANCELLED'));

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
  kind text not null check (kind in ('late_approval', 'refund', 'chargeback', 'amount_mismatch', 'currency_mismatch')),
  provider_reference text not null,
  status text not null,
  created_at timestamptz not null default now()
);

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
      and o.status = 'NEW'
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
      and o.status = 'NEW'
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
  if not found or v_order.status <> 'NEW' then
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
  update public.orders set payment_method = 'MERCADO_PAGO', updated_at = now() where id = v_order.id;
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
        status = 'pending',
        updated_at = now()
    where id = p_attempt_id and status in ('creating', 'uncertain', 'pending');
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
    o.status = 'NEW' and (a.status is null or a.status in ('rejected', 'failed'))
  from public.orders o
  left join lateral (
    select p.status from public.mp_payment_attempts p
      where p.order_id = o.id order by p.attempt_number desc limit 1
  ) a on true
  where o.public_token = p_public_token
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
  insert into public.mp_webhook_events (event_key, topic, resource_id, outcome)
    values (p_event_key, 'payment', p_payment_id, 'received')
    on conflict (event_key) do nothing;
  if not found then return; end if;

  if p_external_reference is null or p_external_reference !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    update public.mp_webhook_events set outcome = 'unmatched' where event_key = p_event_key;
    return;
  end if;
  select a.* into v_attempt from public.mp_payment_attempts a
    where a.id = p_external_reference::uuid for update;
  if not found then
    update public.mp_webhook_events set outcome = 'unmatched' where event_key = p_event_key;
    return;
  end if;
  select o.* into v_order from public.orders o where o.id = v_attempt.order_id for update;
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

  if v_attempt.status in ('approved', 'refunded', 'charged_back') and v_status in ('pending', 'rejected') then
    update public.mp_webhook_events set outcome = 'stale_status' where event_key = p_event_key;
    return;
  end if;
  if v_attempt.status = 'rejected' and v_status = 'pending' then
    update public.mp_webhook_events set outcome = 'stale_status' where event_key = p_event_key;
    return;
  end if;

  update public.mp_payment_attempts
    set payment_id = p_payment_id, status = v_status, updated_at = now(),
        resolved_at = case when v_status in ('approved', 'rejected', 'refunded', 'charged_back') then now() else null end
    where id = v_attempt.id;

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
  v_kind text;
begin
  if p_topic not in ('topic_claims_integration_wh', 'topic_chargebacks_wh') then
    raise exception 'Tópico de incidencia no válido' using errcode = '22023';
  end if;
  insert into public.mp_webhook_events (event_key, topic, resource_id, outcome)
    values (p_event_key, p_topic, p_incident_id, 'received')
    on conflict (event_key) do nothing;
  if not found then return; end if;

  select a.* into v_attempt from public.mp_payment_attempts a
    where a.payment_id = p_payment_id for update;
  if not found then
    update public.mp_webhook_events set outcome = 'unmatched' where event_key = p_event_key;
    return;
  end if;
  select o.* into v_order from public.orders o where o.id = v_attempt.order_id for update;
  update public.mp_webhook_events
    set order_id = v_order.id, attempt_id = v_attempt.id
    where event_key = p_event_key;
  v_kind := case when p_topic = 'topic_claims_integration_wh' then 'refund' else 'chargeback' end;
  insert into public.mp_payment_incidents (order_id, attempt_id, incident_key, kind, provider_reference, status)
    values (v_order.id, v_attempt.id, v_kind || ':' || p_payment_id, v_kind, p_incident_id, coalesce(p_status, 'unknown'))
    on conflict (incident_key) do nothing;
  update public.mp_webhook_events set outcome = v_kind where event_key = p_event_key;
end;
$$;

revoke all on function public.mp_reservar_intento(uuid) from public, anon, authenticated;
revoke all on function public.mp_cliente_tiene_pago_abierto(text) from public, anon, authenticated;
revoke all on function public.mp_bloquear_pedido_con_otro_pago_abierto() from public, anon, authenticated;
revoke all on function public.mp_guardar_preferencia(uuid, text, text) from public, anon, authenticated;
revoke all on function public.mp_marcar_intento_incierto(uuid) from public, anon, authenticated;
revoke all on function public.mp_marcar_intento_fallido(uuid) from public, anon, authenticated;
revoke all on function public.mp_estado_publico(uuid) from public, anon, authenticated;
revoke all on function public.mp_registrar_pago(text, text, text, text, numeric, text) from public, anon, authenticated;
revoke all on function public.mp_registrar_incidencia(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.mp_reservar_intento(uuid) to service_role;
grant execute on function public.mp_cliente_tiene_pago_abierto(text) to service_role;
grant execute on function public.mp_guardar_preferencia(uuid, text, text) to service_role;
grant execute on function public.mp_marcar_intento_incierto(uuid) to service_role;
grant execute on function public.mp_marcar_intento_fallido(uuid) to service_role;
grant execute on function public.mp_estado_publico(uuid) to service_role;
grant execute on function public.mp_registrar_pago(text, text, text, text, numeric, text) to service_role;
grant execute on function public.mp_registrar_incidencia(text, text, text, text, text) to service_role;

commit;
