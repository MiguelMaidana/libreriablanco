begin;

create or replace function public.mp_registrar_pago(p_event_key text,p_payment_id text,p_external_reference text,p_status text,p_amount numeric,p_currency text,p_status_detail text,p_refunded_amount numeric)
returns void language plpgsql security definer set search_path = '' as $$
declare v_attempt public.mp_payment_attempts%rowtype; v_order public.orders%rowtype; v_status text; v_incident_kind text; v_is_main boolean;
  v_replay boolean;
  v_replace boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_payment_id,0));
  insert into public.mp_webhook_events(event_key,topic,resource_id,payment_reference,provider_status,outcome)
    values(p_event_key,'payment',p_payment_id,p_payment_id,p_status,'received') on conflict(event_key) do update set outcome='received' where public.mp_webhook_events.outcome='unmatched';
  -- Solo reconsiderar adicionales del mismo pago e intento, con evidencia actual de la API.
  v_replay := not found;
  if v_replay and not exists (
    select 1 from public.mp_webhook_events e
    where e.event_key=p_event_key and e.outcome='additional_payment'
      and e.topic='payment' and e.payment_reference=p_payment_id
      and e.provider_status=p_status and e.attempt_id::text=lower(p_external_reference)
  ) then return; end if;
  if p_external_reference is null or p_external_reference !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then update public.mp_webhook_events set outcome='unmatched' where event_key=p_event_key; return; end if;
  select o.* into v_order from public.orders o join public.mp_payment_attempts a on a.order_id=o.id where a.id=p_external_reference::uuid for update of o;
  if not found then update public.mp_webhook_events set outcome='unmatched' where event_key=p_event_key; return; end if;
  select a.* into v_attempt from public.mp_payment_attempts a where a.id=p_external_reference::uuid for update;
  if not found then update public.mp_webhook_events set outcome='unmatched' where event_key=p_event_key; return; end if;
  -- Decidir bajo los bloqueos del pedido y del intento, incluso ante reentregas.
  v_replace := v_attempt.payment_id is distinct from p_payment_id
    and v_attempt.status in ('rejected','failed')
    and p_status in ('approved','pending','in_process');
  if v_replay and (v_replace is not true or p_currency is distinct from 'ARS'
      or p_amount is distinct from v_order.total) then return; end if;

  update public.mp_webhook_events set order_id=v_order.id,attempt_id=v_attempt.id where event_key=p_event_key;
  if p_currency is distinct from 'ARS' then
    insert into public.mp_payment_incidents(order_id,attempt_id,incident_key,kind,provider_reference,status,incident_amount,incident_currency)
      values(v_order.id,v_attempt.id,p_event_key||':currency','currency_mismatch',p_payment_id,coalesce(p_currency,'missing'),p_amount,p_currency) on conflict(incident_key) do nothing;
    update public.mp_webhook_events set outcome='currency_mismatch' where event_key=p_event_key; return;
  end if;
  if p_amount is distinct from v_order.total then
    insert into public.mp_payment_incidents(order_id,attempt_id,incident_key,kind,provider_reference,status,incident_amount,incident_currency)
      values(v_order.id,v_attempt.id,p_event_key||':amount','amount_mismatch',p_payment_id,coalesce(p_status,'unknown'),p_amount,p_currency) on conflict(incident_key) do nothing;
    update public.mp_webhook_events set outcome='amount_mismatch' where event_key=p_event_key; return;
  end if;
  v_status:=case p_status when 'approved' then 'approved' when 'rejected' then 'rejected' when 'cancelled' then 'rejected' when 'refunded' then 'refunded' when 'charged_back' then 'charged_back' when 'in_process' then 'pending' when 'pending' then 'pending' else null end;
  if v_status is null then update public.mp_webhook_events set outcome='unsupported_status' where event_key=p_event_key; return; end if;
  -- El pedido ya está bloqueado. Solo un intento sin cobro puede ceder el lugar.
  if v_replace and v_status='pending' then
    perform 1 from public.mp_payment_attempts
      where order_id=v_order.id and id<>v_attempt.id
        and status in ('creating','pending','uncertain') for update;
    if found then
      update public.mp_payment_attempts set status='failed',updated_at=now(),resolved_at=now()
        where order_id=v_order.id and id<>v_attempt.id and payment_id is null
          and status in ('creating','pending','uncertain');
      if not found then
        -- Ambos pagos quedan visibles. Una aprobación posterior se procesa normalmente.
        insert into public.mp_payment_incidents(order_id,attempt_id,incident_key,kind,provider_reference,status,incident_amount,incident_currency)
          values(v_order.id,v_attempt.id,'additional_payment:'||p_payment_id,'additional_payment',p_payment_id,'additional_payment',p_amount,p_currency)
          on conflict(incident_key) do nothing;
        perform public.mp_reconciliar_incidencias_pago(p_payment_id,v_order.id,v_attempt.id);
        update public.mp_webhook_events set outcome='additional_payment' where event_key=p_event_key;
        return;
      end if;
    end if;
  end if;
  if v_replace then
    update public.mp_payment_incidents set status='resolved'
      where attempt_id=v_attempt.id and incident_key='additional_payment:'||p_payment_id
        and provider_reference=p_payment_id and status='additional_payment';
  elsif v_attempt.payment_id is not null and v_attempt.payment_id<>p_payment_id then
    if v_attempt.status in ('rejected','failed') then
      -- Otro rechazo no implica un cobro. Una reversión ajena se conserva sin cerrar devoluciones.
      if v_status in ('refunded','charged_back') then
        v_incident_kind := case when v_status='refunded' then 'refund' else 'chargeback' end;
        insert into public.mp_payment_incidents(order_id,attempt_id,incident_key,kind,provider_reference,status,incident_amount,incident_currency)
          values(v_order.id,v_attempt.id,v_incident_kind||':'||p_payment_id,v_incident_kind,p_payment_id,coalesce(p_status_detail,p_status),p_refunded_amount,p_currency)
          on conflict(incident_key) do update set incident_amount=excluded.incident_amount,incident_currency=excluded.incident_currency,status=excluded.status;
      end if;
      update public.mp_webhook_events set outcome=coalesce(v_incident_kind,v_status) where event_key=p_event_key;
      return;
    end if;
    insert into public.mp_payment_incidents(order_id,attempt_id,incident_key,kind,provider_reference,status,incident_amount,incident_currency)
      values(v_order.id,v_attempt.id,'additional_payment:'||p_payment_id,'additional_payment',p_payment_id,'additional_payment',p_amount,p_currency) on conflict(incident_key) do nothing;
    perform public.mp_reconciliar_incidencias_pago(p_payment_id,v_order.id,v_attempt.id);
    update public.mp_webhook_events set outcome='additional_payment' where event_key=p_event_key; return;
  end if;
  if (v_attempt.status in ('approved','refunded','charged_back') and v_status in ('pending','rejected')) or
     (v_attempt.status in ('refunded','charged_back') and v_status='approved') or (v_attempt.status='charged_back' and v_status='refunded') or
     (v_attempt.status='rejected' and v_status='pending' and not v_replace) then update public.mp_webhook_events set outcome='stale_status' where event_key=p_event_key; return; end if;
  update public.mp_payment_attempts set payment_id=p_payment_id,status=v_status,updated_at=now(),resolved_at=case when v_status in ('approved','rejected','refunded','charged_back') then now() else null end where id=v_attempt.id;
  perform public.mp_reconciliar_incidencias_pago(p_payment_id,v_order.id,v_attempt.id);
  select exists(select 1 from public.order_status_history h where h.order_id=v_order.id and h.from_status='NEW' and h.to_status='CONFIRMED' and h.origin='MERCADO_PAGO' and h.provider_reference=p_payment_id) into v_is_main;
  if v_is_main and v_status<>'refunded' and p_refunded_amount is not null and p_refunded_amount>0 then
    insert into public.mp_payment_incidents(order_id,attempt_id,incident_key,kind,provider_reference,status,incident_amount,incident_currency)
      values(v_order.id,v_attempt.id,'refund_shortfall:'||p_payment_id||':'||p_refunded_amount,'refund_shortfall',p_payment_id,'partial_refund',p_refunded_amount,p_currency) on conflict(incident_key) do nothing;
  end if;
  if v_status='approved' then
    if v_order.status='NEW' and v_order.payment_method='MERCADO_PAGO' then
      update public.orders set status='CONFIRMED',payment_confirmed_at=coalesce(payment_confirmed_at,now()),updated_at=now() where id=v_order.id and status='NEW';
      update public.mp_webhook_events set outcome='confirmed' where event_key=p_event_key;
    else
      insert into public.mp_payment_incidents(order_id,attempt_id,incident_key,kind,provider_reference,status,incident_amount,incident_currency)
        values(v_order.id,v_attempt.id,'late_approval:'||p_payment_id,'late_approval',p_payment_id,v_order.status,p_amount,p_currency) on conflict(incident_key) do nothing;
      update public.mp_webhook_events set outcome='late_approval' where event_key=p_event_key;
    end if;
  elsif v_status in ('refunded','charged_back') then
    v_incident_kind:=case when v_status='refunded' then 'refund' else 'chargeback' end;
    insert into public.mp_payment_incidents(order_id,attempt_id,incident_key,kind,provider_reference,status,incident_amount,incident_currency)
      values(v_order.id,v_attempt.id,v_incident_kind||':'||p_payment_id,v_incident_kind,p_payment_id,coalesce(p_status_detail,p_status),p_refunded_amount,p_currency)
      on conflict(incident_key) do update set incident_amount=excluded.incident_amount,incident_currency=excluded.incident_currency,status=excluded.status;
    update public.mp_webhook_events set outcome=v_incident_kind where event_key=p_event_key;
    if v_is_main and v_status='refunded' then perform public.order_refund_mp_close(v_order.id,v_attempt.id,p_payment_id,p_refunded_amount,p_currency,p_payment_id); end if;
  else update public.mp_webhook_events set outcome=v_status where event_key=p_event_key;
  end if;
end; $$;

-- Misma prioridad que intentoEfectivoMercadoPago en el resumen administrativo.
create or replace function public.mp_estado_publico(p_public_token uuid)
returns table (
  order_number text, total numeric, payment_method text, order_status text,
  payment_status text, can_retry boolean
)
language sql security definer set search_path = '' as $$
  select o.order_number, o.total, o.payment_method, o.status, a.status,
    o.payment_method = 'MERCADO_PAGO' and o.status = 'NEW'
      and (a.status is null or a.status in ('creating', 'rejected', 'failed', 'uncertain', 'pending'))
  from public.orders o
  left join lateral (
    select p.status from public.mp_payment_attempts p
    where p.order_id = o.id
    order by case
      when p.payment_id is not null and p.status in ('approved','refunded','charged_back') then 2
      when p.status in ('pending','uncertain','creating') then 1
      else 0
    end desc, p.attempt_number desc
    limit 1
  ) a on true
  where o.public_token = p_public_token
$$;

commit;
