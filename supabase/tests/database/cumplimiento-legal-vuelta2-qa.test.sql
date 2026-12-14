-- QA independiente de origen nulo, lock común y snapshot en reintentos.
-- Sólo Supabase local con todas las migraciones hasta 20261215165000; todo se revierte.
begin;
select no_plan();

create function pg_temp.queja_v2(n integer, origen text default null, sub uuid default gen_random_uuid())
returns void language sql as $$
  insert into public.complaints(submission_id,full_name,document,phone,email,message,origin_hash)
  values(sub,'Persona ficticia QA','V2-'||n,'1199'||lpad(n::text,6,'0'),
    'v2-null-'||n||'@pgtap.example','Presentación QA',origen)
$$;

-- Aislar el cupo compartido frente a datos locales previos, siempre dentro del rollback.
update public.complaints set created_at=clock_timestamp()-interval '2 hours'
where origin_hash is null and created_at>clock_timestamp()-interval '1 hour';
select pg_temp.queja_v2(g) from generate_series(1,30) g;
select is((select count(*) from public.complaints where email like 'v2-null-%@pgtap.example'),
  30::bigint,'H-01: 30 contactos diferentes entran en el origen nulo compartido');
select throws_ok($$select pg_temp.queja_v2(31)$$,'P0001','legal_intake_limit',
  'H-01: NULL no elude el límite; el alta 31 se rechaza');
select lives_ok($$select pg_temp.queja_v2(32,repeat('a',64))$$,
  'H-01: agotar NULL no bloquea un origen identificado diferente');
select ok(exists(select 1 from pg_locks where pid=pg_backend_pid() and locktype='advisory'
  and classid=165000 and objid=1 and objsubid=2 and mode='ExclusiveLock' and granted),
  'H-01: la transacción conserva el mismo lock global de dos claves');

-- La deduplicación precede al cupo incluso cuando ya está agotado.
select lives_ok($$select pg_temp.queja_v2(1,null,
  (select submission_id from public.complaints where email='v2-null-1@pgtap.example'))$$,
  'H-01: reintentar la misma clave no falla por el cupo completo');
select is((select count(*) from public.complaints where email='v2-null-1@pgtap.example'),1::bigint,
  'H-01: el reintento no agrega una queja');
select is((select count(*) from public.legal_receipts r join public.complaints c on c.id=r.complaint_id
  where c.email='v2-null-1@pgtap.example'),1::bigint,'H-01: tampoco agrega una constancia');

update public.complaints set created_at=clock_timestamp()-interval '2 hours'
where email like 'v2-null-%@pgtap.example';
select lives_ok($$select pg_temp.queja_v2(33)$$,'H-01: el cupo NULL se recupera al vencer la ventana');
select ok((select origin_hash is null from public.complaints where email='v2-null-32@pgtap.example'),
  'H-01: una alta posterior borra el hash de origen vencido');

insert into auth.users(id,aud,role,email) values
 ('fc000000-0000-4000-8000-000000000001','authenticated','authenticated','v2-fiscal@pgtap.example');
insert into public.admin_profiles(id,email,full_name,role_id,must_change_password)
select 'fc000000-0000-4000-8000-000000000001','v2-fiscal@pgtap.example','Admin ficticio QA',id,false
from public.roles where code='SUPER_ADMIN';
insert into public.customers(id,first_name,last_name,email,phone) values
 ('fc000000-0000-4000-8000-000000000002','Persona','Ficticia','v2-fiscal-cliente@pgtap.example','1100000000');
insert into public.orders(id,client_request_id,customer_id,order_number,status,subtotal,total,
 contact_first_name,contact_last_name,contact_email,contact_phone,payment_confirmed_at)
values('fc000000-0000-4000-8000-000000000003',gen_random_uuid(),'fc000000-0000-4000-8000-000000000002',
 'LB-96969696','CONFIRMED',121,121,'Persona','Ficticia','v2-fiscal-cliente@pgtap.example','1100000000',now());
insert into public.order_items(order_id,product_name_snapshot,unit_price,quantity,subtotal,vat_rate_snapshot)
values('fc000000-0000-4000-8000-000000000003','Producto ficticio QA',121,1,121,21);

