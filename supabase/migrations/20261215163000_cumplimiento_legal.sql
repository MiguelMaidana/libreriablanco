begin;

alter table public.permissions drop constraint permissions_modulo_valido;
alter table public.permissions add constraint permissions_modulo_valido check
 (module in ('PRODUCTS','PRICES','CATEGORIES','ORDERS','CUSTOMERS','SETTINGS','USERS_ROLES','INVOICES','COMPLAINTS'));
alter table public.permissions add constraint complaints_actions check
 (module <> 'COMPLAINTS' or action in ('VIEW','EDIT'));
insert into public.permissions(module,action) values ('COMPLAINTS','VIEW'),('COMPLAINTS','EDIT');
alter table public.role_permissions disable trigger role_permissions_proteger_sistema;
insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where r.code='SUPER_ADMIN' and p.module='COMPLAINTS';
alter table public.role_permissions enable trigger role_permissions_proteger_sistema;
do $$ begin
 if not exists(select from pg_trigger where tgrelid='public.role_permissions'::regclass
   and tgname='role_permissions_proteger_sistema' and tgenabled='O') then raise exception 'proteccion_roles'; end if;
end;
$$;

alter table public.audit_logs drop constraint audit_logs_accion_valida;
alter table public.audit_logs add constraint audit_logs_accion_valida check (action in (
  'USER_CREATE','USER_UPDATE','USER_ROLE_CHANGE','USER_DISABLE','USER_ENABLE','USER_TEMP_PASSWORD_SET','USER_PASSWORD_CHANGED','USER_AUTH_STEP_FAILED',
  'ROLE_CREATE','ROLE_UPDATE','ROLE_PERMISSIONS_CHANGE','ROLE_DISABLE','ROLE_ENABLE',
  'PRODUCT_CREATE','PRODUCT_UPDATE','PRODUCT_DISABLE','PRODUCT_ENABLE','PRODUCT_DELETE','PRODUCT_PUBLISH_CHANGE','PRODUCT_AVAILABILITY_CHANGE','PRODUCT_FEATURED_CHANGE','PRODUCT_NEW_CHANGE','PRODUCT_IMPORT',
  'CATEGORY_CREATE','CATEGORY_UPDATE','CATEGORY_REORDER','CATEGORY_DISABLE','CATEGORY_ENABLE','CATEGORY_DELETE',
  'ORDER_STATUS_CHANGE','WITHDRAWAL_ATTEND','CUSTOMER_UPDATE','SETTINGS_UPDATE','ORDER_REFUND_CREATE','ORDER_REFUND_COMPLETE','ORDER_REFUND_MP_COMPLETE','COMPLAINT_REPLY','RECEIPT_RETRY'));
alter table public.audit_logs drop constraint audit_logs_entidad_valida;
alter table public.audit_logs add constraint audit_logs_entidad_valida check (entity_type in ('ADMIN_USER','ROLE','PRODUCT','CATEGORY','PRODUCT_IMPORT','ORDER','WITHDRAWAL_REQUEST','CUSTOMER','SETTINGS','ORDER_REFUND','COMPLAINT','LEGAL_RECEIPT'));

create or replace view public.catalog_products
with (security_invoker = true) as
select
  p.id,
  p.slug,
  p.name,
  p.brand,
  p.description,
  p.sku,
  p.image_path,
  p.price,
  p.promo_price,
  p.category_id,
  c.slug as category_slug,
  c.name as category_name,
  c.icon as category_icon,
  p.is_new,
  p.is_featured,
  p.featured_order,
  p.created_at,
  case
    when p.promo_price is not null and p.promo_price < p.price then p.promo_price
    else p.price
  end as effective_price,
  (p.promo_price is not null and p.promo_price < p.price) as is_offer,
  case
    when exists (select 1 from public.product_variants v where v.product_id = p.id)
      then exists (select 1 from public.product_variants v where v.product_id = p.id and v.is_available)
    else p.is_available
  end as is_available,
  exists (select 1 from public.product_variants v where v.product_id = p.id) as has_variants,
  lower(extensions.unaccent(concat_ws(' ', p.name, p.brand, p.sku, c.name, p.author, p.publisher, p.isbn))) as search_text,
  lower(extensions.unaccent(p.name)) as name_sort,
  p.author,
  p.publisher,
  p.isbn,
  p.vat_rate,
  round(least(p.price,p.promo_price)*100/(100+p.vat_rate),2) as national_net_price
from public.products p
join public.categories c on c.id = p.category_id;

create table public.legal_settings (
 id integer primary key check(id=1), version integer not null default 1,
 business_name text not null check(length(btrim(business_name)) between 1 and 160),
 tax_id text not null check(tax_id='(ejemplo)' or tax_id ~ '^[0-9]{11}$'),
 address text not null check(length(btrim(address)) between 1 and 200),
 area text not null check(length(btrim(area)) between 1 and 120),
 fiscal_url text check(length(fiscal_url)<=1024),
 reviews jsonb not null default '{}'
);
insert into public.legal_settings(id,business_name,tax_id,address,area)
 values(1,'Librería (ejemplo)','(ejemplo)','Domicilio legal (ejemplo)','Atención al consumidor (ejemplo)');
