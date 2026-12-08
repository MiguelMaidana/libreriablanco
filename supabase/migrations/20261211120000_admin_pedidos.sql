begin;

-- Estado y concurrencia del backoffice. Los snapshots de create_order no se recalculan ni se reescriben.
alter table public.orders drop constraint orders_status_valido;
alter table public.orders add constraint orders_status_valido check (status in ('NEW', 'CONFIRMED', 'COMPLETED', 'CANCELLED'));
alter table public.orders add column version integer not null default 1 check (version > 0),
  add column completed_at timestamptz,
  add column cancellation_reason text check (cancellation_reason is null or char_length(cancellation_reason) <= 1000);
alter table public.customers add column version integer not null default 1 check (version > 0);
alter table public.settings add column version integer not null default 1 check (version > 0),
  add column purchase_enabled boolean not null default true,
  add column whatsapp_general_template text not null default 'Hola, quería hacer una consulta.'
    check (char_length(btrim(whatsapp_general_template)) between 1 and 500);
alter table public.withdrawal_requests add column status text not null default 'PENDING' check (status in ('PENDING', 'ATTENDED')),
  add column handled_at timestamptz,
  add column handled_by uuid references public.admin_profiles(id),
  add column internal_note text check (internal_note is null or char_length(internal_note) <= 1000),
  add column order_id uuid references public.orders(id);
alter table public.arca_invoices drop constraint arca_invoices_status_check;
alter table public.arca_invoices add constraint arca_invoices_status_check check (status in ('reserved','uncertain','authorized','rejected','requires_review','absent'));
alter table public.arca_invoice_attempts add column confirmed_before_retry boolean not null default false;
create index orders_status_created_idx on public.orders(status, created_at desc, id);
create index customers_name_email_idx on public.customers(lower(last_name), lower(first_name), email);
create index withdrawal_requests_status_created_idx on public.withdrawal_requests(status, created_at desc);

create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status text not null check (from_status in ('NEW','CONFIRMED','COMPLETED','CANCELLED')),
  to_status text not null check (to_status in ('NEW','CONFIRMED','COMPLETED','CANCELLED')),
  actor_id uuid not null references public.admin_profiles(id),
  reason text check (reason is null or char_length(reason) <= 1000),
  created_at timestamptz not null default now(),
  check (from_status <> to_status)
);
create index order_status_history_order_idx on public.order_status_history(order_id, created_at, id);
alter table public.order_status_history enable row level security;
revoke all on public.order_status_history from public, anon, authenticated;
grant select, insert on public.order_status_history to service_role;

alter table public.audit_logs drop constraint audit_logs_accion_valida;
alter table public.audit_logs add constraint audit_logs_accion_valida check (action in (
  'USER_CREATE','USER_UPDATE','USER_ROLE_CHANGE','USER_DISABLE','USER_ENABLE','USER_TEMP_PASSWORD_SET','USER_PASSWORD_CHANGED','USER_AUTH_STEP_FAILED',
  'ROLE_CREATE','ROLE_UPDATE','ROLE_PERMISSIONS_CHANGE','ROLE_DISABLE','ROLE_ENABLE',
  'PRODUCT_CREATE','PRODUCT_UPDATE','PRODUCT_DISABLE','PRODUCT_ENABLE','PRODUCT_DELETE',
  'PRODUCT_PUBLISH_CHANGE','PRODUCT_AVAILABILITY_CHANGE','PRODUCT_FEATURED_CHANGE','PRODUCT_NEW_CHANGE',
  'CATEGORY_CREATE','CATEGORY_UPDATE','CATEGORY_REORDER','CATEGORY_DISABLE','CATEGORY_ENABLE','CATEGORY_DELETE',
  'PRODUCT_IMPORT','ORDER_STATUS_CHANGE','WITHDRAWAL_ATTEND','CUSTOMER_UPDATE','SETTINGS_UPDATE'
));
alter table public.audit_logs drop constraint audit_logs_entidad_valida;
alter table public.audit_logs add constraint audit_logs_entidad_valida check (entity_type in (
  'ADMIN_USER','ROLE','PRODUCT','CATEGORY','PRODUCT_IMPORT','ORDER','WITHDRAWAL_REQUEST','CUSTOMER','SETTINGS'
));

