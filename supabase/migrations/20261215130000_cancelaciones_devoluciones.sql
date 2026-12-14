begin;

-- Permiso explícito para cancelar pedidos pagados.
alter table public.permissions drop constraint permissions_accion_valida;
alter table public.permissions add constraint permissions_accion_valida
  check (action in ('VIEW', 'CREATE', 'EDIT', 'DELETE', 'REFUND'));
alter table public.permissions add constraint permissions_refund_solo_pedidos
  check (action <> 'REFUND' or module = 'ORDERS');
insert into public.permissions(module, action) values ('ORDERS', 'REFUND') on conflict (module, action) do nothing;
alter table public.role_permissions disable trigger role_permissions_proteger_sistema;
insert into public.role_permissions(role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'SUPER_ADMIN' and p.module = 'ORDERS' and p.action in ('VIEW', 'REFUND')
on conflict do nothing;
alter table public.role_permissions enable trigger role_permissions_proteger_sistema;

create or replace function public.admin_normalize_codes(p_codes text[])
returns text[] language plpgsql stable security invoker set search_path = '' as $$
begin
  if p_codes is null then raise exception 'admin_permisos_invalidos'; end if;
  if exists (select 1 from unnest(p_codes) c(code) where c.code is null or not exists (
    select 1 from public.permissions p where p.module || ':' || p.action = c.code)) then raise exception 'admin_permisos_invalidos'; end if;
  if exists (select 1 from unnest(p_codes) c(code)
    where (split_part(c.code, ':', 2) in ('CREATE','EDIT','DELETE','REFUND'))
      and not ((split_part(c.code, ':', 1) || ':VIEW') = any(p_codes))) then raise exception 'admin_permisos_invalidos'; end if;
  return array(select distinct c.code from unnest(p_codes) c(code) order by c.code);
end; $$;

create table public.order_refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id),
  amount numeric(12,2) not null check (amount > 0),
  payment_method text not null check (payment_method in ('BANK_TRANSFER','MERCADO_PAGO')),
  status text not null default 'PENDING' check (status in ('PENDING','DONE')),
  created_by uuid not null references public.admin_profiles(id),
  created_at timestamptz not null default now(),
  completed_by uuid references public.admin_profiles(id),
  completed_at timestamptz,
  completion_reference text check (completion_reference is null or char_length(completion_reference) between 1 and 200),
  completion_origin text check (completion_origin in ('ADMIN','MERCADO_PAGO')),
  mp_attempt_id uuid references public.mp_payment_attempts(id),
  mp_payment_id text,
  constraint order_refunds_completion_consistente check (
    (status='PENDING' and completed_by is null and completed_at is null and completion_reference is null and completion_origin is null)
    or (status='DONE' and completed_at is not null and completion_reference is not null and completion_origin is not null
      and ((completion_origin='ADMIN' and completed_by is not null) or (completion_origin='MERCADO_PAGO' and completed_by is null)))
  ),
  constraint order_refunds_mp_consistente check (
    (payment_method='MERCADO_PAGO' and mp_attempt_id is not null and mp_payment_id is not null)
    or (payment_method='BANK_TRANSFER' and mp_attempt_id is null and mp_payment_id is null)
  )
);
create index order_refunds_pending_idx on public.order_refunds(created_at, id) where status='PENDING';
alter table public.order_refunds enable row level security;
revoke all on public.order_refunds from public, anon, authenticated;
grant select, insert, update, delete on public.order_refunds to service_role;

alter table public.mp_payment_incidents drop constraint mp_payment_incidents_kind_check;
alter table public.mp_payment_incidents add constraint mp_payment_incidents_kind_check check (kind in
  ('late_approval','refund','chargeback','claim','amount_mismatch','currency_mismatch','live_payment','cancelled_pending','additional_payment','refund_shortfall','refund_evidence_missing'));
alter table public.mp_payment_incidents add column incident_amount numeric(12,2) check (incident_amount is null or incident_amount >= 0),
  add column incident_currency text;

alter table public.audit_logs alter column admin_user_id drop not null;
alter table public.audit_logs drop constraint audit_logs_accion_valida;
alter table public.audit_logs add constraint audit_logs_accion_valida check (action in (
  'USER_CREATE','USER_UPDATE','USER_ROLE_CHANGE','USER_DISABLE','USER_ENABLE','USER_TEMP_PASSWORD_SET','USER_PASSWORD_CHANGED','USER_AUTH_STEP_FAILED',
  'ROLE_CREATE','ROLE_UPDATE','ROLE_PERMISSIONS_CHANGE','ROLE_DISABLE','ROLE_ENABLE',
  'PRODUCT_CREATE','PRODUCT_UPDATE','PRODUCT_DISABLE','PRODUCT_ENABLE','PRODUCT_DELETE','PRODUCT_PUBLISH_CHANGE','PRODUCT_AVAILABILITY_CHANGE','PRODUCT_FEATURED_CHANGE','PRODUCT_NEW_CHANGE','PRODUCT_IMPORT',
  'CATEGORY_CREATE','CATEGORY_UPDATE','CATEGORY_REORDER','CATEGORY_DISABLE','CATEGORY_ENABLE','CATEGORY_DELETE',
  'ORDER_STATUS_CHANGE','WITHDRAWAL_ATTEND','CUSTOMER_UPDATE','SETTINGS_UPDATE','ORDER_REFUND_CREATE','ORDER_REFUND_COMPLETE','ORDER_REFUND_MP_COMPLETE'));