create table public.non_working_days (
 day date primary key, reason text not null check(length(btrim(reason)) between 1 and 120),
 source text not null check(length(btrim(source)) between 1 and 300),
 year integer generated always as (extract(year from day)::integer) stored,
 revised_at timestamptz not null default now()
);
-- Ley 27.399, arts. 1 y 6. Años pendientes de cotejo anual en el panel.
-- 20/11/2027 es sábado. No presumir traslado sin resolución (Decreto 614/2025).
insert into public.non_working_days(day,reason,source)
select d::date,n,'https://www.argentina.gob.ar/normativa/nacional/ley-27399-281835/texto'
from (values
 ('2026-01-01','Año Nuevo'),
 ('2026-02-16','Carnaval'),
 ('2026-02-17','Carnaval'),
 ('2026-03-24','Día de la Memoria'),
 ('2026-04-02','Malvinas'),
 ('2026-04-03','Viernes Santo'),
 ('2026-05-01','Día del Trabajador'),
 ('2026-05-25','Revolución de Mayo'),
 ('2026-06-15','Güemes'),
 ('2026-06-20','Belgrano'),
 ('2026-07-09','Independencia'),
 ('2026-08-17','San Martín'),
 ('2026-10-12','Diversidad Cultural'),
 ('2026-11-23','Soberanía Nacional'),
 ('2026-12-08','Inmaculada Concepción'),
 ('2026-12-25','Navidad'),
 ('2027-01-01','Año Nuevo'),
 ('2027-02-08','Carnaval'),
 ('2027-02-09','Carnaval'),
 ('2027-03-24','Día de la Memoria'),
 ('2027-04-02','Malvinas'),
 ('2027-03-26','Viernes Santo'),
 ('2027-05-01','Día del Trabajador'),
 ('2027-05-25','Revolución de Mayo'),
 ('2027-06-21','Güemes'),
 ('2027-06-20','Belgrano'),
 ('2027-07-09','Independencia'),
 ('2027-08-16','San Martín'),
 ('2027-10-11','Diversidad Cultural'),
 ('2027-11-20','Soberanía Nacional'),
 ('2027-12-08','Inmaculada Concepción'),
 ('2027-12-25','Navidad')
) v(d,n);

create table public.complaints (
 id uuid primary key default gen_random_uuid(), submission_id uuid not null unique,
 full_name text not null check(length(btrim(full_name)) between 2 and 150),
 document text not null check(length(document) between 3 and 30),
 phone text not null check(length(phone) between 6 and 40),
 email text not null check(length(email) between 3 and 254),
 message text not null check(length(btrim(message)) between 1 and 5000),
 created_at timestamptz not null default now(), version integer not null default 1,
 status text not null default 'pending', replied_at timestamptz,
 replied_by uuid references public.admin_profiles(id), deadline date, deadline_provisional boolean not null default false,
 check ((status='pending' and replied_at is null and replied_by is null and deadline is null)
 or (status='answered' and replied_at is not null and replied_at>=created_at and replied_by is not null and deadline is not null))
);
create index complaints_created on public.complaints(created_at desc,id);
create table public.legal_receipts (
 id uuid primary key default gen_random_uuid(),
 complaint_id uuid unique references public.complaints(id) on delete cascade,
 withdrawal_id uuid unique references public.withdrawal_requests(id) on delete cascade,
 check(num_nonnulls(complaint_id,withdrawal_id)=1),
 state text not null default 'pending' check(state in ('pending','sending','accepted','failed','uncertain')),
 attempt integer not null default 0, updated_at timestamptz not null default now(),
 recipient_hash bytea not null
);
create index receipt_limit on public.legal_receipts(recipient_hash,updated_at);
alter table public.legal_settings enable row level security;
revoke all on public.legal_settings from public,anon,authenticated;
grant select,insert,update,delete on public.legal_settings to service_role;
alter table public.non_working_days enable row level security;
revoke all on public.non_working_days from public,anon,authenticated;
grant select,insert,update,delete on public.non_working_days to service_role;
alter table public.complaints enable row level security;
revoke all on public.complaints from public,anon,authenticated;
grant select,insert,update,delete on public.complaints to service_role;
alter table public.legal_receipts enable row level security;
revoke all on public.legal_receipts from public,anon,authenticated;
grant select,insert,update,delete on public.legal_receipts to service_role;

create function public.legal_receipt_insert() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 insert into public.legal_receipts(complaint_id,withdrawal_id,recipient_hash)
 values(case when tg_table_name='complaints' then new.id end,
 case when tg_table_name='withdrawal_requests' then new.id end,sha256(convert_to(lower(trim(new.email)),'UTF8')));
 return new;
end;
$$;
create trigger receipt_complaint after insert on public.complaints for each row execute function public.legal_receipt_insert();
create trigger receipt_withdrawal after insert on public.withdrawal_requests for each row execute function public.legal_receipt_insert();

