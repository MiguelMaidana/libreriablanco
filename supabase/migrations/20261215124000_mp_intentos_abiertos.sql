alter table public.mp_payment_incidents
  drop constraint mp_payment_incidents_kind_check,
  add constraint mp_payment_incidents_kind_check check (kind in
    ('late_approval', 'refund', 'chargeback', 'claim', 'amount_mismatch', 'currency_mismatch', 'live_payment', 'cancelled_pending'));

-- Cambia el resultado de la RPC para permitir conciliar cancelados sin esperar el plazo.
drop function public.mp_pagos_abiertos_por_email(text);
create function public.mp_pagos_abiertos_por_email(p_email text)
returns table (
  id uuid, order_number text, public_token uuid, status text, created_at timestamptz,
  updated_at timestamptz, payment_id text, cancelled boolean
)
language sql volatile security invoker set search_path = ''
as $$
  with abiertos as (
    select a.id, a.order_id, o.order_number, o.public_token, a.status, a.created_at, a.updated_at,
           a.payment_id, o.status as order_status
    from public.orders o join public.mp_payment_attempts a on a.order_id = o.id
    where o.contact_email = lower(btrim(p_email)) and o.payment_method = 'MERCADO_PAGO'
      and (a.status in ('creating', 'pending', 'uncertain')
        or (o.status = 'CANCELLED' and a.status = 'approved'))
  ), avisos as (
    -- Incluye pagos ya asociados antes de cancelar, aunque el webhook esté deduplicado.
    insert into public.mp_payment_incidents (order_id, attempt_id, incident_key, kind, provider_reference, status)
    select a.order_id, a.id, k.kind || ':' || a.payment_id, k.kind, a.payment_id, a.status
    from abiertos a
    cross join lateral (select case when a.status = 'approved' then 'late_approval' else 'cancelled_pending' end as kind) k
    where a.order_status = 'CANCELLED' and a.payment_id is not null and a.status in ('pending', 'approved')
    on conflict (incident_key) do nothing
  )
  select a.id, a.order_number, a.public_token, a.status, a.created_at, a.updated_at,
         a.payment_id, a.order_status = 'CANCELLED'
  from abiertos a
  order by (a.order_status = 'NEW') desc, a.created_at desc, a.id desc;
$$;

create or replace function public.mp_vencer_intento_sin_pago(p_attempt_id uuid, p_updated_at timestamptz)
returns void
language sql security invoker set search_path = ''
as $$
  update public.mp_payment_attempts a
  set status = 'failed', updated_at = now(), resolved_at = now()
  from public.orders o
  where a.id = p_attempt_id and o.id = a.order_id and o.payment_method = 'MERCADO_PAGO'
    and a.status in ('creating', 'pending', 'uncertain') and a.payment_id is null
    and (o.status = 'CANCELLED' or a.created_at <= now() - interval '30 minutes')
    and a.updated_at = p_updated_at;
$$;

revoke all on function public.mp_pagos_abiertos_por_email(text) from public, anon, authenticated;
revoke all on function public.mp_vencer_intento_sin_pago(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.mp_pagos_abiertos_por_email(text) to service_role;
grant execute on function public.mp_vencer_intento_sin_pago(uuid, timestamptz) to service_role;
