begin;
select plan(17);

-- Aserciones independientes del QA sobre las funciones reemplazadas por 160000/161000.
select ok((select bool_and(prosecdef) from pg_proc where oid in (
  'public.mp_cliente_tiene_pago_abierto(text)'::regprocedure,
  'public.mp_bloquear_pedido_con_otro_pago_abierto()'::regprocedure,
  'public.mp_registrar_pago(text,text,text,text,numeric,text,text,numeric)'::regprocedure
)), 'Las tres funciones conservan SECURITY DEFINER');

select ok((select bool_and(array_to_string(proconfig, ',') = 'search_path=""') from pg_proc where oid in (
  'public.mp_cliente_tiene_pago_abierto(text)'::regprocedure,
  'public.mp_bloquear_pedido_con_otro_pago_abierto()'::regprocedure,
  'public.mp_registrar_pago(text,text,text,text,numeric,text,text,numeric)'::regprocedure
)), 'Las tres funciones fijan search_path vacío');

select ok(not has_function_privilege('anon', 'public.mp_cliente_tiene_pago_abierto(text)', 'EXECUTE'), 'Anon no consulta emails');
select ok(not has_function_privilege('authenticated', 'public.mp_cliente_tiene_pago_abierto(text)', 'EXECUTE'), 'Authenticated no consulta emails');
select ok(not has_function_privilege('anon', 'public.mp_registrar_pago(text,text,text,text,numeric,text,text,numeric)', 'EXECUTE'), 'Anon no registra pagos');
select ok(not has_function_privilege('authenticated', 'public.mp_registrar_pago(text,text,text,text,numeric,text,text,numeric)', 'EXECUTE'), 'Authenticated no registra pagos');
select ok(not has_function_privilege('anon', 'public.mp_bloquear_pedido_con_otro_pago_abierto()', 'EXECUTE'), 'Anon no ejecuta trigger');
select ok(not has_function_privilege('authenticated', 'public.mp_bloquear_pedido_con_otro_pago_abierto()', 'EXECUTE'), 'Authenticated no ejecuta trigger');
select ok(has_function_privilege('service_role', 'public.mp_cliente_tiene_pago_abierto(text)', 'EXECUTE'), 'Service role consulta emails');
select ok(has_function_privilege('service_role', 'public.mp_registrar_pago(text,text,text,text,numeric,text,text,numeric)', 'EXECUTE'), 'Service role registra pagos');

create temporary table qa_acl_antes as
select oid, proacl, proowner from pg_proc where oid in (
  'public.mp_cliente_tiene_pago_abierto(text)'::regprocedure,
  'public.mp_bloquear_pedido_con_otro_pago_abierto()'::regprocedure,
  'public.mp_registrar_pago(text,text,text,text,numeric,text,text,numeric)'::regprocedure
);
do $$ declare f record; n integer; begin
  for n in 1..2 loop
    for f in select oid from qa_acl_antes loop
      execute pg_get_functiondef(f.oid);
    end loop;
  end loop;
end $$;
select ok(not exists(select 1 from qa_acl_antes a join pg_proc p on p.oid=a.oid
  where p.proacl is distinct from a.proacl or p.proowner<>a.proowner), 'CREATE OR REPLACE repetido conserva ACL y propietario');

insert into public.customers(id,first_name,last_name,email,phone)
values(md5('cruzado-qa-customer')::uuid,'QA','Cruzado','cruzado-qa@example.com','1111111111');
insert into public.orders(id,order_number,public_token,client_request_id,customer_id,status,payment_method,
  subtotal,total,contact_first_name,contact_last_name,contact_email,contact_phone)
values(md5('cruzado-qa-order')::uuid,'LB-99581',gen_random_uuid(),gen_random_uuid(),md5('cruzado-qa-customer')::uuid,
  'CANCELLED','MERCADO_PAGO',100,100,'QA','Cruzado','cruzado-qa@example.com','1111111111');
insert into public.mp_payment_attempts(id,order_id,attempt_number,status,payment_id)
values(md5('cruzado-qa-attempt')::uuid,md5('cruzado-qa-order')::uuid,1,'pending','995810');
set local role service_role;
select ok(public.mp_cliente_tiene_pago_abierto('cruzado-qa@example.com'), 'MP-QA-34: cancelado mantiene el cobro pendiente para conciliación');
select lives_ok($$
  insert into public.orders(order_number,public_token,client_request_id,customer_id,status,payment_method,
    subtotal,total,contact_first_name,contact_last_name,contact_email,contact_phone)
  values('LB-99582',gen_random_uuid(),gen_random_uuid(),md5('cruzado-qa-customer')::uuid,
    'NEW','BANK_TRANSFER',100,100,'QA','Cruzado','cruzado-qa@example.com','1111111111')
$$, 'P-01: el mismo cancelado no bloquea una transferencia nueva');
select is((select count(*) from public.mp_pagos_abiertos_por_email('cruzado-qa@example.com')),1::bigint,'El pago pendiente sigue consultable');
select is((select count(*) from public.mp_pagos_abiertos_por_email('cruzado-qa@example.com')),1::bigint,'La relectura no elimina el pago');
select is((select count(*) from public.mp_payment_incidents where incident_key='cancelled_pending:995810'),1::bigint,'La incidencia sigue visible y deduplicada');
select is((select status from public.mp_payment_attempts where payment_id='995810'),'pending','La compra nueva conserva estado y referencia del cobro');
reset role;
select * from finish();
rollback;
