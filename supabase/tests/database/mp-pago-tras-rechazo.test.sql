begin;
select plan(15);
insert into public.customers(id, first_name, last_name, email, phone)
values (md5('mp-retry-customer')::uuid, 'Cliente', 'QA', 'mp-retry@example.com', '1111111111');
insert into public.orders(id, order_number, public_token, client_request_id, customer_id, status, payment_method,
  subtotal, total, contact_first_name, contact_last_name, contact_email, contact_phone)
select md5('mp-retry-order-' || n)::uuid, 'LB-9970' || n, md5('mp-retry-token-' || n)::uuid,
  md5('mp-retry-request-' || n)::uuid, md5('mp-retry-customer')::uuid,
  case when n=4 then 'CANCELLED' else 'NEW' end, 'MERCADO_PAGO', 100, 100, 'Cliente', 'QA', 'mp-retry-' || n || '@example.com', '1111111111'
from generate_series(1, 5) n;
insert into public.mp_payment_attempts(id, order_id, attempt_number, status, created_at)
select md5('mp-retry-attempt-' || n)::uuid, md5('mp-retry-order-' || n)::uuid, 1,
  'uncertain', now() - interval '1 minute'
from generate_series(1, 5) n;
create function pg_temp.pago(n integer, pago text, estado text, monto numeric default 100)
returns void language sql as $$
  select public.mp_registrar_pago('retry:'||pago||':'||estado, pago,
    md5('mp-retry-attempt-'||n)::uuid::text, estado, monto, 'ARS', null, 0);
$$;

set local role service_role;
select pg_temp.pago(1,'9011','rejected');
select pg_temp.pago(1,'9012','approved');
select pg_temp.pago(1,'9012','approved');
select is((select status::text from public.orders where order_number='LB-99701'),'CONFIRMED','Confirma tras rechazo');
select is((select count(*) from public.order_status_history where order_id=md5('mp-retry-order-1')::uuid
  and origin='MERCADO_PAGO' and provider_reference='9012' and to_status='CONFIRMED'),1::bigint,'Una confirmación con el pago correcto');
select pg_temp.pago(1,'9013','rejected');
select pg_temp.pago(1,'9014','approved');
select is((select payment_id from public.mp_payment_attempts where id=md5('mp-retry-attempt-1')::uuid),'9012','Ni rechazo ni segundo cobro desplazan al aprobado');
select is((select status from public.mp_payment_incidents where incident_key='additional_payment:9014'),'additional_payment','Segundo aprobado adicional');

select pg_temp.pago(2,'9021','rejected');
select pg_temp.pago(2,'9022','pending');
select is((select payment_id||':'||status from public.mp_payment_attempts where id=md5('mp-retry-attempt-2')::uuid),'9022:pending','Nuevo pendiente principal');
select pg_temp.pago(2,'9022','approved');
select is((select status::text from public.orders where order_number='LB-99702'),'CONFIRMED','Confirma el pendiente');
select pg_temp.pago(3,'9031','cancelled');
select pg_temp.pago(3,'9033','rejected');
select pg_temp.pago(3,'9034','refunded');
select is((select count(*) from public.mp_payment_incidents where attempt_id=md5('mp-retry-attempt-3')::uuid
  and kind='additional_payment'),0::bigint,'Sin cobro principal no hay adicionales');
select is((select kind from public.mp_payment_incidents where incident_key='refund:9034'),'refund','Conserva la reversión ajena');
select pg_temp.pago(3,'9032','in_process');
select is((select payment_id||':'||status from public.mp_payment_attempts where id=md5('mp-retry-attempt-3')::uuid),'9032:pending','Cancelado seguido de in_process');
select pg_temp.pago(4,'9041','rejected');
select pg_temp.pago(4,'9042','approved');
select is((select status::text from public.orders where order_number='LB-99704'),'CANCELLED','No reabre cancelado');
select is((select kind from public.mp_payment_incidents where incident_key='late_approval:9042'),'late_approval','Registra aprobación tardía');

-- Estado persistido por la versión anterior de la RPC.
select pg_temp.pago(5,'9051','rejected');
insert into public.mp_webhook_events(event_key,topic,resource_id,payment_reference,provider_status,order_id,attempt_id,outcome)
values ('retry:9052:approved','payment','9052','9052','approved',md5('mp-retry-order-5')::uuid,md5('mp-retry-attempt-5')::uuid,'additional_payment');
insert into public.mp_payment_incidents(order_id,attempt_id,incident_key,kind,provider_reference,status)
values (md5('mp-retry-order-5')::uuid,md5('mp-retry-attempt-5')::uuid,'additional_payment:9052','additional_payment','9052','additional_payment');
select pg_temp.pago(5,'9052','approved',99);
select is((select outcome from public.mp_webhook_events where event_key='retry:9052:approved'),'additional_payment','Monto incorrecto no consume la recuperación');
select pg_temp.pago(5,'9052','approved');
select pg_temp.pago(5,'9052','approved');
select is((select outcome from public.mp_webhook_events where event_key='retry:9052:approved'),'confirmed','Reutiliza la clave original');
select is((select status from public.mp_payment_incidents where incident_key='additional_payment:9052'),'resolved','Resuelve la incidencia previa');
select is((select count(*) from public.order_status_history where order_id=md5('mp-retry-order-5')::uuid
  and provider_reference='9052' and origin='MERCADO_PAGO'),1::bigint,'Recuperación idempotente');

select * from finish();
rollback;