create function pg_temp.reserva_v2() returns jsonb language sql as $$
select public.arca_reservar_factura('fc000000-0000-4000-8000-000000000001',
 'fc000000-0000-4000-8000-000000000003','20123456786',99994,6::smallint,0,
 jsonb_build_object('total',121,'issuerCondition','RESPONSABLE_INSCRIPTO','items',
 jsonb_build_array(jsonb_build_object('order_item_id',id,'description','Producto ficticio QA',
 'quantity',1,'original_vat_rate',21,'applied_vat_rate',21,'subtotal',121,
 'taxable_base',100,'vat_amount',21,'exempt_amount',0))),false)
from public.order_items where order_id='fc000000-0000-4000-8000-000000000003'
$$;
create temp table reservas_v2(n integer primary key, datos jsonb);
grant select,insert on table pg_temp.reservas_v2 to service_role;

update public.legal_settings set business_name='Emisor intento 1 QA',commercial_address='Domicilio 1 QA' where id=1;
set local role service_role;
insert into pg_temp.reservas_v2 values(1,pg_temp.reserva_v2());
select is((select issuer_snapshot->>'business_name' from public.arca_invoices
 where id=(select (datos->>'invoice_id')::uuid from pg_temp.reservas_v2 where n=1)),
 'Emisor intento 1 QA','H-04: la reserva captura la configuración original');
select public.arca_actualizar_intento('fc000000-0000-4000-8000-000000000001',
 (select (datos->>'attempt_id')::uuid from pg_temp.reservas_v2 where n=1),'rejected','{}'::jsonb);
-- Las RPC reales usan transacciones separadas. Evitar empatar created_at en este test transaccional.
update public.arca_invoice_attempts set created_at=now()-interval '1 minute'
where id=(select (datos->>'attempt_id')::uuid from pg_temp.reservas_v2 where n=1);
update public.legal_settings set business_name='Emisor intento 2 QA',commercial_address='Domicilio 2 QA' where id=1;
insert into pg_temp.reservas_v2 values(2,pg_temp.reserva_v2());
select is((select issuer_snapshot->>'business_name' from public.arca_invoices
 where id=(select (datos->>'invoice_id')::uuid from pg_temp.reservas_v2 where n=2)),
 'Emisor intento 2 QA','H-04: rejected -> reserved captura la configuración nueva');
select is((select issuer_snapshot->>'business_name' from public.arca_invoice_attempts
 where id=(select (datos->>'attempt_id')::uuid from pg_temp.reservas_v2 where n=1)),
 'Emisor intento 1 QA','H-04: el intento rechazado conserva la copia anterior');
select is((select issuer_snapshot->>'business_name' from public.arca_invoice_attempts
 where id=(select (datos->>'attempt_id')::uuid from pg_temp.reservas_v2 where n=2)),
 'Emisor intento 2 QA','H-04: el intento nuevo hereda la copia de la nueva reserva');
select is((select datos->>'invoice_id' from pg_temp.reservas_v2 where n=1),
 (select datos->>'invoice_id' from pg_temp.reservas_v2 where n=2),'H-04: el reintento usa la misma factura');

update public.legal_settings set business_name='Emisor posterior QA' where id=1;
select public.arca_actualizar_intento('fc000000-0000-4000-8000-000000000001',
 (select (datos->>'attempt_id')::uuid from pg_temp.reservas_v2 where n=2),'authorized',
 '{"cae":"12345678901234","cae_expires_on":"2026-12-31"}'::jsonb);
select is((select issuer_snapshot->>'business_name' from public.arca_invoices
 where id=(select (datos->>'invoice_id')::uuid from pg_temp.reservas_v2 where n=2)),
 'Emisor intento 2 QA','H-04: autorizar/conciliar no recaptura Configuración');
update public.arca_invoice_attempts set issuer_snapshot='{}'::jsonb
where id=(select (datos->>'attempt_id')::uuid from pg_temp.reservas_v2 where n=2);
select is((select issuer_snapshot->>'business_name' from public.arca_invoice_attempts
 where id=(select (datos->>'attempt_id')::uuid from pg_temp.reservas_v2 where n=2)),
 'Emisor intento 2 QA','H-04: una actualización de issuer_snapshot del intento conserva el original');
select ok((select not(payload ? 'issuer_snapshot') from public.arca_invoice_attempts
 where id=(select (datos->>'attempt_id')::uuid from pg_temp.reservas_v2 where n=2)),
 'H-04: la copia no altera el payload usado por conciliación');
reset role;
select * from finish();
rollback;
