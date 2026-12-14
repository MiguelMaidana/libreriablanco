-- QA independiente de 8046423. Solo Supabase local; fixtures revertidos al terminar.
-- H-01: lives_ok debe fallar en 8046423 con unique_violation.
begin;
select plan(19);

insert into auth.users(id,aud,role,email)
values(md5('retry-qa-admin')::uuid,'authenticated','authenticated','retry-qa-admin@pgtap.example');
insert into public.admin_profiles(id,email,full_name,role_id)
select md5('retry-qa-admin')::uuid,'retry-qa-admin@pgtap.example','Admin QA',id
from public.roles where code='SUPER_ADMIN';

insert into public.customers(id,first_name,last_name,email,phone)
values (md5('retry-qa-customer')::uuid,'Cliente','QA','retry-qa@pgtap.example','1111111111');
insert into public.orders(id,order_number,public_token,client_request_id,customer_id,status,payment_method,
  subtotal,total,contact_first_name,contact_last_name,contact_email,contact_phone)
select md5('retry-qa-order-'||n)::uuid,'LB-9988'||n,md5('retry-qa-token-'||n)::uuid,
  md5('retry-qa-request-'||n)::uuid,md5('retry-qa-customer')::uuid,
  case when n=4 then 'CANCELLED' else 'NEW' end,'MERCADO_PAGO',100,100,
  'Cliente','QA','retry-qa-'||n||'@pgtap.example','1111111111'
from generate_series(1,5) n;
insert into public.mp_payment_attempts(id,order_id,attempt_number,status)
select md5('retry-qa-attempt-'||n)::uuid,md5('retry-qa-order-'||n)::uuid,1,'uncertain'
from generate_series(1,5) n;
create function pg_temp.retry_qa(n integer,pay text,state text,currency text default 'ARS')
returns void language sql as $$
  select public.mp_registrar_pago('retry-qa:'||pay||':'||state,pay,
    md5('retry-qa-attempt-'||n)::uuid::text,state,100,currency,null,0);
$$;

set local role service_role;

-- Reintento real por RPC: queda un segundo intento abierto después del rechazo.
select pg_temp.retry_qa(1,'qa-retry-old','rejected');
select * from public.mp_reservar_intento(md5('retry-qa-token-1')::uuid);
select is((select count(*) from public.mp_payment_attempts
  where order_id=md5('retry-qa-order-1')::uuid and status='creating'),1::bigint,
  'H-01: reservar tras rechazo abre otro intento');
select lives_ok($$select pg_temp.retry_qa(1,'qa-retry-new','pending')$$,
  'H-01: pendiente del checkout anterior debe registrarse sin violar el índice de intento abierto');

-- Aprobar antes que el rechazo tardío; replay de un adicional legítimo no reasigna principal.
select pg_temp.retry_qa(2,'qa-retry-main','approved');
select pg_temp.retry_qa(2,'qa-retry-extra','approved');
select pg_temp.retry_qa(2,'qa-retry-main','rejected');
select pg_temp.retry_qa(2,'qa-retry-extra','approved');
select is((select payment_id||':'||status from public.mp_payment_attempts
  where id=md5('retry-qa-attempt-2')::uuid),'qa-retry-main:approved',
  'Adicional legítimo y rechazo tardío no desplazan principal');
select is((select status from public.mp_payment_incidents
  where incident_key='additional_payment:qa-retry-extra'),'additional_payment',
  'Replay legítimo no resuelve la incidencia de doble cobro');
select is((select count(*) from public.order_status_history
  where order_id=md5('retry-qa-order-2')::uuid and to_status='CONFIRMED'),1::bigint,
  'Eventos invertidos y repetidos no duplican confirmación');
select pg_temp.retry_qa(2,'qa-retry-main','refunded');
select pg_temp.retry_qa(2,'qa-retry-extra','approved');
select is((select payment_id||':'||status from public.mp_payment_attempts
  where id=md5('retry-qa-attempt-2')::uuid),'qa-retry-main:refunded',
  'Principal reintegrado también bloquea recuperación de adicional legítimo');

-- Replay histórico con evidencia inválida, y recuperación con el mismo event_key.
select pg_temp.retry_qa(3,'qa-retry-rejected','rejected');
insert into public.mp_webhook_events(event_key,topic,resource_id,payment_reference,provider_status,order_id,attempt_id,outcome)
select 'retry-qa:qa-retry-recovered:approved','payment','qa-retry-recovered','qa-retry-recovered','approved',
  md5('retry-qa-order-3')::uuid,md5('retry-qa-attempt-3')::uuid,'additional_payment';
