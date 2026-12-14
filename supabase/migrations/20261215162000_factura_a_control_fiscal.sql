begin;

create function public.validate_checkout_billing(b jsonb)
returns void language plpgsql immutable security invoker set search_path = '' as $$
declare
  n text := b->>'document_number';
  weights int[] := array[5,4,3,2,7,6,5,4,3,2];
  checksum int := 0;
begin
  if b is null then return; end if;
  if (b->>'document_type' = 'CUIT' and jsonb_typeof(b->'document_number') = 'string'
      and n ~ '^[0-9]{11}$' and n <> repeat(left(n,1),11)
      and b->>'tax_condition' in ('RESPONSABLE_INSCRIPTO','MONOTRIBUTISTA')
      and jsonb_typeof(b->'business_name') = 'string'
      and length(b->>'business_name') between 1 and 120
      and b->>'business_name' !~ '^[[:space:]]|[[:space:]]$|[[:cntrl:]]') is not true
  then raise exception 'invalid_billing' using errcode='22023'; end if;
  for i in 1..10 loop
    checksum := checksum + substr(n,i,1)::int * weights[i];
  end loop;
  if (checksum + right(n,1)::int) % 11 <> 0 then
    raise exception 'invalid_cuit' using errcode='22023';
  end if;
end; $$;

create table public.order_fiscal_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id),
  actor_id uuid not null references public.admin_profiles(id),
  created_at timestamptz not null default clock_timestamp(),
  previous_state text not null,
  next_state text not null,
  receipt_number text,
  reason text,
  check ((previous_state='pending' and next_state in ('counter','unbilled'))
      or (previous_state in ('counter','unbilled') and next_state in ('pending','review'))
      or (previous_state='review' and next_state in ('A','B') and reason is not null)),
  check (receipt_number is null or (next_state='counter' and length(receipt_number) between 1 and 64 and receipt_number !~ '[[:cntrl:]]')),
  check (reason is null or (next_state in ('unbilled','A','B') and length(reason) between 1 and 250 and reason !~ '[[:cntrl:]]'))
);
create index order_fiscal_events_latest on public.order_fiscal_events(order_id,id desc);
alter table public.order_fiscal_events enable row level security;
revoke all on public.order_fiscal_events from public,anon,authenticated,service_role;
grant select,insert on public.order_fiscal_events to service_role;
revoke all on sequence public.order_fiscal_events_id_seq from public,anon,authenticated,service_role;
grant usage on sequence public.order_fiscal_events_id_seq to service_role;

-- Una fila por pedido. Una revisión abierta tiene prioridad hasta documentar su resolución.
create view public.order_fiscal_status with (security_invoker=true) as
select o.id, o.order_number, o.total, o.payment_confirmed_at, o.status, o.billing_tax_condition,
  coalesce(e.id,0) as version,
  case when e.next_state='review' then 'review'
       when i.status='authorized' then case i.voucher_type when 1 then 'A' when 6 then 'B' else 'C' end
       else coalesce(e.next_state,'pending') end as state,
  o.payment_confirmed_at is not null and o.status in ('CONFIRMED','COMPLETED') as paid,
  coalesce(i.status in ('authorized','reserved','uncertain','requires_review'),false)
    or exists(select 1 from public.arca_invoice_attempts a where a.invoice_id=i.id
              and a.status in ('authorized','reserved','uncertain','requires_review')) as blocked
from public.orders o
left join public.arca_invoices i on i.order_id=o.id
left join lateral (select id,next_state from public.order_fiscal_events
                   where order_id=o.id order by id desc limit 1) e on true;
revoke all on public.order_fiscal_status from public,anon,authenticated,service_role;
grant select on public.order_fiscal_status to service_role;

