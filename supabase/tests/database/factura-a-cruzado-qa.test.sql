-- QA cruzado H-01. Solo Supabase local. Sin WSAA/WSFE ni cambios persistentes.
-- Reproduce el orden de commits de dos respuestas concurrentes, sin necesitar latencia de red.
begin;
select plan(4);

insert into auth.users(id,aud,role,email) values
 ('fa000000-0000-4000-8000-000000000001','authenticated','authenticated','fiscal-cruzado@pgtap.example');
insert into public.admin_profiles(id,email,full_name,role_id)
 select 'fa000000-0000-4000-8000-000000000001','fiscal-cruzado@pgtap.example','QA fiscal',id
 from public.roles where code='SUPER_ADMIN';
insert into public.customers(id,first_name,last_name,email,phone) values
 ('fa000000-0000-4000-8000-000000000002','Ana','Prueba','fiscal-cliente@pgtap.example','1111111111');
insert into public.orders(id,client_request_id,customer_id,order_number,status,subtotal,total,
 contact_first_name,contact_last_name,contact_email,contact_phone,payment_confirmed_at)
 values ('fa000000-0000-4000-8000-000000000003',gen_random_uuid(),
 'fa000000-0000-4000-8000-000000000002','LB-98989898','CONFIRMED',100,100,
 'Ana','Prueba','fiscal-cliente@pgtap.example','1111111111',now());
insert into public.arca_invoices(id,order_id,issuer_cuit,point_of_sale,voucher_type,voucher_number,status,payload,total,created_by)
 values ('fa000000-0000-4000-8000-000000000004','fa000000-0000-4000-8000-000000000003',
 '20123456786',99997,6,1,'uncertain','{}',100,'fa000000-0000-4000-8000-000000000001');
insert into public.arca_invoice_attempts(id,invoice_id,status,reserved_number,payload,created_by)
 values ('fa000000-0000-4000-8000-000000000005','fa000000-0000-4000-8000-000000000004',
 'uncertain',1,'{}','fa000000-0000-4000-8000-000000000001');

set local role service_role;
-- Una conciliación confirma ausencia mientras otro solicitarCae/consultarComprobante sigue en vuelo.
select public.arca_actualizar_intento('fa000000-0000-4000-8000-000000000001',
 'fa000000-0000-4000-8000-000000000005','absent',
 '{"consulted":true,"issuer_cuit":"20123456786","point_of_sale":99997,"voucher_type":6,"voucher_number":1}');
select is(public.fiscal_detail('fa000000-0000-4000-8000-000000000001',
 'fa000000-0000-4000-8000-000000000003')->>'editable','true','H-01 ausencia permite resolver en caja');
select lives_ok($$select public.fiscal_change('fa000000-0000-4000-8000-000000000001',
 'fa000000-0000-4000-8000-000000000003',0,'counter','QA-CAJA-1')$$,'H-01 caja registrada');
-- Ahora llega la autorización de la solicitud anterior. Debe detectarse el conflicto,
-- conservando evidencia y requiriendo intervención en lugar de sobrescribir silenciosamente caja.
select throws_ok($$select public.arca_actualizar_intento('fa000000-0000-4000-8000-000000000001',
 'fa000000-0000-4000-8000-000000000005','authorized',
 '{"cae":"12345678901234","cae_expires_on":"2031-03-10"}')$$, null::text, null::text,
 'H-01 una respuesta obsoleta no autoriza silenciosamente sobre caja');
select ok(not exists(
 select 1 from public.arca_invoices i
 where i.id='fa000000-0000-4000-8000-000000000004' and i.status='authorized'
 and (select e.next_state from public.order_fiscal_events e where e.order_id=i.order_id order by e.id desc limit 1)='counter'
),'H-01 no coexistir autorización y resolución en caja sin reversión');
reset role;
select * from finish();
rollback;
