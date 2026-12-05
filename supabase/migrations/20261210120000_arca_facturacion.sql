begin;

-- Dependencia: la migración D-18 de admin-catalogo, que agrega vat_rate_snapshot.
alter table public.permissions drop constraint permissions_modulo_valido;
alter table public.permissions add constraint permissions_modulo_valido
  check (module in ('PRODUCTS', 'PRICES', 'CATEGORIES', 'ORDERS', 'CUSTOMERS', 'SETTINGS', 'USERS_ROLES', 'INVOICES'));
alter table public.permissions add constraint permissions_invoices_acciones
  check (module <> 'INVOICES' or action in ('VIEW', 'CREATE'));

insert into public.permissions (module, action)
values ('INVOICES', 'VIEW'), ('INVOICES', 'CREATE');

alter table public.role_permissions disable trigger role_permissions_proteger_sistema;
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.code = 'SUPER_ADMIN' and p.module = 'INVOICES' and p.action in ('VIEW', 'CREATE');
alter table public.role_permissions enable trigger role_permissions_proteger_sistema;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgrelid = 'public.role_permissions'::regclass
      and tgname = 'role_permissions_proteger_sistema' and tgenabled = 'O'
  ) then
    raise exception 'El trigger de protección de SUPER_ADMIN debe quedar habilitado';
  end if;
  if (select count(*) from public.role_permissions rp
      join public.roles r on r.id = rp.role_id
      join public.permissions p on p.id = rp.permission_id
      where r.code = 'SUPER_ADMIN' and p.module = 'INVOICES') <> 2 then
    raise exception 'SUPER_ADMIN debe tener Ver y Emitir de Facturación';
  end if;
end;
$$;

create table public.arca_invoices (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id),
  issuer_cuit text not null check (issuer_cuit ~ '^[0-9]{11}$'),
  point_of_sale integer not null check (point_of_sale between 1 and 99999),
  voucher_type smallint not null check (voucher_type in (1, 6, 11)),
  voucher_number bigint,
  status text not null check (status in ('reserved', 'uncertain', 'authorized', 'rejected', 'requires_review')),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  cae text check (cae is null or cae ~ '^[0-9]{14}$'),
  cae_expires_on date,
  total numeric(12,2) not null check (total >= 0),
  created_by uuid not null references public.admin_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint arca_invoices_cae_estado check ((status = 'authorized') = (cae is not null and cae_expires_on is not null))
);

create unique index arca_invoices_numero_serie_unico
  on public.arca_invoices (issuer_cuit, point_of_sale, voucher_type, voucher_number)
  where voucher_number is not null;

create table public.arca_invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.arca_invoices(id) on delete cascade,
  order_item_id uuid not null references public.order_items(id),
  description text not null,
  quantity integer not null check (quantity between 1 and 99),
  original_vat_rate numeric(4,2) not null check (original_vat_rate in (21, 10.5, 0)),
  applied_vat_rate numeric(4,2) not null check (applied_vat_rate in (21, 10.5, 0)),
  subtotal numeric(12,2) not null check (subtotal >= 0),
  taxable_base numeric(12,2) not null check (taxable_base >= 0),
  vat_amount numeric(12,2) not null check (vat_amount >= 0),
  exempt_amount numeric(12,2) not null check (exempt_amount >= 0),
  unique (invoice_id, order_item_id),
  check (subtotal = taxable_base + vat_amount + exempt_amount)
);

