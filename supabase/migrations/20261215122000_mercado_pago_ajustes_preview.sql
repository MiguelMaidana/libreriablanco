create function public.mp_pagos_abiertos_por_email(p_email text)
returns table (
  id uuid,
  order_number text,
  public_token uuid,
  status text,
  created_at timestamptz,
  updated_at timestamptz,
  payment_id text
)
language sql stable security invoker set search_path = ''
as $$
  select a.id, o.order_number, o.public_token, a.status, a.created_at, a.updated_at, a.payment_id
  from public.orders o
  join public.mp_payment_attempts a on a.order_id = o.id
  where o.contact_email = lower(btrim(p_email))
    and o.payment_method = 'MERCADO_PAGO'
    and a.status in ('creating', 'pending', 'uncertain')
  order by (o.status = 'NEW') desc, a.created_at desc, a.id desc;
$$;

create function public.mp_vencer_intento_sin_pago(p_attempt_id uuid, p_updated_at timestamptz)
returns void
language sql security invoker set search_path = ''
as $$
  update public.mp_payment_attempts
  set status = 'failed', updated_at = now(), resolved_at = now()
  where id = p_attempt_id
    and status in ('creating', 'pending')
    and payment_id is null
    and created_at <= now() - interval '30 minutes'
    and updated_at = p_updated_at;
$$;

revoke all on function public.mp_pagos_abiertos_por_email(text) from public, anon, authenticated;
revoke all on function public.mp_vencer_intento_sin_pago(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.mp_pagos_abiertos_por_email(text) to service_role;
grant execute on function public.mp_vencer_intento_sin_pago(uuid, timestamptz) to service_role;
