alter table public.mp_payment_incidents
  drop constraint mp_payment_incidents_kind_check,
  add constraint mp_payment_incidents_kind_check
    check (kind in ('late_approval', 'refund', 'chargeback', 'claim', 'amount_mismatch', 'currency_mismatch', 'live_payment'));

create function public.mp_registrar_pago_real(
  p_payment_id text,
  p_external_reference text,
  p_status text
)
returns void
language sql
security invoker
set search_path = ''
as $$
  with intento as (
    select id, order_id
    from public.mp_payment_attempts
    where id = case
      when p_external_reference ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then p_external_reference::uuid
    end
  ), evento as (
    insert into public.mp_webhook_events (
      event_key, topic, resource_id, payment_reference, provider_status, order_id, attempt_id, outcome
    )
    select 'live_payment:' || p_payment_id, 'payment', p_payment_id, p_payment_id, p_status,
      intento.order_id, intento.id,
      case when intento.id is null then 'live_payment_unmatched' else 'live_payment' end
    from (select 1) as recepcion
    left join intento on true
    on conflict (event_key) do update
      set order_id = excluded.order_id, attempt_id = excluded.attempt_id, outcome = excluded.outcome
      where public.mp_webhook_events.outcome = 'live_payment_unmatched' and excluded.attempt_id is not null
    returning event_key, order_id, attempt_id
  )
  insert into public.mp_payment_incidents (order_id, attempt_id, incident_key, kind, provider_reference, status)
  select order_id, attempt_id, event_key, 'live_payment', p_payment_id, coalesce(p_status, 'unknown')
  from evento
  where attempt_id is not null
  on conflict (incident_key) do nothing;
$$;

revoke all on function public.mp_registrar_pago_real(text, text, text) from public, anon, authenticated;
grant execute on function public.mp_registrar_pago_real(text, text, text) to service_role;