alter table public.audit_logs drop constraint audit_logs_entidad_valida;
alter table public.audit_logs add constraint audit_logs_entidad_valida check (entity_type in ('ADMIN_USER','ROLE','PRODUCT','CATEGORY','PRODUCT_IMPORT','ORDER','WITHDRAWAL_REQUEST','CUSTOMER','SETTINGS','ORDER_REFUND'));
alter table public.audit_logs add constraint audit_logs_actor_sistema_valido check (
  (admin_user_id is not null and action <> 'ORDER_REFUND_MP_COMPLETE') or
  (admin_user_id is null and action = 'ORDER_REFUND_MP_COMPLETE'));

-- Preserve the original RPC for non-payment transitions. A paid cancellation must go through admin_cancel_order.
create or replace function public.admin_order_transition(p_actor uuid,p_order uuid,p_version integer,p_to text,p_reason text default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_order public.orders; v_permission text;
begin
  v_permission:=case when p_to='CANCELLED' then 'DELETE' else 'EDIT' end;
  perform public.admin_require_actor(p_actor,'ORDERS',v_permission);
  select * into v_order from public.orders where id=p_order for update;
  if not found then raise exception 'admin_no_encontrado'; end if;
  if v_order.version<>p_version then raise exception 'admin_conflicto'; end if;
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
  perform public.admin_write_audit(p_actor,'ORDER_STATUS_CHANGE','ORDER',p_order,jsonb_build_object('status',v_order.status),jsonb_build_object('status',p_to));
  return p_version+1;
end; $$;

create function public.admin_cancel_order(p_actor uuid,p_order uuid,p_version integer,p_reason_code text,p_reason text,p_confirm boolean,p_request uuid default null,p_mp_snapshot jsonb default '[]'::jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_order public.orders; v_paid boolean; v_payment text; v_attempt public.mp_payment_attempts%rowtype; v_payment_id text; v_attempt_id uuid; v_count integer; v_snapshot jsonb;
  v_request public.withdrawal_requests%rowtype; v_permission text;
begin
  if p_confirm is distinct from true then raise exception 'pedido_confirmacion_requerida'; end if;
  if p_reason_code not in ('CUSTOMER_WITHDRAWAL','OUT_OF_STOCK','ORDER_ERROR','NOT_PICKED_UP','OTHER') then raise exception 'pedido_motivo_invalido'; end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 1 and 1000 or (p_reason_code<>'OTHER' and char_length(btrim(p_reason))>250) then raise exception 'pedido_motivo_requerido'; end if;
  select * into v_order from public.orders where id=p_order for update;
  if not found then raise exception 'admin_no_encontrado'; end if;
  if v_order.version<>p_version then raise exception 'admin_conflicto'; end if;
  if v_order.status not in ('NEW','CONFIRMED') then raise exception 'pedido_transicion_invalida'; end if;
  select exists(select 1 from public.mp_payment_attempts a where a.order_id=p_order and a.status in ('approved','refunded','charged_back'))
    or (v_order.payment_method='BANK_TRANSFER' and v_order.status='CONFIRMED' and v_order.payment_confirmed_at is not null) into v_paid;
  v_permission:=case when v_paid then 'REFUND' else 'DELETE' end;
  perform public.admin_require_actor(p_actor,'ORDERS',v_permission);
  perform 1 from public.arca_invoices i where i.order_id=p_order for update;
  if exists(select 1 from public.arca_invoices i where i.order_id=p_order and i.status in ('reserved','uncertain','requires_review','authorized')) or
    exists(select 1 from public.arca_invoice_attempts a join public.arca_invoices i on i.id=a.invoice_id where i.order_id=p_order and a.status in ('reserved','uncertain','requires_review')) then raise exception 'pedido_bloqueado_por_factura'; end if;

  if v_order.payment_method='MERCADO_PAGO' then
    if jsonb_typeof(p_mp_snapshot)<>'array' then raise exception 'mp_conciliacion_incompleta'; end if;
    perform 1 from public.mp_payment_attempts a where a.order_id=p_order for update;
    select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'status',a.status,'payment_id',a.payment_id) order by a.id),'[]'::jsonb),count(*)
      into v_snapshot,v_count from public.mp_payment_attempts a where a.order_id=p_order;
    if v_snapshot is distinct from p_mp_snapshot then raise exception 'mp_conciliacion_conflicto'; end if;
    if exists(select 1 from public.mp_payment_attempts a where a.order_id=p_order and a.status in ('creating','pending','uncertain')) then raise exception 'mp_conciliacion_pendiente'; end if;
    if v_paid then
      select min(h.provider_reference),count(*) into v_payment_id,v_count from public.order_status_history h
        where h.order_id=p_order and h.from_status='NEW' and h.to_status='CONFIRMED' and h.origin='MERCADO_PAGO';
      if v_payment_id is null or v_count<>1 then raise exception 'mp_referencia_principal_incierta'; end if;
      select a.* into v_attempt from public.mp_payment_attempts a where a.order_id=p_order and a.payment_id=v_payment_id and a.status in ('approved','refunded','charged_back') for update;
      if not found then raise exception 'mp_referencia_principal_incierta'; end if;
      v_attempt_id:=v_attempt.id;
    end if;
  elsif v_paid then
    v_payment_id:=null;
  end if;
  if p_request is not null then
    select * into v_request from public.withdrawal_requests where id=p_request for update;
    if not found or v_request.status<>'PENDING' or upper(btrim(v_request.order_number_entered))<>upper(btrim(v_order.order_number)) or lower(btrim(v_request.email))<>lower(btrim(v_order.contact_email)) then raise exception 'arrepentimiento_cotejo_invalido'; end if;
  end if;
  if v_paid then
    insert into public.order_refunds(order_id,amount,payment_method,status,created_by,mp_attempt_id,mp_payment_id)
      values(p_order,v_order.total,v_order.payment_method,'PENDING',p_actor,v_attempt_id,v_payment_id);
  end if;
  update public.orders set status='CANCELLED',cancellation_reason=btrim(p_reason),version=version+1,updated_at=now() where id=p_order;
  insert into public.order_status_history(order_id,from_status,to_status,actor_id,reason) values(p_order,v_order.status,'CANCELLED',p_actor,btrim(p_reason));
  perform public.admin_write_audit(p_actor,'ORDER_STATUS_CHANGE','ORDER',p_order,jsonb_build_object('status',v_order.status),jsonb_build_object('status','CANCELLED','reason_code',p_reason_code));
  if v_paid then perform public.admin_write_audit(p_actor,'ORDER_REFUND_CREATE','ORDER_REFUND',(select id from public.order_refunds where order_id=p_order),null,jsonb_build_object('order_id',p_order,'amount',v_order.total,'status','PENDING')); end if;
  if p_request is not null then
    update public.withdrawal_requests set status='ATTENDED',handled_at=now(),handled_by=p_actor,internal_note=coalesce(internal_note,'Cancelación realizada desde arrepentimiento.'),order_id=p_order where id=p_request;
    perform public.admin_write_audit(p_actor,'WITHDRAWAL_ATTEND','WITHDRAWAL_REQUEST',p_request,jsonb_build_object('status','PENDING'),jsonb_build_object('status','ATTENDED','order_linked',true));
  end if;
  return p_version+1;
