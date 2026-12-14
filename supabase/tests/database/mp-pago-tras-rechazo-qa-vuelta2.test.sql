-- QA vuelta 2 sobre 2d406d7. Solo Supabase local, fixtures ficticios y rollback.
-- H-02: las aserciones de payment_status deben fallar mientras se elija el último intento failed.
begin;
select plan(7);

insert into public.customers(id,first_name,last_name,email,phone)
values(md5('retry-qa-v2-customer')::uuid,'Cliente','QA','retry-qa-v2@pgtap.example','1111111111');
insert into public.orders(id,order_number,public_token,client_request_id,customer_id,status,payment_method,
  subtotal,total,contact_first_name,contact_last_name,contact_email,contact_phone)
values(md5('retry-qa-v2-order')::uuid,'LB-99890',md5('retry-qa-v2-token')::uuid,
  md5('retry-qa-v2-request')::uuid,md5('retry-qa-v2-customer')::uuid,'NEW','MERCADO_PAGO',
  100,100,'Cliente','QA','retry-qa-v2@pgtap.example','1111111111');
insert into public.mp_payment_attempts(id,order_id,attempt_number,status)
values(md5('retry-qa-v2-attempt')::uuid,md5('retry-qa-v2-order')::uuid,1,'uncertain');

set local role service_role;
select public.mp_registrar_pago('retry-qa-v2:old:rejected','retry-qa-v2-old',
  md5('retry-qa-v2-attempt')::uuid::text,'rejected',100,'ARS',null,0);
select * from public.mp_reservar_intento(md5('retry-qa-v2-token')::uuid);
select lives_ok($$select public.mp_registrar_pago('retry-qa-v2:new:pending','retry-qa-v2-new',
  md5('retry-qa-v2-attempt')::uuid::text,'pending',100,'ARS',null,0)$$,
  'H-01 cerrado: recepción del pendiente anterior sin excepción');
select is((select status from public.mp_payment_attempts
  where order_id=md5('retry-qa-v2-order')::uuid and attempt_number=2),'failed',
  'El intento más nuevo sin pago cede el lugar');
select is((select payment_id||':'||status from public.mp_payment_attempts
  where id=md5('retry-qa-v2-attempt')::uuid),'retry-qa-v2-new:pending',
  'El intento anterior conserva el pago pendiente');
select is((select payment_status from public.mp_estado_publico(md5('retry-qa-v2-token')::uuid)),
  'pending','H-02: el estado público refleja el pago pendiente y permite seguir consultando');
select lives_ok($$select public.mp_registrar_pago('retry-qa-v2:new:approved','retry-qa-v2-new',
  md5('retry-qa-v2-attempt')::uuid::text,'approved',100,'ARS',null,0)$$,
  'La aprobación posterior confirma sin excepción');
select is((select payment_status from public.mp_estado_publico(md5('retry-qa-v2-token')::uuid)),
  'approved','H-02: el estado público refleja el principal aprobado para finalizar el carrito');
select is((select count(*) from public.order_status_history
  where order_id=md5('retry-qa-v2-order')::uuid and to_status='CONFIRMED'
    and provider_reference='retry-qa-v2-new'),1::bigint,'Una confirmación con el pago correcto');

select * from finish();
rollback;
