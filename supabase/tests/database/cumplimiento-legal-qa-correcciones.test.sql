-- Correcciones del QA de cumplimiento-legal: límite de altas del libro de quejas (H-01) y copia del emisor (H-04).
-- Solo Supabase local.
begin;
select plan(11);

create function pg_temp.queja(p_email text, p_tel text, p_doc text, p_origen text, p_sub uuid default gen_random_uuid())
returns void language sql as $$
 insert into public.complaints(submission_id,full_name,document,phone,email,message,origin_hash)
 values (p_sub,'Persona Prueba',p_doc,p_tel,p_email,'Texto de prueba',encode(sha256(convert_to(p_origen,'UTF8')),'hex'))
$$;

-- H-01: tres altas por hora por email, teléfono o documento.
select pg_temp.queja('limite@pgtap.example','1100000001','30000001','origen-a');
select pg_temp.queja('limite@pgtap.example','1100000002','30000002','origen-a');
select pg_temp.queja('limite@pgtap.example','1100000003','30000003','origen-a');
select throws_ok($$select pg_temp.queja(' LIMITE@pgtap.example ','1100000004','30000004','origen-a')$$,
 'P0001','legal_intake_limit','La cuarta alta con el mismo email (normalizado) se rechaza antes de guardar');
select is((select count(*)::int from public.complaints where lower(btrim(email))='limite@pgtap.example'),3,
 'No se guarda la alta rechazada');
select lives_ok($$select pg_temp.queja('otro@pgtap.example','1100000005','30000005','origen-a')$$,
 'Otro consumidor del mismo origen puede presentar');
select pg_temp.queja('tel1@pgtap.example','11 2000-0001','40000001','origen-b');
select pg_temp.queja('tel2@pgtap.example','1120000001','40000002','origen-b');
select pg_temp.queja('tel3@pgtap.example','(11) 2000 0001','40000003','origen-b');
select throws_ok($$select pg_temp.queja('tel4@pgtap.example','+11 2000 0001','40000004','origen-b')$$,
 'P0001','legal_intake_limit','El teléfono se compara solo por dígitos');
select pg_temp.queja('doc1@pgtap.example','1130000001','20.111.222','origen-c');
select pg_temp.queja('doc2@pgtap.example','1130000002','20111222','origen-c');
select pg_temp.queja('doc3@pgtap.example','1130000003','20-111-222','origen-c');
select throws_ok($$select pg_temp.queja('doc4@pgtap.example','1130000004','20 111 222','origen-c')$$,
 'P0001','legal_intake_limit','El documento se compara sin puntos, guiones ni espacios');

-- Reenvío del mismo formulario: se deduplica sin error ni nueva fila.
select lives_ok($$select pg_temp.queja('dedup@pgtap.example','1140000001','50000001','origen-d',
 'fb000000-0000-4000-8000-000000000001')$$,'Primera presentación');
select lives_ok($$select pg_temp.queja('dedup@pgtap.example','1140000001','50000001','origen-d',
 'fb000000-0000-4000-8000-000000000001')$$,'El mismo envío repetido no falla');
select is((select count(*)::int from public.complaints where submission_id='fb000000-0000-4000-8000-000000000001'),1,
 'y no duplica la queja');

-- Tope de 30 por origen (dos ya usadas por origen-a con contactos distintos: limite x3 + otro = 4).
select pg_temp.queja('origen'||g||'@pgtap.example','115'||lpad(g::text,7,'0'),'6'||lpad(g::text,7,'0'),'origen-a')
 from generate_series(1,26) g;
select throws_ok($$select pg_temp.queja('origen31@pgtap.example','1159999999','69999999','origen-a')$$,
 'P0001','legal_intake_limit','La alta 31 del mismo origen en una hora se rechaza');

-- Fuera de la ventana de una hora vuelve a aceptar.
update public.complaints set created_at = now() - interval '2 hours' where lower(btrim(email))='limite@pgtap.example';
select lives_ok($$select pg_temp.queja('limite@pgtap.example','1100000009','30000009','origen-z')$$,
 'Las altas de hace más de una hora no cuentan');

-- H-04: la factura copia los datos del emisor al reservar y no cambia con Configuración.
insert into auth.users(id,aud,role,email) values
 ('fb000000-0000-4000-8000-000000000011','authenticated','authenticated','emisor-qa@pgtap.example');
insert into public.admin_profiles(id,email,full_name,role_id)
 select 'fb000000-0000-4000-8000-000000000011','emisor-qa@pgtap.example','QA emisor',id from public.roles where code='SUPER_ADMIN';
insert into public.customers(id,first_name,last_name,email,phone) values
 ('fb000000-0000-4000-8000-000000000012','Ana','Prueba','emisor-cliente@pgtap.example','1111111111');
insert into public.orders(id,client_request_id,customer_id,order_number,status,subtotal,total,
 contact_first_name,contact_last_name,contact_email,contact_phone,payment_confirmed_at)
 values ('fb000000-0000-4000-8000-000000000013',gen_random_uuid(),'fb000000-0000-4000-8000-000000000012',
 'LB-97979797','CONFIRMED',100,100,'Ana','Prueba','emisor-cliente@pgtap.example','1111111111',now());
insert into public.order_items(order_id,product_name_snapshot,unit_price,quantity,subtotal,vat_rate_snapshot)
 values ('fb000000-0000-4000-8000-000000000013','Libro',100,1,100,0);
update public.legal_settings set business_name='Emisor al emitir (ejemplo)', commercial_address='Calle al emitir 1' where id=1;
set local role service_role;
select public.arca_reservar_factura('fb000000-0000-4000-8000-000000000011','fb000000-0000-4000-8000-000000000013',
 '20123456786',99996,1::smallint,0,jsonb_build_object('total',100,'issuerCondition','RESPONSABLE_INSCRIPTO',
 'items',jsonb_build_array(jsonb_build_object('order_item_id',i.id,'description','Libro','quantity',1,
 'original_vat_rate',0,'applied_vat_rate',0,'subtotal',100,'taxable_base',0,'vat_amount',0,'exempt_amount',100))),false)
 from public.order_items i where i.order_id='fb000000-0000-4000-8000-000000000013';
reset role;
update public.legal_settings set business_name='Emisor modificado (ejemplo)', commercial_address='Otra calle 2' where id=1;
update public.arca_invoices set issuer_snapshot = '{}'::jsonb where order_id='fb000000-0000-4000-8000-000000000013';
select is((select issuer_snapshot->>'business_name' || ' | ' || (issuer_snapshot->>'commercial_address')
  from public.arca_invoices where order_id='fb000000-0000-4000-8000-000000000013'),
 'Emisor al emitir (ejemplo) | Calle al emitir 1',
 'La copia del emisor no cambia con Configuración ni con una actualización directa');

select * from finish();
rollback;