end; $$;

create function public.admin_refund_complete(p_actor uuid,p_refund uuid,p_reference text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_refund public.order_refunds%rowtype;
begin
  perform public.admin_require_actor(p_actor,'ORDERS','REFUND');
  select * into v_refund from public.order_refunds where id=p_refund for update;
  if not found then raise exception 'admin_no_encontrado'; end if;
  if v_refund.status<>'PENDING' then raise exception 'admin_conflicto'; end if;
  if p_reference is null or char_length(btrim(p_reference)) not between 1 and 200 then raise exception 'devolucion_referencia_requerida'; end if;
  update public.order_refunds set status='DONE',completed_by=p_actor,completed_at=now(),completion_reference=btrim(p_reference),completion_origin='ADMIN' where id=p_refund and status='PENDING';
  perform public.admin_write_audit(p_actor,'ORDER_REFUND_COMPLETE','ORDER_REFUND',p_refund,jsonb_build_object('status','PENDING'),jsonb_build_object('status','DONE','origin','ADMIN'));
end; $$;

-- Replace the old MP RPC signatures. No callable overload is retained.
drop function public.mp_registrar_pago(text,text,text,text,numeric,text);
drop function public.mp_registrar_incidencia(text,text,text,text,text);

create function public.order_refund_mp_close(p_order uuid,p_attempt uuid,p_payment text,p_amount numeric,p_currency text,p_reference text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_refund public.order_refunds%rowtype;
begin
  select * into v_refund from public.order_refunds r where r.order_id=p_order for update;
  if not found or v_refund.status<>'PENDING' then return false; end if;
  if v_refund.payment_method<>'MERCADO_PAGO' or v_refund.mp_attempt_id is distinct from p_attempt or v_refund.mp_payment_id is distinct from p_payment then return false; end if;
  if p_currency is distinct from 'ARS' or p_amount is null or p_amount<v_refund.amount or p_reference is null then
    insert into public.mp_payment_incidents(order_id,attempt_id,incident_key,kind,provider_reference,status,incident_amount,incident_currency)
      values(p_order,p_attempt,(case when p_amount is not null and p_amount<v_refund.amount then 'refund_shortfall:' else 'refund_evidence_missing:' end)||p_payment||':'||coalesce(p_reference,'none'),
        case when p_amount is not null and p_amount<v_refund.amount then 'refund_shortfall' else 'refund_evidence_missing' end,p_payment,'insufficient_evidence',p_amount,p_currency)
      on conflict(incident_key) do update set incident_amount=excluded.incident_amount,incident_currency=excluded.incident_currency;
    return false;
  end if;
  update public.order_refunds set status='DONE',completed_at=now(),completion_reference=p_reference,completion_origin='MERCADO_PAGO'
    where id=v_refund.id and status='PENDING';
  if found then
    insert into public.audit_logs(admin_user_id,action,entity_type,entity_id,before,after)
      values(null,'ORDER_REFUND_MP_COMPLETE','ORDER_REFUND',v_refund.id,jsonb_build_object('status','PENDING'),
        jsonb_build_object('status','DONE','origin','MERCADO_PAGO','payment_id',p_payment,'reference',p_reference));
    return true;
  end if;
  return false;
end; $$;

create function public.mp_registrar_pago(p_event_key text,p_payment_id text,p_external_reference text,p_status text,p_amount numeric,p_currency text,p_status_detail text,p_refunded_amount numeric)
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
  if v_status='approved' and v_order.status='NEW' and v_order.payment_method='MERCADO_PAGO' then
    update public.orders set status='CONFIRMED',payment_confirmed_at=coalesce(payment_confirmed_at,now()),updated_at=now() where id=v_order.id and status='NEW';
    update public.mp_webhook_events set outcome='confirmed' where event_key=p_event_key;
  elsif v_status in ('refunded','charged_back') then
    v_incident_kind:=case when v_status='refunded' then 'refund' else 'chargeback' end;
    insert into public.mp_payment_incidents(order_id,attempt_id,incident_key,kind,provider_reference,status,incident_amount,incident_currency)
      values(v_order.id,v_attempt.id,v_incident_kind||':'||p_payment_id,v_incident_kind,p_payment_id,coalesce(p_status_detail,p_status),p_refunded_amount,p_currency)
      on conflict(incident_key) do update set incident_amount=excluded.incident_amount,incident_currency=excluded.incident_currency,status=excluded.status;
    update public.mp_webhook_events set outcome=v_incident_kind where event_key=p_event_key;
    if v_is_main and v_status='refunded' then perform public.order_refund_mp_close(v_order.id,v_attempt.id,p_payment_id,p_refunded_amount,p_currency,p_payment_id);
    end if;
  else update public.mp_webhook_events set outcome=v_status where event_key=p_event_key;
  end if;
end; $$;

create function public.mp_registrar_incidencia(p_event_key text,p_topic text,p_incident_id text,p_payment_id text,p_status text,p_incident_amount numeric,p_currency text)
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
  select o.* into v_order from public.orders o where o.id=v_order_id for update;
  select a.* into v_attempt from public.mp_payment_attempts a where a.id=v_attempt_id and a.order_id=v_order.id for update;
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

revoke all on function public.order_refund_mp_close(uuid,uuid,text,numeric,text,text) from public,anon,authenticated;
revoke all on function public.mp_registrar_pago(text,text,text,text,numeric,text,text,numeric) from public,anon,authenticated;
revoke all on function public.mp_registrar_incidencia(text,text,text,text,text,numeric,text) from public,anon,authenticated;
grant execute on function public.mp_registrar_pago(text,text,text,text,numeric,text,text,numeric) to service_role;
grant execute on function public.mp_registrar_incidencia(text,text,text,text,text,numeric,text) to service_role;

revoke all on function public.admin_cancel_order(uuid,uuid,integer,text,text,boolean,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.admin_refund_complete(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.admin_order_transition(uuid,uuid,integer,text,text) from public,anon,authenticated;
grant execute on function public.admin_cancel_order(uuid,uuid,integer,text,text,boolean,uuid,jsonb) to service_role;
grant execute on function public.admin_refund_complete(uuid,uuid,text) to service_role;
grant execute on function public.admin_order_transition(uuid,uuid,integer,text,text) to service_role;

commit;