-- Toda escritura de la operación administrativa revalida permisos y actor bajo la sesión vigente.
create function public.admin_order_transition(p_actor uuid, p_order uuid, p_version integer, p_to text, p_reason text default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_order public.orders; v_permission text;
begin
  v_permission := case when p_to = 'CANCELLED' then 'DELETE' else 'EDIT' end;
  perform public.admin_require_actor(p_actor, 'ORDERS', v_permission);
  select * into v_order from public.orders where id = p_order for update;
  if not found then raise exception 'admin_no_encontrado'; end if;
  if v_order.version <> p_version then raise exception 'admin_conflicto'; end if;
  if not ((v_order.status = 'NEW' and p_to in ('CONFIRMED','CANCELLED')) or
          (v_order.status = 'CONFIRMED' and p_to in ('COMPLETED','CANCELLED'))) then
    raise exception 'pedido_transicion_invalida';
  end if;
  if p_to = 'CANCELLED' then
    if p_reason is null or char_length(btrim(p_reason)) not between 1 and 1000 then raise exception 'pedido_motivo_requerido'; end if;
    -- El lock de orders es el mismo que toma arca_reservar_factura antes de reservar numeración fiscal.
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

create function public.admin_withdrawal_attend(p_actor uuid,p_request uuid,p_order uuid default null,p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_request public.withdrawal_requests; v_matching_order uuid;
begin
  perform public.admin_require_actor(p_actor,'ORDERS','EDIT');
  select * into v_request from public.withdrawal_requests where id=p_request for update;
  if not found then raise exception 'admin_no_encontrado'; end if;
  if v_request.status <> 'PENDING' then raise exception 'admin_conflicto'; end if;
  if p_note is not null and char_length(p_note)>1000 then raise exception 'admin_datos_invalidos'; end if;
  select o.id into v_matching_order from public.orders o
    where upper(btrim(o.order_number))=upper(btrim(v_request.order_number_entered))
      and lower(btrim(o.contact_email))=lower(btrim(v_request.email))
    order by o.id limit 1;
  update public.withdrawal_requests set status='ATTENDED',handled_at=now(),handled_by=p_actor,
    internal_note=nullif(btrim(p_note),''),order_id=v_matching_order where id=p_request;
  perform public.admin_write_audit(p_actor,'WITHDRAWAL_ATTEND','WITHDRAWAL_REQUEST',p_request,
    jsonb_build_object('status','PENDING'),jsonb_build_object('status','ATTENDED','order_linked',v_matching_order is not null));
end; $$;

create function public.admin_customer_update(p_actor uuid,p_customer uuid,p_version integer,p_first text,p_last text,p_phone text,
  p_document_type text default null,p_document_number text default null,p_tax_condition text default null,p_business_name text default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_customer public.customers;
begin
  perform public.admin_require_actor(p_actor,'CUSTOMERS','EDIT');
  select * into v_customer from public.customers where id=p_customer for update;
  if not found then raise exception 'admin_no_encontrado'; end if;
  if v_customer.version<>p_version then raise exception 'admin_conflicto'; end if;
  if char_length(btrim(p_first)) not between 1 and 60 or char_length(btrim(p_last)) not between 1 and 60 or char_length(btrim(p_phone)) not between 1 and 30 then raise exception 'admin_datos_invalidos'; end if;
  if (p_document_type is null) <> (p_document_number is null)
    or (p_document_type is not null and not ((p_document_type='DNI' and p_document_number ~ '^[0-9]{7,8}$') or (p_document_type='CUIT' and p_document_number ~ '^[0-9]{11}$')))
    or (p_tax_condition is not null and p_tax_condition not in ('CONSUMIDOR_FINAL','MONOTRIBUTISTA','RESPONSABLE_INSCRIPTO','EXENTO'))
    or (p_business_name is not null and char_length(btrim(p_business_name)) not between 1 and 120) then raise exception 'admin_datos_invalidos'; end if;
  update public.customers set first_name=btrim(p_first),last_name=btrim(p_last),phone=btrim(p_phone),
    document_type=p_document_type,document_number=p_document_number,tax_condition=p_tax_condition,business_name=nullif(btrim(p_business_name),''),
    version=version+1,updated_at=now() where id=p_customer;
  perform public.admin_write_audit(p_actor,'CUSTOMER_UPDATE','CUSTOMER',p_customer,
    jsonb_build_object('fields',jsonb_build_array('first_name','last_name','phone','document_type','document_number','tax_condition','business_name')),
    jsonb_build_object('fields',jsonb_build_array('first_name','last_name','phone','document_type','document_number','tax_condition','business_name')));
  return p_version+1;
end; $$;

create function public.admin_settings_update(p_actor uuid,p_version integer,p_section text,p_data jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_settings public.settings; v_keys text[];
begin
  perform public.admin_require_actor(p_actor,'SETTINGS','EDIT');
  select * into v_settings from public.settings where id=1 for update;
  if not found then raise exception 'admin_no_encontrado'; end if;
  if v_settings.version<>p_version then raise exception 'admin_conflicto'; end if;
  if jsonb_typeof(p_data)<>'object' then raise exception 'admin_datos_invalidos'; end if;
  case p_section
    when 'contacto' then
      v_keys:=array['storeName','branchName','address','phone','email','openingHours','facebookUrl','instagramUrl','whatsappNumber'];
      update public.settings set store_name=coalesce(p_data->>'storeName',store_name),branch_name=coalesce(p_data->>'branchName',branch_name),
        address=p_data->>'address',phone=p_data->>'phone',email=p_data->>'email',opening_hours=p_data->>'openingHours',
        facebook_url=p_data->>'facebookUrl',instagram_url=p_data->>'instagramUrl',whatsapp_number=p_data->>'whatsappNumber' where id=1;
    when 'mensajes' then
      v_keys:=array['whatsappGeneralTemplate','pickupText','whatsappProofTemplate','whatsappShippingTemplate'];
      update public.settings set whatsapp_general_template=p_data->>'whatsappGeneralTemplate',pickup_text=p_data->>'pickupText',
        whatsapp_proof_template=p_data->>'whatsappProofTemplate',whatsapp_shipping_template=p_data->>'whatsappShippingTemplate' where id=1;
    when 'transferencia' then
      v_keys:=array['transferAlias','transferCbu','transferHolder','transferBank','transferInstructions'];
      update public.settings set transfer_alias=p_data->>'transferAlias',transfer_cbu=p_data->>'transferCbu',transfer_holder=p_data->>'transferHolder',
        transfer_bank=p_data->>'transferBank',transfer_instructions=p_data->>'transferInstructions' where id=1;
    when 'portada' then
      v_keys:=array['heroTitle','heroSubtitle','heroButtonText','heroButtonHref'];
      update public.settings set hero_title=coalesce(p_data->>'heroTitle',hero_title),hero_subtitle=coalesce(p_data->>'heroSubtitle',hero_subtitle),
        hero_button_text=coalesce(p_data->>'heroButtonText',hero_button_text),hero_button_href=coalesce(p_data->>'heroButtonHref',hero_button_href) where id=1;
    when 'compra' then
      v_keys:=array['purchaseEnabled'];
      if jsonb_typeof(p_data->'purchaseEnabled')<>'boolean' then raise exception 'admin_datos_invalidos'; end if;
      update public.settings set purchase_enabled=(p_data->>'purchaseEnabled')::boolean where id=1;
    else raise exception 'admin_datos_invalidos';
  end case;
  update public.settings set version=version+1,updated_at=now() where id=1;
  perform public.admin_write_audit(p_actor,'SETTINGS_UPDATE','SETTINGS',null,
    jsonb_build_object('section',p_section,'fields',to_jsonb(v_keys)),jsonb_build_object('section',p_section,'fields',to_jsonb(v_keys)));
  return p_version+1;
end; $$;

-- Mantiene la firma y el contrato de idempotencia: una clave completada se devuelve antes de comprobar la pausa.
create or replace function public.create_order(p_client_request_id uuid,p_contact jsonb,p_billing jsonb,p_items jsonb,p_subtotal numeric,p_total numeric)
returns table(order_number text,public_token uuid,total numeric,ya_existia boolean)
language plpgsql security invoker set search_path = '' as $$
declare v_customer_id uuid; v_order public.orders%rowtype; v_suma numeric; v_items integer; v_enabled boolean;
begin
  if p_client_request_id is null then raise exception 'create_order: client_request_id es obligatorio' using errcode='22004'; end if;
  if p_contact is null or jsonb_typeof(p_contact)<>'object' then raise exception 'create_order: p_contact debe ser un objeto' using errcode='22023'; end if;
  if p_billing is not null and jsonb_typeof(p_billing)<>'object' then raise exception 'create_order: p_billing debe ser un objeto' using errcode='22023'; end if;
  if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'create_order: p_items debe ser una lista con al menos un ítem' using errcode='22023'; end if;
  select o.* into v_order from public.orders o where o.client_request_id=p_client_request_id;
  if found then return query select v_order.order_number,v_order.public_token,v_order.total,true; return; end if;
  select s.purchase_enabled into v_enabled from public.settings s where s.id=1 for update;
  if v_enabled is distinct from true then raise exception 'compra_pausada'; end if;
  insert into public.customers(first_name,last_name,email,phone,document_type,document_number,tax_condition,business_name)
    values(p_contact->>'first_name',p_contact->>'last_name',p_contact->>'email',p_contact->>'phone',p_billing->>'document_type',p_billing->>'document_number',p_billing->>'tax_condition',p_billing->>'business_name') on conflict(email) do nothing;
  select c.id into v_customer_id from public.customers c where c.email=p_contact->>'email';
  if v_customer_id is null then raise exception 'create_order: no se pudo resolver el cliente' using errcode='23502'; end if;
  insert into public.orders(client_request_id,customer_id,subtotal,total,contact_first_name,contact_last_name,contact_email,contact_phone,billing_document_type,billing_document_number,billing_tax_condition,billing_business_name)
    values(p_client_request_id,v_customer_id,p_subtotal,p_total,p_contact->>'first_name',p_contact->>'last_name',p_contact->>'email',p_contact->>'phone',p_billing->>'document_type',p_billing->>'document_number',p_billing->>'tax_condition',p_billing->>'business_name')
    on conflict(client_request_id) do nothing returning * into v_order;
  if not found then select o.* into v_order from public.orders o where o.client_request_id=p_client_request_id; return query select v_order.order_number,v_order.public_token,v_order.total,true; return; end if;
  insert into public.order_items(order_id,product_id,variant_id,product_name_snapshot,sku_snapshot,variant_attribute_snapshot,variant_value_snapshot,unit_cost_snapshot,vat_rate_snapshot,unit_price,quantity,subtotal)
  select v_order.id,(i->>'product_id')::uuid,(i->>'variant_id')::uuid,i->>'product_name',i->>'sku',i->>'variant_attribute',i->>'variant_value',
    (select pc.cost from public.product_costs pc where pc.product_id=(i->>'product_id')::uuid),(select p.vat_rate from public.products p where p.id=(i->>'product_id')::uuid),
    (i->>'unit_price')::numeric,(i->>'quantity')::integer,(i->>'unit_price')::numeric*(i->>'quantity')::integer from jsonb_array_elements(p_items) i;
  select coalesce(sum(oi.subtotal),0),count(*) into v_suma,v_items from public.order_items oi where oi.order_id=v_order.id;
  if v_items<>jsonb_array_length(p_items) or v_suma<>p_subtotal or v_suma<>p_total then raise exception 'create_order: la suma de los ítems no coincide con el subtotal y el total' using errcode='23514'; end if;
  return query select v_order.order_number,v_order.public_token,v_order.total,false;
end; $$;

-- Coordinación fiscal: cancelar y reservar bloquean primero la misma fila orders.
create or replace function public.arca_reservar_factura(p_actor uuid,p_order uuid,p_issuer_cuit text,p_point_of_sale integer,p_voucher_type smallint,p_last_authorized bigint,p_payload jsonb,p_new_confirmation boolean default false)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_order public.orders; v_invoice public.arca_invoices; v_attempt public.arca_invoice_attempts; v_number bigint; v_items integer; v_previous text;
begin
  perform public.admin_require_actor(p_actor,'INVOICES','CREATE');
  perform pg_advisory_xact_lock(hashtextextended(p_issuer_cuit||':'||p_point_of_sale||':'||p_voucher_type,0));
  select * into v_order from public.orders where id=p_order for update;
  if not found or v_order.payment_confirmed_at is null or v_order.status not in ('CONFIRMED','COMPLETED') then raise exception 'arca_pedido_no_facturable'; end if;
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

create or replace function public.arca_actualizar_intento(p_actor uuid,p_attempt uuid,p_status text,p_result jsonb default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare v_attempt public.arca_invoice_attempts; v_invoice public.arca_invoices; v_order_id uuid; v_order public.orders; v_latest public.arca_invoice_attempts;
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
  if v_order.status='CANCELLED' then raise exception 'arca_pedido_cancelado'; end if;
  if v_attempt.reserved_number<>v_invoice.voucher_number or v_attempt.payload is distinct from v_invoice.payload then raise exception 'arca_intento_obsoleto'; end if;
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
    if p_result->>'cae' !~ '^[0-9]{14}$' or nullif(p_result->>'cae_expires_on','') is null then raise exception 'arca_resultado_invalido'; end if;
    update public.arca_invoices set status='authorized',cae=p_result->>'cae',cae_expires_on=(p_result->>'cae_expires_on')::date,updated_at=now() where id=v_invoice.id;
  elsif p_status='rejected' then
    update public.arca_invoices set status='rejected',cae=null,cae_expires_on=null,updated_at=now() where id=v_invoice.id;
  end if;
end; $$;

-- La firma pública de consulta devuelve únicamente lo autorizado por INVOICES:VIEW.
create or replace function public.arca_consultar_factura(p_actor uuid,p_order uuid)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare v_invoice public.arca_invoices;
begin
  perform public.admin_require_actor(p_actor,'INVOICES','VIEW');
  select * into v_invoice from public.arca_invoices where order_id=p_order;
  if not found then return null; end if;
  return jsonb_build_object('invoice',to_jsonb(v_invoice),'items',coalesce((select jsonb_agg(to_jsonb(ii) order by ii.id) from public.arca_invoice_items ii where ii.invoice_id=v_invoice.id),'[]'::jsonb),'attempt',(select to_jsonb(a) from public.arca_invoice_attempts a where a.invoice_id=v_invoice.id order by a.created_at desc,a.id desc limit 1));
end; $$;

-- Privilegios: solo service_role ejecuta estas RPC de escritura.
revoke all on function public.admin_order_transition(uuid,uuid,integer,text,text) from public,anon,authenticated;
revoke all on function public.admin_withdrawal_attend(uuid,uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.admin_customer_update(uuid,uuid,integer,text,text,text,text,text,text,text) from public,anon,authenticated;
revoke all on function public.admin_settings_update(uuid,integer,text,jsonb) from public,anon,authenticated;
revoke all on function public.arca_reservar_factura(uuid,uuid,text,integer,smallint,bigint,jsonb,boolean) from public,anon,authenticated;
revoke all on function public.arca_actualizar_intento(uuid,uuid,text,jsonb) from public,anon,authenticated;
revoke all on function public.arca_consultar_factura(uuid,uuid) from public,anon,authenticated;
revoke all on function public.create_order(uuid,jsonb,jsonb,jsonb,numeric,numeric) from public,anon,authenticated;
alter function public.admin_order_transition(uuid,uuid,integer,text,text) security invoker;
alter function public.admin_order_transition(uuid,uuid,integer,text,text) set search_path = '';
alter function public.admin_withdrawal_attend(uuid,uuid,uuid,text) security invoker;
alter function public.admin_withdrawal_attend(uuid,uuid,uuid,text) set search_path = '';
alter function public.admin_customer_update(uuid,uuid,integer,text,text,text,text,text,text,text) security invoker;
alter function public.admin_customer_update(uuid,uuid,integer,text,text,text,text,text,text,text) set search_path = '';
alter function public.admin_settings_update(uuid,integer,text,jsonb) security invoker;
alter function public.admin_settings_update(uuid,integer,text,jsonb) set search_path = '';
grant execute on function public.admin_order_transition(uuid,uuid,integer,text,text) to service_role;
grant execute on function public.admin_withdrawal_attend(uuid,uuid,uuid,text) to service_role;
grant execute on function public.admin_customer_update(uuid,uuid,integer,text,text,text,text,text,text,text) to service_role;
grant execute on function public.admin_settings_update(uuid,integer,text,jsonb) to service_role;
grant execute on function public.arca_reservar_factura(uuid,uuid,text,integer,smallint,bigint,jsonb,boolean) to service_role;
grant execute on function public.arca_actualizar_intento(uuid,uuid,text,jsonb) to service_role;
grant execute on function public.arca_consultar_factura(uuid,uuid) to service_role;
grant execute on function public.create_order(uuid,jsonb,jsonb,jsonb,numeric,numeric) to service_role;

commit;