create table public.arca_invoice_attempts (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.arca_invoices(id) on delete cascade,
  status text not null check (status in ('reserved', 'uncertain', 'authorized', 'rejected', 'absent', 'occupied', 'requires_review')),
  reserved_number bigint not null check (reserved_number > 0),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  resolution jsonb,
  created_by uuid not null references public.admin_profiles(id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create unique index arca_invoice_attempts_serie_abierta
  on public.arca_invoice_attempts (invoice_id, reserved_number)
  where status in ('reserved', 'uncertain', 'requires_review');

alter table public.arca_invoices enable row level security;
alter table public.arca_invoice_items enable row level security;
alter table public.arca_invoice_attempts enable row level security;
revoke all on public.arca_invoices, public.arca_invoice_items, public.arca_invoice_attempts from public, anon, authenticated;
grant select, insert, update on public.arca_invoices, public.arca_invoice_items, public.arca_invoice_attempts to service_role;

create function public.arca_reservar_factura(
  p_actor uuid, p_order uuid, p_issuer_cuit text, p_point_of_sale integer, p_voucher_type smallint,
  p_last_authorized bigint, p_payload jsonb, p_new_confirmation boolean default false
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_order public.orders;
  v_invoice public.arca_invoices;
  v_attempt public.arca_invoice_attempts;
  v_number bigint;
  v_items integer;
begin
  perform public.admin_require_actor(p_actor, 'INVOICES', 'CREATE');
  perform pg_advisory_xact_lock(hashtextextended(p_issuer_cuit || ':' || p_point_of_sale || ':' || p_voucher_type, 0));
  select * into v_order from public.orders where id = p_order for update;
  if not found or v_order.payment_confirmed_at is null then raise exception 'admin_no_encontrado'; end if;
  if p_payload is null or jsonb_typeof(p_payload -> 'items') <> 'array' then raise exception 'arca_payload_invalido'; end if;
  if exists (select 1 from public.order_items oi where oi.order_id = p_order and oi.vat_rate_snapshot is null) then
    raise exception 'arca_snapshot_faltante';
  end if;
  select count(*) into v_items from public.order_items where order_id = p_order;
  if v_items = 0 or v_items <> jsonb_array_length(p_payload -> 'items') then raise exception 'arca_items_incoherentes'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_payload -> 'items') i
    left join public.order_items oi on oi.id = (i ->> 'order_item_id')::uuid and oi.order_id = p_order
    where oi.id is null or oi.vat_rate_snapshot::numeric <> (i ->> 'original_vat_rate')::numeric
      or (i ->> 'applied_vat_rate')::numeric not in (21, 10.5, 0)
  ) then raise exception 'arca_items_incoherentes'; end if;
  if (p_payload ->> 'total')::numeric <> v_order.total then raise exception 'arca_total_incoherente'; end if;

  select * into v_invoice from public.arca_invoices where order_id = p_order for update;
  if found and v_invoice.status = 'authorized' then raise exception 'arca_ya_autorizada'; end if;
  if found and v_invoice.status in ('uncertain', 'requires_review') then
    if not p_new_confirmation then raise exception 'arca_requiere_confirmacion'; end if;
    select * into v_attempt from public.arca_invoice_attempts
      where invoice_id = v_invoice.id order by created_at desc limit 1 for update;
    if v_attempt.status not in ('absent', 'occupied') then raise exception 'arca_reconciliacion_pendiente'; end if;
  end if;
  if exists (
    select 1 from public.arca_invoice_attempts a
    join public.arca_invoices i on i.id = a.invoice_id
    where i.issuer_cuit = p_issuer_cuit and i.point_of_sale = p_point_of_sale and i.voucher_type = p_voucher_type
      and a.status in ('reserved', 'uncertain', 'requires_review')
  ) then raise exception 'arca_serie_ocupada'; end if;

  v_number := p_last_authorized + 1;
  if v_invoice.id is null then
    insert into public.arca_invoices (order_id, issuer_cuit, point_of_sale, voucher_type, voucher_number, status, payload, total, created_by)
    values (p_order, p_issuer_cuit, p_point_of_sale, p_voucher_type, v_number, 'reserved', p_payload, v_order.total, p_actor)
    returning * into v_invoice;
  else
    update public.arca_invoices set issuer_cuit = p_issuer_cuit, point_of_sale = p_point_of_sale,
      voucher_type = p_voucher_type, voucher_number = v_number, status = 'reserved', payload = p_payload,
      total = v_order.total, created_by = p_actor, updated_at = now()
    where id = v_invoice.id returning * into v_invoice;
  end if;
  insert into public.arca_invoice_items
    (invoice_id, order_item_id, description, quantity, original_vat_rate, applied_vat_rate, subtotal, taxable_base, vat_amount, exempt_amount)
  select v_invoice.id, (i ->> 'order_item_id')::uuid, i ->> 'description', (i ->> 'quantity')::integer,
    (i ->> 'original_vat_rate')::numeric, (i ->> 'applied_vat_rate')::numeric,
    (i ->> 'subtotal')::numeric, (i ->> 'taxable_base')::numeric, (i ->> 'vat_amount')::numeric, (i ->> 'exempt_amount')::numeric
  from jsonb_array_elements(p_payload -> 'items') i
  on conflict (invoice_id, order_item_id) do update set original_vat_rate = excluded.original_vat_rate,
    applied_vat_rate = excluded.applied_vat_rate, subtotal = excluded.subtotal, taxable_base = excluded.taxable_base,
    vat_amount = excluded.vat_amount, exempt_amount = excluded.exempt_amount;
  insert into public.arca_invoice_attempts (invoice_id, status, reserved_number, payload, created_by)
    values (v_invoice.id, 'reserved', v_number, p_payload, p_actor) returning * into v_attempt;
  return jsonb_build_object('invoice_id', v_invoice.id, 'attempt_id', v_attempt.id, 'number', v_number);
end;
$$;

create function public.arca_actualizar_intento(p_actor uuid, p_attempt uuid, p_status text, p_result jsonb default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare v_attempt public.arca_invoice_attempts; v_invoice public.arca_invoices;
begin
  perform public.admin_require_actor(p_actor, 'INVOICES', 'CREATE');
  if p_status not in ('uncertain', 'authorized', 'rejected', 'absent', 'occupied', 'requires_review') then raise exception 'arca_estado_invalido'; end if;
  select * into v_attempt from public.arca_invoice_attempts where id = p_attempt for update;
  if not found then raise exception 'admin_no_encontrado'; end if;
  select * into v_invoice from public.arca_invoices where id = v_attempt.invoice_id for update;
  update public.arca_invoice_attempts set status = p_status, resolution = p_result, resolved_at = now() where id = p_attempt;
  if p_status in ('uncertain', 'requires_review', 'occupied') then
    update public.arca_invoices set status = case when p_status = 'occupied' then 'requires_review' else p_status end, updated_at = now() where id = v_invoice.id;
  elsif p_status in ('authorized', 'rejected') then
    update public.arca_invoices set status = p_status, cae = p_result ->> 'cae', cae_expires_on = nullif(p_result ->> 'cae_expires_on', '')::date,
      updated_at = now() where id = v_invoice.id;
  end if;
end;
$$;

create function public.arca_consultar_factura(p_actor uuid, p_order uuid)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare v_invoice public.arca_invoices;
begin
  perform public.admin_require_actor(p_actor, 'INVOICES', 'VIEW');
  select * into v_invoice from public.arca_invoices where order_id = p_order;
  if not found then return null; end if;
  return jsonb_build_object('invoice', to_jsonb(v_invoice), 'items',
    coalesce((select jsonb_agg(to_jsonb(ii) order by ii.id) from public.arca_invoice_items ii where ii.invoice_id = v_invoice.id), '[]'::jsonb),
    'attempt', (select to_jsonb(a) from public.arca_invoice_attempts a where a.invoice_id = v_invoice.id order by a.created_at desc limit 1));
end;
$$;

revoke all on function public.arca_reservar_factura(uuid, uuid, text, integer, smallint, bigint, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.arca_actualizar_intento(uuid, uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.arca_consultar_factura(uuid, uuid) from public, anon, authenticated;
grant execute on function public.arca_reservar_factura(uuid, uuid, text, integer, smallint, bigint, jsonb, boolean) to service_role;
grant execute on function public.arca_actualizar_intento(uuid, uuid, text, jsonb) to service_role;
grant execute on function public.arca_consultar_factura(uuid, uuid) to service_role;

commit;