create function public.fiscal_detail(p_actor uuid,p_order uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
  perform public.admin_require_actor(p_actor,'INVOICES','VIEW');
  return (select jsonb_build_object('state',s.state,'version',s.version,
    'editable',s.state='review' or (not s.blocked and (s.paid or s.state in ('counter','unbilled'))),
    'events',coalesce((select jsonb_agg(jsonb_build_object('actor',p.full_name,'actorId',e.actor_id,
      'date',e.created_at,'state',e.next_state,'previous',e.previous_state,
      'note',coalesce(e.receipt_number,e.reason)) order by e.id desc)
      from public.order_fiscal_events e join public.admin_profiles p on p.id=e.actor_id
      where e.order_id=s.id),'[]'::jsonb))
    from public.order_fiscal_status s where s.id=p_order);
end; $$;

create function public.fiscal_change(p_actor uuid,p_order uuid,p_version bigint,p_state text,p_note text)
returns bigint language plpgsql security invoker set search_path='' as $$
declare
  s public.order_fiscal_status;
  note text := nullif(btrim(p_note),'');
  event_id bigint;
begin
  perform public.admin_require_actor(p_actor,'INVOICES','CREATE');
  if p_state is null or p_state not in ('counter','unbilled','pending','resolve') or p_note ~ '[[:cntrl:]]'
     or (p_state='resolve' and (note is null or note !~ '[^[:space:]]'))
     or (p_state='pending' and note is not null)
     or length(note)>(case when p_state='counter' then 64 else 250 end)
  then raise exception 'invalid_fiscal_change'; end if;
  -- La cancelación puede tener la fila antes de validar al actor. No esperar
  -- reteniendo el bloqueo de permisos que necesita esa transacción.
  perform 1 from public.orders where id=p_order for update nowait;
  if not found then raise exception 'fiscal_conflict'; end if;
  perform 1 from public.arca_invoices where order_id=p_order for update;
  select * into strict s from public.order_fiscal_status where id=p_order;
  if s.version is distinct from p_version then raise exception 'fiscal_conflict'; end if;
  if p_state='resolve' then
    if s.state<>'review' then raise exception 'fiscal_conflict'; end if;
    -- El operador documenta la revisión. El tipo proviene exclusivamente del CAE guardado.
    insert into public.order_fiscal_events(order_id,actor_id,previous_state,next_state,reason)
      select p_order,p_actor,'review',case voucher_type when 1 then 'A' else 'B' end,note
      from public.arca_invoices where order_id=p_order and status='authorized' and voucher_type in (1,6)
      returning id into event_id;
    if not found then raise exception 'fiscal_conflict'; end if;
    return event_id;
  end if;
  if s.blocked or
    not ((s.state='pending' and s.paid and p_state in ('counter','unbilled'))
      or (s.state in ('counter','unbilled') and p_state='pending'))
  then raise exception 'fiscal_conflict'; end if;
  insert into public.order_fiscal_events(order_id,actor_id,previous_state,next_state,receipt_number,reason)
  values(p_order,p_actor,s.state,p_state,case when p_state='counter' then note end,
    case when p_state='unbilled' then note end) returning id into event_id;
  return event_id;
exception when lock_not_available then
  raise exception 'fiscal_conflict';
end; $$;

create function public.fiscal_pending(p_actor uuid,p_page integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
  perform public.admin_require_actor(p_actor,'INVOICES','VIEW');
  if p_page is null or p_page<1 then raise exception 'invalid_page'; end if;
  return (with eligible as materialized (
    select id,order_number,total,payment_confirmed_at,billing_tax_condition from public.order_fiscal_status
    where paid and not blocked and state='pending'
  ), page as (select * from eligible order by payment_confirmed_at desc,id desc limit 20 offset (p_page-1)::bigint*20)
  select jsonb_build_object('total',(select count(*) from eligible),
    'items',coalesce(jsonb_agg(page order by payment_confirmed_at desc,id desc),'[]'::jsonb)) from page);
end; $$;

create function public.fiscal_summary(p_actor uuid,p_from date,p_to date,p_state text,p_page integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
  perform public.admin_require_actor(p_actor,'INVOICES','VIEW');
  if p_from is null or p_to is null or p_from>p_to or not isfinite(p_from) or not isfinite(p_to)
     or p_state not in ('pending','A','B','counter','unbilled','review') or p_page is null or p_page<1
  then raise exception 'invalid_period'; end if;
  with base as materialized (
    select id,order_number,total,payment_confirmed_at,state from public.order_fiscal_status
    where status<>'CANCELLED' and payment_confirmed_at >= (p_from::timestamp at time zone 'America/Argentina/Buenos_Aires')
      and payment_confirmed_at < ((p_to+1)::timestamp at time zone 'America/Argentina/Buenos_Aires')
  ), totals as (
    select t.state,count(b.id) as quantity,coalesce(sum(b.total),0) as amount
    from unnest(array['pending','A','B','counter','unbilled','review']) t(state)
    left join base b using(state) group by t.state
    having t.state <> 'review' or count(b.id)>0
  ), filtered as (select * from base where p_state is null or state=p_state),
  bounds as (select count(*) as n, least(p_page,greatest(1,(count(*)+24)/25)) as current_page from filtered),
  page as (select * from filtered order by payment_confirmed_at desc,id desc limit 25
           offset (select (current_page-1)*25 from bounds))
  select jsonb_build_object('unsupported',exists(select 1 from base where state='C'),
    'totals',(select jsonb_object_agg(state,jsonb_build_object('quantity',quantity,'amount',amount)) from totals),
    'total',n,'page',current_page,
    'items',coalesce((select jsonb_agg(page order by payment_confirmed_at desc,id desc) from page),'[]'::jsonb))
  into result from bounds;
  if (result->>'unsupported')::boolean then raise exception 'unsupported_voucher'; end if;
  return result;
end; $$;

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

  perform public.validate_checkout_billing(p_billing);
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
create or replace function public.create_order(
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

  perform public.validate_checkout_billing(p_billing);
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

create or replace function public.arca_reservar_factura(p_actor uuid,p_order uuid,p_issuer_cuit text,p_point_of_sale integer,p_voucher_type smallint,p_last_authorized bigint,p_payload jsonb,p_new_confirmation boolean default false)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_order public.orders; v_invoice public.arca_invoices; v_attempt public.arca_invoice_attempts; v_number bigint; v_items integer; v_previous text;
begin
  perform public.admin_require_actor(p_actor,'INVOICES','CREATE');
  perform pg_advisory_xact_lock(hashtextextended(p_issuer_cuit||':'||p_point_of_sale||':'||p_voucher_type,0));
  select * into v_order from public.orders where id=p_order for update;
  if not found or v_order.payment_confirmed_at is null or v_order.status not in ('CONFIRMED','COMPLETED') then raise exception 'arca_pedido_no_facturable'; end if;
  if (select next_state from public.order_fiscal_events where order_id=p_order order by id desc limit 1)
      in ('counter','unbilled','review') then raise exception 'fiscal_conflict'; end if;
  if p_payload is null or jsonb_typeof(p_payload->'items')<>'array' then raise exception 'arca_payload_invalido'; end if;
  if exists(select 1 from public.order_items oi where oi.order_id=p_order and oi.vat_rate_snapshot is null) then raise exception 'arca_snapshot_faltante'; end if;
  select count(*) into v_items from public.order_items where order_id=p_order;
  if v_items=0 or v_items<>jsonb_array_length(p_payload->'items') then raise exception 'arca_items_incoherentes'; end if;
  if exists(select 1 from jsonb_array_elements(p_payload->'items') i left join public.order_items oi on oi.id=(i->>'order_item_id')::uuid and oi.order_id=p_order where oi.id is null or oi.vat_rate_snapshot::numeric<>(i->>'original_vat_rate')::numeric or (i->>'applied_vat_rate')::numeric not in (21,10.5,0)) then raise exception 'arca_items_incoherentes'; end if;
  if (p_payload->>'total')::numeric<>v_order.total then raise exception 'arca_total_incoherente'; end if;
  select * into v_invoice from public.arca_invoices where order_id=p_order for update;
  if found and v_invoice.status='authorized' then raise exception 'arca_ya_autorizada'; end if;
  if found and v_invoice.status in ('absent','requires_review') then
    if p_new_confirmation is not true then raise exception 'arca_requiere_confirmacion'; end if;
    select * into v_attempt from public.arca_invoice_attempts where invoice_id=v_invoice.id order by created_at desc,id desc limit 1 for update;
    if v_invoice.status='absent' and v_attempt.status<>'absent' then raise exception 'arca_reconciliacion_pendiente'; end if;
    if v_invoice.status='requires_review' and v_attempt.status<>'occupied' then raise exception 'arca_reconciliacion_pendiente'; end if;
  elsif found and v_invoice.status in ('reserved','uncertain') then raise exception 'arca_reconciliacion_pendiente'; end if;
  if exists(select 1 from public.arca_invoice_attempts a join public.arca_invoices i on i.id=a.invoice_id where i.issuer_cuit=p_issuer_cuit and i.point_of_sale=p_point_of_sale and i.voucher_type=p_voucher_type and a.status in ('reserved','uncertain','requires_review')) then raise exception 'arca_serie_ocupada'; end if;
  v_number:=p_last_authorized+1;
  if v_invoice.id is null then
    insert into public.arca_invoices(order_id,issuer_cuit,point_of_sale,voucher_type,voucher_number,status,payload,total,created_by) values(p_order,p_issuer_cuit,p_point_of_sale,p_voucher_type,v_number,'reserved',p_payload,v_order.total,p_actor) returning * into v_invoice;
  else
    update public.arca_invoices set issuer_cuit=p_issuer_cuit,point_of_sale=p_point_of_sale,voucher_type=p_voucher_type,voucher_number=v_number,status='reserved',payload=p_payload,total=v_order.total,cae=null,cae_expires_on=null,created_by=p_actor,updated_at=now() where id=v_invoice.id returning * into v_invoice;
  end if;
  insert into public.arca_invoice_items(invoice_id,order_item_id,description,quantity,original_vat_rate,applied_vat_rate,subtotal,taxable_base,vat_amount,exempt_amount)
    select v_invoice.id,(i->>'order_item_id')::uuid,i->>'description',(i->>'quantity')::integer,(i->>'original_vat_rate')::numeric,(i->>'applied_vat_rate')::numeric,(i->>'subtotal')::numeric,(i->>'taxable_base')::numeric,(i->>'vat_amount')::numeric,(i->>'exempt_amount')::numeric from jsonb_array_elements(p_payload->'items') i
    on conflict(invoice_id,order_item_id) do update set description=excluded.description,quantity=excluded.quantity,original_vat_rate=excluded.original_vat_rate,applied_vat_rate=excluded.applied_vat_rate,subtotal=excluded.subtotal,taxable_base=excluded.taxable_base,vat_amount=excluded.vat_amount,exempt_amount=excluded.exempt_amount;
  select status into v_previous from public.arca_invoice_attempts where invoice_id=v_invoice.id order by created_at desc,id desc limit 1;
  insert into public.arca_invoice_attempts(invoice_id,status,reserved_number,payload,created_by,confirmed_before_retry)
    values(v_invoice.id,'reserved',v_number,p_payload,p_actor,p_new_confirmation and v_previous in ('absent','occupied')) returning * into v_attempt;
  return jsonb_build_object('invoice_id',v_invoice.id,'attempt_id',v_attempt.id,'number',v_number);
end; $$;

create or replace function public.arca_actualizar_intento(p_actor uuid,p_attempt uuid,p_status text,p_result jsonb,p_registrar_revision boolean)
returns void language plpgsql security invoker set search_path = '' as $$
declare v_manual text; v_attempt public.arca_invoice_attempts; v_invoice public.arca_invoices; v_order_id uuid; v_order public.orders; v_latest public.arca_invoice_attempts;
begin
  perform public.admin_require_actor(p_actor,'INVOICES','CREATE');
  if p_status not in ('uncertain','authorized','rejected','absent','occupied','requires_review') then raise exception 'arca_estado_invalido'; end if;
  select i.order_id into v_order_id from public.arca_invoice_attempts a join public.arca_invoices i on i.id=a.invoice_id where a.id=p_attempt;
  if v_order_id is null then raise exception 'admin_no_encontrado'; end if;
  select * into v_order from public.orders where id=v_order_id for update;
  select i.* into v_invoice from public.arca_invoices i where i.order_id=v_order_id for update;
  select * into v_latest from public.arca_invoice_attempts where invoice_id=v_invoice.id order by created_at desc,id desc limit 1 for update;
  if v_latest.id<>p_attempt then raise exception 'arca_intento_obsoleto'; end if;
  v_attempt:=v_latest;
  -- Una entrega repetida nunca rebaja una autorización ni reabre una revisión resuelta.
  if v_invoice.status='authorized' then
    if p_status='authorized' and v_invoice.cae=p_result->>'cae'
       and v_invoice.cae_expires_on=(p_result->>'cae_expires_on')::date then return; end if;
    raise exception 'arca_ya_autorizada';
  end if;
  select next_state into v_manual from public.order_fiscal_events
    where order_id=v_order_id order by id desc limit 1;
  if v_order.status='CANCELLED' and p_status<>'authorized' then raise exception 'arca_pedido_cancelado'; end if;
  if v_attempt.reserved_number<>v_invoice.voucher_number or v_attempt.payload is distinct from v_invoice.payload then raise exception 'arca_intento_obsoleto'; end if;
  if v_manual in ('counter','unbilled') then
    if p_status<>'authorized' then raise exception 'arca_intento_obsoleto'; end if;
    if p_registrar_revision is not true then
      raise exception 'arca_requiere_revision_doble_comprobante'
        using hint='Reenviar la autorización con p_registrar_revision=true para conservar el CAE y abrir revisión.';
    end if;
  end if;
  if p_status='absent' then
    if coalesce((p_result->>'consulted')::boolean,false) is not true
       or (p_result->>'issuer_cuit') is distinct from v_invoice.issuer_cuit
       or (p_result->>'point_of_sale')::integer is distinct from v_invoice.point_of_sale
       or (p_result->>'voucher_type')::smallint is distinct from v_invoice.voucher_type
       or (p_result->>'voucher_number')::bigint is distinct from v_attempt.reserved_number
       or v_attempt.status not in ('reserved','uncertain','requires_review') then raise exception 'arca_evidencia_ausencia_invalida'; end if;
    update public.arca_invoice_attempts set status='absent',resolution=p_result,resolved_at=now() where id=p_attempt;
    update public.arca_invoices set status='absent',cae=null,cae_expires_on=null,updated_at=now() where id=v_invoice.id;
    return;
  end if;
  update public.arca_invoice_attempts set status=p_status,resolution=p_result,resolved_at=now() where id=p_attempt;
  if p_status in ('uncertain','requires_review','occupied') then
    update public.arca_invoices set status=case when p_status='occupied' then 'requires_review' else p_status end,updated_at=now() where id=v_invoice.id;
  elsif p_status='authorized' then
    if coalesce(p_result->>'cae','') !~ '^[0-9]{14}$' or nullif(p_result->>'cae_expires_on','') is null then raise exception 'arca_resultado_invalido'; end if;
    update public.arca_invoices set status='authorized',cae=p_result->>'cae',cae_expires_on=(p_result->>'cae_expires_on')::date,updated_at=now() where id=v_invoice.id;
    if v_manual in ('counter','unbilled') then
      insert into public.order_fiscal_events(order_id,actor_id,previous_state,next_state)
        values(v_order_id,p_actor,v_manual,'review');
    end if;
  elsif p_status='rejected' then
    update public.arca_invoices set status='rejected',cae=null,cae_expires_on=null,updated_at=now() where id=v_invoice.id;
  end if;
end; $$;

revoke all on function public.arca_actualizar_intento(uuid,uuid,text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.arca_actualizar_intento(uuid,uuid,text,jsonb,boolean) to service_role;

-- Clientes anteriores no pueden aceptar un conflicto sin informar al operador.
create or replace function public.arca_actualizar_intento(p_actor uuid,p_attempt uuid,p_status text,p_result jsonb default null)
returns void language sql security invoker set search_path='' as $$
  select public.arca_actualizar_intento(p_actor,p_attempt,p_status,p_result,false)
$$;

revoke all on function public.validate_checkout_billing(jsonb) from public,anon,authenticated;
grant execute on function public.validate_checkout_billing(jsonb) to service_role;
revoke all on function public.fiscal_detail(uuid,uuid) from public,anon,authenticated;
grant execute on function public.fiscal_detail(uuid,uuid) to service_role;
revoke all on function public.fiscal_change(uuid,uuid,bigint,text,text) from public,anon,authenticated;
grant execute on function public.fiscal_change(uuid,uuid,bigint,text,text) to service_role;
revoke all on function public.fiscal_pending(uuid,integer) from public,anon,authenticated;
grant execute on function public.fiscal_pending(uuid,integer) to service_role;
revoke all on function public.fiscal_summary(uuid,date,date,text,integer) from public,anon,authenticated;
grant execute on function public.fiscal_summary(uuid,date,date,text,integer) to service_role;

commit;