create function public.legal_update(p_actor uuid,p_version integer,p_data jsonb)
returns void language plpgsql security invoker set search_path='' as $$
declare op text:=p_data->>'op'; d date; y text;
begin
 perform public.admin_require_actor(p_actor,'SETTINGS','EDIT');
 update public.legal_settings set version=version+1 where id=1 and version=p_version;
 if not found then raise exception 'conflicto'; end if;
 if op='identity' then
  if coalesce(p_data->>'fiscal_url','')<>'' and p_data->>'fiscal_url' !~ '^https://qr[.](afip|arca)[.]gob[.]ar/[?][A-Za-z0-9_=+%&/-]+$' then
   raise exception 'enlace_fiscal';
  end if;
  update public.legal_settings set business_name=p_data->>'business_name',tax_id=p_data->>'tax_id',
   address=p_data->>'address',area=p_data->>'area',fiscal_url=nullif(p_data->>'fiscal_url','') where id=1;
 elsif op='review' and p_data->>'year' ~ '^20[0-9]{2}$'
  and p_data->>'source' ~ '^https://(www[.])?(argentina|boletinoficial)[.]gob[.]ar/.+'
  and exists(select from public.non_working_days where year=(p_data->>'year')::integer) then
  update public.legal_settings set reviews=reviews||jsonb_build_object(p_data->>'year',jsonb_build_object('source',p_data->>'source','at',now())) where id=1;
 elsif op in ('save','remove') then
  d:=(p_data->>'day')::date;
  y:=extract(year from d)::text;
  if op='remove' then
   delete from public.non_working_days where day=d;
   if not found then raise exception 'fecha'; end if;
  else
   insert into public.non_working_days(day,reason,source) values(d,p_data->>'reason',p_data->>'source')
    on conflict(day) do update set reason=excluded.reason,source=excluded.source,revised_at=now();
  end if;
  update public.legal_settings set reviews=reviews-y where id=1;
 else raise exception 'operacion'; end if;
 perform public.admin_write_audit(p_actor,'SETTINGS_UPDATE','SETTINGS',null,
 jsonb_build_object('version',p_version),jsonb_build_object('section','legal','op',op,'day',d,'year',p_data->>'year'));
end;
$$;

create function public.legal_reply(p_actor uuid,p_id uuid,p_version integer,p_at timestamptz,p_deadline date,p_calendar integer,p_provisional boolean)
returns void language plpgsql security invoker set search_path='' as $$
begin
 perform public.admin_require_actor(p_actor,'COMPLAINTS','EDIT');
 perform 1 from public.legal_settings where version=p_calendar for share;
 if not found then raise exception 'calendario'; end if;
 update public.complaints set replied_at=p_at,replied_by=p_actor,status='answered',version=version+1,deadline=p_deadline,deadline_provisional=p_provisional
 where id=p_id and version=p_version and status='pending' and p_at<=now();
 if not found then raise exception 'conflicto'; end if;
 perform public.admin_write_audit(p_actor,'COMPLAINT_REPLY','COMPLAINT',p_id,null,jsonb_build_object('status','answered'));
end;
$$;

create function public.legal_claim(p_id uuid,p_actor uuid,p_attempt integer,p_checked boolean)
returns integer language plpgsql security invoker set search_path='' as $$
declare r public.legal_receipts;
begin
 select * into r from public.legal_receipts where id=p_id for update;
 if not found or r.attempt is distinct from p_attempt or r.state='accepted' then return null; end if;
 if p_actor is null then
  if r.state<>'pending' then return null; end if;
 else
  perform public.admin_require_actor(p_actor,case when r.complaint_id is null then 'ORDERS' else 'COMPLAINTS' end,'EDIT');
  if r.state in ('pending','sending') and r.updated_at>now()-interval '5 minutes' then return null; end if;
  if r.state in ('uncertain','sending') and p_checked is not true then return null; end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(encode(r.recipient_hash,'hex'),0));
 if (select count(*) from public.legal_receipts where recipient_hash=r.recipient_hash and id<>r.id
     and state in ('sending','accepted','uncertain') and updated_at>now()-interval '1 hour')>=5 then
  update public.legal_receipts set state='failed',updated_at=now() where id=p_id;
  return null;
 end if;
 update public.legal_receipts set state='sending',attempt=attempt+1,updated_at=now() where id=p_id;
 if p_actor is not null then
  perform public.admin_write_audit(p_actor,'RECEIPT_RETRY','LEGAL_RECEIPT',p_id,null,jsonb_build_object('attempt',r.attempt+1));
 end if;
 return r.attempt+1;
end;
$$;

revoke all on function public.legal_receipt_insert() from public,anon,authenticated;
grant execute on function public.legal_receipt_insert() to service_role;
revoke all on function public.legal_claim(uuid,uuid,integer,boolean) from public,anon,authenticated;
grant execute on function public.legal_claim(uuid,uuid,integer,boolean) to service_role;
revoke all on function public.legal_reply(uuid,uuid,integer,timestamptz,date,integer,boolean) from public,anon,authenticated;
grant execute on function public.legal_reply(uuid,uuid,integer,timestamptz,date,integer,boolean) to service_role;
revoke all on function public.legal_update(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.legal_update(uuid,integer,jsonb) to service_role;
commit;
