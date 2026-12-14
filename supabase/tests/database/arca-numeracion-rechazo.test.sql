-- Antes del cambio, la segunda reserva del 1 falla con 23505. Solo Supabase local.
begin;
select plan(8);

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

insert into public.orders(id,client_request_id,customer_id,order_number,status,subtotal,total,
 contact_first_name,contact_last_name,contact_email,contact_phone,payment_confirmed_at)
 select 'fa000000-0000-4000-8000-000000000004',gen_random_uuid(),customer_id,'LB-98989899',
 status,subtotal,total,contact_first_name,contact_last_name,contact_email,contact_phone,payment_confirmed_at
 from public.orders where id='fa000000-0000-4000-8000-000000000003';

insert into public.order_items(order_id,product_name_snapshot,unit_price,quantity,subtotal,vat_rate_snapshot)
 select id,'Libro',100,1,100,0 from public.orders where customer_id='fa000000-0000-4000-8000-000000000002';

create function pg_temp.reservar(p_id uuid, ultimo bigint) returns jsonb language sql as $$
 select public.arca_reservar_factura('fa000000-0000-4000-8000-000000000001',p_id,'20123456786',99997,1::smallint,ultimo,
   jsonb_build_object('total',100,'items',jsonb_build_array(jsonb_build_object(
     'order_item_id',id,'description','Libro','quantity',1,'original_vat_rate',0,'applied_vat_rate',0,
     'subtotal',100,'taxable_base',0,'vat_amount',0,'exempt_amount',100))),false)
 from public.order_items where order_id=p_id
$$;

set local role service_role;
select public.arca_actualizar_intento('fa000000-0000-4000-8000-000000000001',
 (pg_temp.reservar('fa000000-0000-4000-8000-000000000003',0)->>'attempt_id')::uuid,
 'rejected','{"observations":[{"codigo":"10069"}]}');
select is(public.fiscal_detail('fa000000-0000-4000-8000-000000000001',
 'fa000000-0000-4000-8000-000000000003')->>'editable','true','El rechazo permite registro manual');
select is(pg_temp.reservar('fa000000-0000-4000-8000-000000000004',0)->>'number','1','Otro pedido reserva el 1');
select public.arca_actualizar_intento(i.created_by,a.id,'authorized','{"cae":"12345678901234","cae_expires_on":"2026-12-25"}')
 from public.arca_invoice_attempts a join public.arca_invoices i on i.id=a.invoice_id
 where i.order_id='fa000000-0000-4000-8000-000000000004';
select is(status,'authorized','El segundo pedido autoriza el 1') from public.arca_invoices
 where order_id='fa000000-0000-4000-8000-000000000004';
select throws_ok($$select pg_temp.reservar('fa000000-0000-4000-8000-000000000003',0)$$,
 '23505',null,'Un último autorizado desactualizado no duplica el 1');
select is(pg_temp.reservar('fa000000-0000-4000-8000-000000000003',1)->>'number','2','El primer pedido puede reintentar con el 2');
select is(a.resolution#>>'{observations,0,codigo}','10069','Se conserva el intento rechazado con su número')
 from public.arca_invoice_attempts a join public.arca_invoices i on i.id=a.invoice_id
 where i.order_id='fa000000-0000-4000-8000-000000000003' and a.status='rejected' and a.reserved_number=1;
reset role;
select throws_ok($$update public.arca_invoices set status='uncertain',voucher_number=1
 where order_id='fa000000-0000-4000-8000-000000000003'$$,'23505',null,'La incertidumbre mantiene unicidad');
select throws_ok($$update public.arca_invoices set status='requires_review',voucher_number=1
 where order_id='fa000000-0000-4000-8000-000000000003'$$,'23505',null,'La revisión, incluido occupied, mantiene unicidad');
select * from finish();
rollback;
