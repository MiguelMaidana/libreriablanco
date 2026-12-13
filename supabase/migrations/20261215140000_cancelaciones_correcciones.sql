begin;

-- Preserve the server-only admin RPC contract and the manual-payment guard from the prior order migration.
alter function public.admin_cancel_order(uuid,uuid,integer,text,text,boolean,uuid,jsonb) security invoker;
alter function public.admin_cancel_order(uuid,uuid,integer,text,text,boolean,uuid,jsonb) set search_path = '';
alter function public.admin_refund_complete(uuid,uuid,text) security invoker;
alter function public.admin_refund_complete(uuid,uuid,text) set search_path = '';

create or replace function public.admin_order_transition(p_actor uuid,p_order uuid,p_version integer,p_to text,p_reason text default null)
returns integer language plpgsql security invoker set search_path = '' as $$
declare v_order public.orders; v_permission text;
begin
  v_permission:=case when p_to='CANCELLED' then 'DELETE' else 'EDIT' end;
  perform public.admin_require_actor(p_actor,'ORDERS',v_permission);
  select * into v_order from public.orders where id=p_order for update;
  if not found then raise exception 'admin_no_encontrado'; end if;
  if v_order.version<>p_version then raise exception 'admin_conflicto'; end if;
  if p_to='CONFIRMED' and v_order.payment_method<>'BANK_TRANSFER' then raise exception 'pedido_confirmacion_manual_no_permitida'; end if;
  if not ((v_order.status='NEW' and p_to in ('CONFIRMED','CANCELLED')) or (v_order.status='CONFIRMED' and p_to in ('COMPLETED','CANCELLED'))) then raise exception 'pedido_transicion_invalida'; end if;
  if p_to='CANCELLED' then
    if p_reason is null or char_length(btrim(p_reason)) not between 1 and 1000 then raise exception 'pedido_motivo_requerido'; end if;
    perform 1 from public.arca_invoices i where i.order_id=p_order for update;
    if exists(select 1 from public.arca_invoices i where i.order_id=p_order and i.status in ('reserved','uncertain','requires_review','authorized')) or
       exists(select 1 from public.arca_invoice_attempts a join public.arca_invoices i on i.id=a.invoice_id where i.order_id=p_order and a.status in ('reserved','uncertain','requires_review')) then raise exception 'pedido_bloqueado_por_factura'; end if;
    if v_order.payment_method='MERCADO_PAGO' then raise exception 'pedido_requiere_conciliacion'; end if;
    if v_order.payment_confirmed_at is not null then raise exception 'pedido_requiere_devolucion'; end if;
  end if;
  update public.orders set status=p_to,payment_confirmed_at=case when p_to='CONFIRMED' then now() else payment_confirmed_at end,
    completed_at=case when p_to='COMPLETED' then now() else completed_at end,cancellation_reason=case when p_to='CANCELLED' then btrim(p_reason) else cancellation_reason end,version=version+1,updated_at=now() where id=p_order;
  insert into public.order_status_history(order_id,from_status,to_status,actor_id,reason) values(p_order,v_order.status,p_to,p_actor,case when p_to='CANCELLED' then btrim(p_reason) else null end);
  perform public.admin_write_audit(p_actor,'ORDER_STATUS_CHANGE','ORDER',p_order,
    jsonb_build_object('status',v_order.status,'fields',jsonb_build_array('status')),
    jsonb_build_object('status',p_to,'fields',jsonb_build_array('status')));
  return p_version+1;
end; $$;