insert into public.mp_payment_incidents(order_id,attempt_id,incident_key,kind,provider_reference,status)
values(md5('retry-qa-order-3')::uuid,md5('retry-qa-attempt-3')::uuid,
  'additional_payment:qa-retry-recovered','additional_payment','qa-retry-recovered','additional_payment');
select pg_temp.retry_qa(3,'qa-retry-recovered','approved','USD');
select is((select status::text from public.orders where id=md5('retry-qa-order-3')::uuid),'NEW',
  'Moneda inválida en replay no confirma');
select is((select outcome from public.mp_webhook_events
  where event_key='retry-qa:qa-retry-recovered:approved'),'additional_payment',
  'Moneda inválida no consume la clave recuperable');
select pg_temp.retry_qa(3,'qa-retry-recovered','approved');
select pg_temp.retry_qa(3,'qa-retry-recovered','approved');
select is((select payment_id from public.mp_payment_attempts
  where id=md5('retry-qa-attempt-3')::uuid),'qa-retry-recovered','Replay válido reemplaza rechazado');
select is((select count(*) from public.order_status_history
  where order_id=md5('retry-qa-order-3')::uuid and to_status='CONFIRMED'),1::bigint,
  'Recuperación repetida confirma una sola vez');

-- Cancelado: no hay confirmación aunque se habilite el reemplazo de un failed.
update public.mp_payment_attempts set status='failed',payment_id='qa-retry-failed'
where id=md5('retry-qa-attempt-4')::uuid;
select pg_temp.retry_qa(4,'qa-retry-late','approved');
select pg_temp.retry_qa(4,'qa-retry-late','approved');
select is((select status::text from public.orders where id=md5('retry-qa-order-4')::uuid),'CANCELLED',
  'Aprobación después de failed no reabre cancelado');
select is((select count(*) from public.order_status_history
  where order_id=md5('retry-qa-order-4')::uuid and to_status='CONFIRMED'),0::bigint,
  'Cancelado no agrega confirmaciones');
select is((select count(*) from public.mp_payment_incidents
  where incident_key='late_approval:qa-retry-late'),1::bigint,'Aprobación tardía repetida genera una incidencia');

-- El principal reemplazado debe conservar su identidad al cancelar y devolver.
select pg_temp.retry_qa(5,'qa-retry-refund-rejected','rejected');
select pg_temp.retry_qa(5,'qa-retry-refund-main','approved');
select public.admin_cancel_order(md5('retry-qa-admin')::uuid,md5('retry-qa-order-5')::uuid,
  (select version from public.orders where id=md5('retry-qa-order-5')::uuid),
  'ORDER_ERROR','Pedido duplicado QA',true,null,
  (select jsonb_agg(jsonb_build_object('id',id,'status',status,'payment_id',payment_id) order by id)
    from public.mp_payment_attempts where order_id=md5('retry-qa-order-5')::uuid));
select is((select mp_payment_id from public.order_refunds where order_id=md5('retry-qa-order-5')::uuid),
  'qa-retry-refund-main','Cancelación fija refund al principal nuevo');
select pg_temp.retry_qa(5,'qa-retry-refund-extra','approved');
select public.mp_registrar_pago('retry-qa:extra-refund','qa-retry-refund-extra',
  md5('retry-qa-attempt-5')::uuid::text,'refunded',100,'ARS',null,100);
select is((select status from public.order_refunds where order_id=md5('retry-qa-order-5')::uuid),
  'PENDING','Refund de adicional no cierra principal reemplazado');
select is((select payment_id from public.mp_payment_attempts where id=md5('retry-qa-attempt-5')::uuid),
  'qa-retry-refund-main','Refund adicional no reasigna el principal');
select public.mp_registrar_pago('retry-qa:main-refund','qa-retry-refund-main',
  md5('retry-qa-attempt-5')::uuid::text,'refunded',100,'ARS',null,100);
select public.mp_registrar_pago('retry-qa:main-refund','qa-retry-refund-main',
  md5('retry-qa-attempt-5')::uuid::text,'refunded',100,'ARS',null,100);
select is((select status from public.order_refunds where order_id=md5('retry-qa-order-5')::uuid),
  'DONE','Evidencia total del principal nuevo cierra refund');
select is((select completion_reference from public.order_refunds where order_id=md5('retry-qa-order-5')::uuid),
  'qa-retry-refund-main','Cierre automático conserva referencia del principal nuevo');
select is((select count(*) from public.audit_logs where action='ORDER_REFUND_MP_COMPLETE'
  and entity_id=(select id from public.order_refunds where order_id=md5('retry-qa-order-5')::uuid)),
  1::bigint,'Refund principal repetido genera una auditoría de cierre');

select * from finish();
rollback;
