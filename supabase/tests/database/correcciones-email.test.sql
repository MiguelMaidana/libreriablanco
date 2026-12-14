begin;
select plan(9);
insert into auth.users (id, aud, role, email)
values ('aaaaaaaa-0000-0000-0000-0000000000f1','authenticated','authenticated','cancelaciones-cierre-admin@pgtap.example');
insert into public.admin_profiles (id,email,full_name,role_id)
select 'aaaaaaaa-0000-0000-0000-0000000000f1','cancelaciones-cierre-admin@pgtap.example','Admin cancelaciones',id
from public.roles where code='SUPER_ADMIN';

insert into public.customers(id,first_name,last_name,email,phone)
values (md5('correo')::uuid,'Cliente','QA','correo@example.com','1111111111');

create function pg_temp.comprar(n int) returns void language sql as $$
  insert into public.orders(id,order_number,public_token,client_request_id,customer_id,status,subtotal,total,payment_method,
    contact_first_name,contact_last_name,contact_email,contact_phone)
  values (md5('correo-'||n)::uuid,'LB-9980'||n,gen_random_uuid(),gen_random_uuid(),md5('correo')::uuid,
    'NEW',100,100,'MERCADO_PAGO','Cliente','QA','correo@example.com','1111111111');
$$;
set local role service_role;
select pg_temp.comprar(1);
insert into public.mp_payment_attempts(id,order_id,attempt_number,status)
values (md5('intento-correo')::uuid,md5('correo-1')::uuid,1,'pending');
select public.mp_registrar_pago('correo-aprobado','9801',md5('intento-correo')::uuid::text,'approved',100,'ARS',null,null);
select public.admin_cancel_order('aaaaaaaa-0000-0000-0000-0000000000f1',md5('correo-1')::uuid,2,'ORDER_ERROR','Pedido duplicado',true,null,
  jsonb_build_array(jsonb_build_object('id',md5('intento-correo')::uuid,'status','approved','payment_id','9801')));
select lives_ok('select pg_temp.comprar(2)','Admite compra con devolución pendiente');
select public.admin_refund_complete('aaaaaaaa-0000-0000-0000-0000000000f1',
  (select id from public.order_refunds where order_id=md5('correo-1')::uuid),'cierre manual');
select lives_ok('select pg_temp.comprar(3)','Admite compra tras devolución manual');
do $$ begin
  perform public.mp_pagos_abiertos_por_email('correo@example.com');
  perform public.mp_pagos_abiertos_por_email('correo@example.com');
end $$;
select is((select count(*) from public.mp_payment_incidents where incident_key='late_approval:9801'),1::bigint,'Conserva una incidencia');
select is((select completion_origin from public.order_refunds where order_id=md5('correo-1')::uuid),'ADMIN','Mantiene origen manual');

insert into public.mp_payment_attempts(id,order_id,attempt_number,status)
values (md5('activo-correo')::uuid,md5('correo-2')::uuid,1,'pending');
select throws_ok('select pg_temp.comprar(4)','55P03','El cliente tiene un pago de Mercado Pago en curso','Activo bloquea');
update public.orders set status='CANCELLED' where id=md5('correo-2')::uuid;
select lives_ok('select pg_temp.comprar(5)','Cancelado sin pago no bloquea');
update public.mp_payment_attempts set payment_id='9802' where id=md5('activo-correo')::uuid;
select lives_ok('select pg_temp.comprar(6)','Cancelado con pago pendiente no bloquea');

insert into public.mp_payment_attempts(id,order_id,attempt_number,status)
values (md5('automatico-correo')::uuid,md5('correo-3')::uuid,1,'pending');
select public.mp_registrar_pago('correo-auto','9803',md5('automatico-correo')::uuid::text,'approved',100,'ARS',null,null);
select public.admin_cancel_order('aaaaaaaa-0000-0000-0000-0000000000f1',md5('correo-3')::uuid,2,'ORDER_ERROR','Pedido duplicado',true,null,
  jsonb_build_array(jsonb_build_object('id',md5('automatico-correo')::uuid,'status','approved','payment_id','9803')));
select public.mp_registrar_pago('correo-reintegro','9803',md5('automatico-correo')::uuid::text,'refunded',100,'ARS','refunded',100);
select is((select completion_origin from public.order_refunds where order_id=md5('correo-3')::uuid),'MERCADO_PAGO','Cierre automático');
select lives_ok('select pg_temp.comprar(7)','Admite compra tras cierre automático');
select * from finish();
rollback;