-- Keep the updated evidence parameters while restoring late-approval incidents from the original MP flow.
create or replace function public.mp_registrar_pago(p_event_key text,p_payment_id text,p_external_reference text,p_status text,p_amount numeric,p_currency text,p_status_detail text,p_refunded_amount numeric)
returns void language plpgsql security definer set search_path = '' as $$
declare v_attempt public.mp_payment_attempts%rowtype; v_order public.orders%rowtype; v_status text; v_incident_kind text; v_is_main boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_payment_id,0));
  insert into public.mp_webhook_events(event_key,topic,resource_id,payment_reference,provider_status,outcome)
    values(p_event_key,'payment',p_payment_id,p_payment_id,p_status,'received') on conflict(event_key) do update set outcome='received' where public.mp_webhook_events.outcome='unmatched';
  if not found then return; end if;
  if p_external_reference is null or p_external_reference !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then update public.mp_webhook_events set outcome='unmatched' where event_key=p_event_key; return; end if;
  select o.* into v_order from public.orders o join public.mp_payment_attempts a on a.order_id=o.id where a.id=p_external_reference::uuid for update of o;
  if not found then update public.mp_webhook_events set outcome='unmatched' where event_key=p_event_key; return; end if;
  select a.* into v_attempt from public.mp_payment_attempts a where a.id=p_external_reference::uuid for update;
  if not found then update public.mp_webhook_events set outcome='unmatched' where event_key=p_event_key; return; end if;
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
  if v_attempt.payment_id is not null and v_attempt.payment_id<>p_payment_id then
    insert into public.mp_payment_incidents(order_id,attempt_id,incident_key,kind,provider_reference,status,incident_amount,incident_currency)
      values(v_order.id,v_attempt.id,'additional_payment:'||p_payment_id,'additional_payment',p_payment_id,'additional_payment',p_amount,p_currency) on conflict(incident_key) do nothing;
    perform public.mp_reconciliar_incidencias_pago(p_payment_id,v_order.id,v_attempt.id);
    update public.mp_webhook_events set outcome='additional_payment' where event_key=p_event_key; return;
  end if;
  if (v_attempt.status in ('approved','refunded','charged_back') and v_status in ('pending','rejected')) or
     (v_attempt.status in ('refunded','charged_back') and v_status='approved') or (v_attempt.status='charged_back' and v_status='refunded') or
     (v_attempt.status='rejected' and v_status='pending') then update public.mp_webhook_events set outcome='stale_status' where event_key=p_event_key; return; end if;
  update public.mp_payment_attempts set payment_id=coalesce(payment_id,p_payment_id),status=v_status,updated_at=now(),resolved_at=case when v_status in ('approved','rejected','refunded','charged_back') then now() else null end where id=v_attempt.id;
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

-- Keep the order row lock explicit before locking the payment attempt, as required by the shared order-level protocol.
create or replace function public.mp_registrar_incidencia(p_event_key text,p_topic text,p_incident_id text,p_payment_id text,p_status text,p_incident_amount numeric,p_currency text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_attempt public.mp_payment_attempts%rowtype; v_order public.orders%rowtype; v_attempt_id uuid; v_order_id uuid; v_kind text; v_main boolean;
begin
  if p_topic not in ('topic_claims_integration_wh','topic_chargebacks_wh') then raise exception 'Tópico de incidencia no válido' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_payment_id,0));
  insert into public.mp_webhook_events(event_key,topic,resource_id,payment_reference,provider_status,outcome)
    values(p_event_key,p_topic,p_incident_id,p_payment_id,p_status,'received') on conflict(event_key) do update set outcome='received',payment_reference=excluded.payment_reference,provider_status=excluded.provider_status where public.mp_webhook_events.outcome='unmatched';
  if not found then return; end if;
  select a.id,a.order_id into v_attempt_id,v_order_id from public.mp_payment_attempts a where a.payment_id=p_payment_id or exists(select 1 from public.mp_payment_incidents i where i.attempt_id=a.id and i.provider_reference=p_payment_id and i.status='additional_payment') order by (a.payment_id=p_payment_id) desc limit 1;
  if not found then update public.mp_webhook_events set outcome='unmatched' where event_key=p_event_key; return; end if;
  select o.* into v_order from public.orders o where o.id=v_order_id for update of o;
  if not found then update public.mp_webhook_events set outcome='unmatched' where event_key=p_event_key; return; end if;
  select a.* into v_attempt from public.mp_payment_attempts a where a.id=v_attempt_id and a.order_id=v_order.id for update;
  if not found then update public.mp_webhook_events set outcome='unmatched' where event_key=p_event_key; return; end if;
  update public.mp_webhook_events set order_id=v_order.id,attempt_id=v_attempt.id where event_key=p_event_key;
  v_kind:=case when p_topic='topic_claims_integration_wh' then 'claim' else 'chargeback' end;
  insert into public.mp_payment_incidents(order_id,attempt_id,incident_key,kind,provider_reference,status,incident_amount,incident_currency)
    values(v_order.id,v_attempt.id,v_kind||':'||p_payment_id,v_kind,p_incident_id,coalesce(p_status,'unknown'),p_incident_amount,p_currency)
    on conflict(incident_key) do update set status=excluded.status,incident_amount=excluded.incident_amount,incident_currency=excluded.incident_currency;
  update public.mp_webhook_events set outcome=v_kind where event_key=p_event_key;
  select exists(select 1 from public.order_status_history h where h.order_id=v_order.id and h.from_status='NEW' and h.to_status='CONFIRMED' and h.origin='MERCADO_PAGO' and h.provider_reference=p_payment_id) into v_main;
  if v_main and v_kind='chargeback' and p_status='reimbursed' and v_attempt.status='charged_back' then
    perform public.order_refund_mp_close(v_order.id,v_attempt.id,p_payment_id,p_incident_amount,p_currency,p_incident_id);
  end if;
end; $$;

commit;
