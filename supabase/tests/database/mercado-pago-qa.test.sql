-- QA: contratos reales de persistencia; solo datos ficticios, rollback completo.
-- No ejecutado por el agente. Algunas aserciones exponen los hallazgos de qa.md.
begin;
select plan(45);

insert into public.customers(id,first_name,last_name,email,phone)
values ('cccccccc-1212-4000-8000-000000000001','Ana','QA MP','mp-qa@pgtap.example','1111111111');
insert into public.orders(id,order_number,public_token,client_request_id,customer_id,status,payment_method,
  subtotal,total,contact_first_name,contact_last_name,contact_email,contact_phone)
select md5('mp-qa-order-'||n)::uuid,'LB-9800'||n,md5('mp-qa-token-'||n)::uuid,md5('mp-qa-request-'||n)::uuid,
  'cccccccc-1212-4000-8000-000000000001'::uuid,'NEW',case when n=4 then 'BANK_TRANSFER' else 'MERCADO_PAGO' end,
  100,100,'Ana','QA MP','mp-qa-'||n||'@pgtap.example','1111111111'
from generate_series(1,5) n;
insert into public.orders(id,order_number,public_token,client_request_id,customer_id,status,payment_method,
  subtotal,total,contact_first_name,contact_last_name,contact_email,contact_phone)
values ('66666666-6666-4666-8666-666666666666','LB-98006','66666666-6666-4666-8666-666666666667',
  '66666666-6666-4666-8666-666666666668','cccccccc-1212-4000-8000-000000000001','NEW','MERCADO_PAGO',
  100,100,'Ana','QA MP','mp-qa-6@pgtap.example','1111111111');
insert into public.mp_payment_attempts(id,order_id,attempt_number,status)
select md5('mp-qa-attempt-'||n)::uuid,md5('mp-qa-order-'||n)::uuid,1,'pending'
from generate_series(1,5) n where n<>4;
insert into public.mp_payment_attempts(id,order_id,attempt_number,status)
values ('66666666-6666-4666-8666-666666666669','66666666-6666-4666-8666-666666666666',1,'pending');

select ok(not exists (
  select 1 from (values ('anon'),('authenticated')) r(nombre)
  cross join (values ('mp_payment_attempts'),('mp_webhook_events'),('mp_payment_incidents')) t(nombre)
  where has_table_privilege(r.nombre,'public.'||t.nombre,'SELECT,INSERT,UPDATE,DELETE')
), 'MP-QA-01: tablas de pago sin privilegios públicos');
select ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname like 'mp_%'
  and (has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE'))
), 'MP-QA-02: RPC MP inaccesibles a los roles públicos');

set local role service_role;
select public.mp_registrar_pago('qa-mp-amount','qa-pay-1',md5('mp-qa-attempt-1')::uuid::text,'approved',99,'ARS',null,null);
select is((select status from public.orders where id=md5('mp-qa-order-1')::uuid),'NEW',
  'MP-QA-03: un importe distinto no confirma');
select public.mp_registrar_pago('qa-mp-currency','qa-pay-1',md5('mp-qa-attempt-1')::uuid::text,'approved',100,'USD',null,null);
select is((select status from public.orders where id=md5('mp-qa-order-1')::uuid),'NEW',
  'MP-QA-04: otra moneda no confirma');
select public.mp_registrar_pago('qa-mp-unmatched','qa-pay-1',md5('mp-qa-ajeno'),'approved',100,'ARS',null,null);
select is((select outcome from public.mp_webhook_events where event_key='qa-mp-unmatched'),'unmatched',
  'MP-QA-05: referencia ajena queda sin asociar');
select is((select payment_confirmed_at from public.orders where id=md5('mp-qa-order-1')::uuid),null::timestamptz,
  'MP-QA-06: rechazos de correspondencia no acreditan pago');

select public.mp_registrar_pago('qa-mp-approved','qa-pay-1',md5('mp-qa-attempt-1')::uuid::text,'approved',100,'ARS',null,null);
select is((select status from public.orders where id=md5('mp-qa-order-1')::uuid),'CONFIRMED',
  'MP-QA-07: aprobación válida confirma sin retorno del comprador');
select ok((select payment_confirmed_at is not null and version=2 from public.orders where id=md5('mp-qa-order-1')::uuid),
  'MP-QA-08: registra fecha y versión para ARCA y concurrencia optimista');
select is((select count(*) from public.order_status_history where order_id=md5('mp-qa-order-1')::uuid
  and origin='MERCADO_PAGO' and actor_id is null and provider_reference='qa-pay-1'),1::bigint,
  'MP-QA-09: historial automático con referencia sin persona');
select public.mp_registrar_pago('qa-mp-approved','qa-pay-1',md5('mp-qa-attempt-1')::uuid::text,'approved',100,'ARS',null,null);
select is((select count(*) from public.order_status_history where order_id=md5('mp-qa-order-1')::uuid),1::bigint,
  'MP-QA-10: reenvío no duplica historial');
select public.mp_registrar_pago('qa-mp-stale','qa-pay-1',md5('mp-qa-attempt-1')::uuid::text,'pending',100,'ARS',null,null);
select is((select status from public.mp_payment_attempts where id=md5('mp-qa-attempt-1')::uuid),'approved',
  'MP-QA-11: resultado pendiente obsoleto no degrada aprobación');

-- Fechas conocidas: comprobar preservación sin depender de que now() sea constante en la transacción.
update public.orders set payment_confirmed_at='2026-01-01T12:00:00Z' where id=md5('mp-qa-order-1')::uuid;
select public.mp_registrar_pago('qa-mp-refund','qa-pay-1',md5('mp-qa-attempt-1')::uuid::text,'refunded',100,'ARS','refunded',100);
select public.mp_registrar_pago('qa-mp-refund','qa-pay-1',md5('mp-qa-attempt-1')::uuid::text,'refunded',100,'ARS','refunded',100);
select is((select count(*) from public.mp_payment_incidents where order_id=md5('mp-qa-order-1')::uuid and kind='refund'),1::bigint,
  'MP-QA-12: devolución repetida produce una incidencia');
select ok((select status='CONFIRMED' and payment_confirmed_at='2026-01-01T12:00:00Z'::timestamptz
  from public.orders where id=md5('mp-qa-order-1')::uuid), 'MP-QA-13: devolución conserva pedido y fecha');

-- Dos solicitudes pueden consultar el proveedor y persistir sus respuestas en orden inverso.
select public.mp_registrar_pago('payment:qa-pay-5:refunded','qa-pay-5',md5('mp-qa-attempt-5')::uuid::text,'refunded',100,'ARS','refunded',100);
select public.mp_registrar_pago('payment:qa-pay-5:approved','qa-pay-5',md5('mp-qa-attempt-5')::uuid::text,'approved',100,'ARS',null,null);
select is((select status from public.mp_payment_attempts where id=md5('mp-qa-attempt-5')::uuid),'refunded',
  'MP-QA-14: aprobación obsoleta no revierte una devolución verificada');

update public.orders set status='CANCELLED',cancellation_reason='Cancelación ficticia QA' where id=md5('mp-qa-order-2')::uuid;
select ok(public.mp_cliente_tiene_pago_abierto('mp-qa-2@pgtap.example'),
  'MP-QA-34: cancelar el pedido no descarta un cobro que sigue pendiente');
select is((select can_retry from public.mp_estado_publico(md5('mp-qa-token-2')::uuid)),false,
  'MP-QA-35: cancelación operativa no habilita un nuevo intento MP');
select public.mp_registrar_pago('qa-mp-late','qa-pay-2',md5('mp-qa-attempt-2')::uuid::text,'approved',100,'ARS',null,null);
select public.mp_registrar_pago('qa-mp-late','qa-pay-2',md5('mp-qa-attempt-2')::uuid::text,'approved',100,'ARS',null,null);
select is((select status from public.orders where id=md5('mp-qa-order-2')::uuid),'CANCELLED',
  'MP-QA-15: aprobación tardía no reabre Cancelado');
select is((select count(*) from public.mp_payment_incidents where order_id=md5('mp-qa-order-2')::uuid and kind='late_approval'),1::bigint,
  'MP-QA-16: aprobación tardía repetida deja una incidencia');
select is((select payment_confirmed_at from public.orders where id=md5('mp-qa-order-2')::uuid),null::timestamptz,
  'MP-QA-17: aprobación tardía no inventa confirmación del pedido');

select public.mp_registrar_pago('qa-mp-chargeback','qa-pay-1',md5('mp-qa-attempt-1')::uuid::text,'charged_back',100,'ARS','in_process',null);
select public.mp_registrar_pago('qa-mp-chargeback','qa-pay-1',md5('mp-qa-attempt-1')::uuid::text,'charged_back',100,'ARS','in_process',null);
select is((select count(*) from public.mp_payment_incidents where order_id=md5('mp-qa-order-1')::uuid and kind='chargeback'),1::bigint,
  'MP-QA-18: contracargo repetido produce una incidencia');
select ok((select status='CONFIRMED' and payment_confirmed_at='2026-01-01T12:00:00Z'::timestamptz
  from public.orders where id=md5('mp-qa-order-1')::uuid), 'MP-QA-19: contracargo conserva pedido y fecha');

select ok(
  (select can_retry from public.mp_estado_publico(md5('mp-qa-token-3')::uuid))
    and (select attempt_id from public.mp_reservar_intento(md5('mp-qa-token-3')::uuid))=md5('mp-qa-attempt-3')::uuid
    and (select count(*) from public.mp_payment_attempts where order_id=md5('mp-qa-order-3')::uuid)=1,
  'MP-QA-20: pendiente reabre el mismo intento sin crear otro'
);
select public.mp_registrar_pago('qa-mp-rejected','qa-pay-3',md5('mp-qa-attempt-3')::uuid::text,'rejected',100,'ARS',null,null);
select is((select status from public.orders where id=md5('mp-qa-order-3')::uuid),'NEW',
  'MP-QA-21: rechazo conserva Nuevo');
select is((select can_retry from public.mp_estado_publico(md5('mp-qa-token-3')::uuid)),true,
  'MP-QA-22: rechazo permite reintentar');
select lives_ok($$select * from public.mp_reservar_intento(md5('mp-qa-token-3')::uuid)$$,
  'MP-QA-23: reintento reserva sobre el pedido original');
select is((select count(*) from public.mp_payment_attempts where order_id=md5('mp-qa-order-3')::uuid),2::bigint,
  'MP-QA-24: se conservan ambos intentos');
select is((select count(*) from public.orders where id=md5('mp-qa-order-3')::uuid),1::bigint,
  'MP-QA-25: reintento no duplica pedido');

select ok(
  position('for update' in pg_get_functiondef('public.mp_reservar_intento(uuid)'::regprocedure)) > 0
    and position('select a.* into v_attempt' in pg_get_functiondef('public.mp_reservar_intento(uuid)'::regprocedure)) > 0
    and position('for update' in pg_get_functiondef('public.mp_reservar_intento(uuid)'::regprocedure))
    < position('select a.* into v_attempt' in pg_get_functiondef('public.mp_reservar_intento(uuid)'::regprocedure)),
  'MP-QA-36: la reserva bloquea pedido antes del intento');
select ok(
  position('for update of o' in pg_get_functiondef('public.mp_registrar_pago(text,text,text,text,numeric,text,text,numeric)'::regprocedure)) > 0
    and position('select a.* into v_attempt' in pg_get_functiondef('public.mp_registrar_pago(text,text,text,text,numeric,text,text,numeric)'::regprocedure)) > 0
    and position('for update of o' in pg_get_functiondef('public.mp_registrar_pago(text,text,text,text,numeric,text,text,numeric)'::regprocedure))
    < position('select a.* into v_attempt' in pg_get_functiondef('public.mp_registrar_pago(text,text,text,text,numeric,text,text,numeric)'::regprocedure)),
  'MP-QA-37: el webhook de pago bloquea pedido antes del intento');
select ok(
  position('for update of o' in pg_get_functiondef('public.mp_registrar_incidencia(text,text,text,text,text,numeric,text)'::regprocedure)) > 0
    and position('select a.* into v_attempt' in pg_get_functiondef('public.mp_registrar_incidencia(text,text,text,text,text,numeric,text)'::regprocedure)) > 0
    and position('for update of o' in pg_get_functiondef('public.mp_registrar_incidencia(text,text,text,text,text,numeric,text)'::regprocedure))
    < position('select a.* into v_attempt' in pg_get_functiondef('public.mp_registrar_incidencia(text,text,text,text,text,numeric,text)'::regprocedure)),
  'MP-QA-38: el webhook de incidencia bloquea pedido antes del intento');
select public.mp_registrar_incidencia('qa-mp-claim','topic_claims_integration_wh','qa-claim-1','qa-pay-1','opened',null,null);
select is((select kind from public.mp_payment_incidents where incident_key='claim:qa-pay-1'), 'claim',
  'MP-QA-39: un reclamo abierto no se clasifica como devolución');

-- Regresión: el resultado seguro puede ser rechazo o ninguna reserva, nunca mutar la transferencia.
do $$ begin
  perform public.mp_reservar_intento(md5('mp-qa-token-4')::uuid);
exception when others then null;
end $$;
select is((select payment_method from public.orders where id=md5('mp-qa-order-4')::uuid),'BANK_TRANSFER',
  'MP-QA-26: el token de transferencia no permite convertir el medio');
select is((select count(*) from public.mp_payment_attempts where order_id=md5('mp-qa-order-4')::uuid),0::bigint,
  'MP-QA-27: transferencia no admite intento MP');
select is((select count(*) from public.mp_estado_publico(md5('mp-qa-token-inexistente')::uuid)),0::bigint,
  'MP-QA-28: token desconocido no revela pedido');
select is((select count(*) from public.arca_invoices where order_id in
  (select md5('mp-qa-order-'||n)::uuid from generate_series(1,5) n)),0::bigint,
  'MP-QA-29: procesar pagos no emite facturas automáticamente');

select is((select status from public.orders where id=md5('mp-qa-order-5')::uuid),'NEW',
  'MP-QA-30: aprobación obsoleta no confirma después de devolución');
-- Una incidencia puede llegar antes de que el evento payment asocie el identificador.
select public.mp_registrar_incidencia('qa-mp-early-chargeback','topic_chargebacks_wh','qa-incident-6','qa-pay-early','opened',null,null);
select is((select outcome from public.mp_webhook_events where event_key='qa-mp-early-chargeback'),'unmatched',
  'MP-QA-40: se conserva el evento temprano sin asociación para recuperarlo');
select public.mp_registrar_pago('payment:qa-pay-early:approved','qa-pay-early','66666666-6666-4666-8666-666666666669','approved',100,'ARS',null,null);
select public.mp_registrar_incidencia('qa-mp-early-chargeback','topic_chargebacks_wh','qa-incident-6','qa-pay-early','opened',null,null);
select is((select count(*) from public.mp_payment_incidents where order_id='66666666-6666-4666-8666-666666666666' and kind='chargeback'),1::bigint,
  'MP-QA-31: reenvío recupera incidencia recibida antes de asociar el pago');
select is((select outcome from public.mp_webhook_events where event_key='qa-mp-early-chargeback'),'chargeback',
  'MP-QA-41: reenvío deja el evento temprano procesado');
select public.mp_registrar_pago('payment:qa-pay-extra:approved','qa-pay-extra','66666666-6666-4666-8666-666666666669','approved',100,'ARS',null,null);
select is((select payment_id from public.mp_payment_attempts where id='66666666-6666-4666-8666-666666666669'),'qa-pay-early',
  'MP-QA-32: un segundo pago no sobrescribe la asociación del primero');
select is((select count(*) from public.order_status_history where order_id='66666666-6666-4666-8666-666666666666'),1::bigint,
  'MP-QA-33: segundo pago no duplica la confirmación del pedido');
select is((select count(*) from public.mp_payment_incidents
  where order_id='66666666-6666-4666-8666-666666666666'
  and provider_reference='qa-pay-extra' and status='additional_payment'),1::bigint,
  'MP-QA-42: el pago adicional conserva su referencia como incidencia');
select public.mp_registrar_pago('payment:qa-pay-extra:approved','qa-pay-extra','66666666-6666-4666-8666-666666666669','approved',100,'ARS',null,null);
select is((select count(*) from public.mp_payment_incidents
  where order_id='66666666-6666-4666-8666-666666666666'
  and provider_reference='qa-pay-extra' and status='additional_payment'),1::bigint,
  'MP-QA-43: reenvío del pago adicional no duplica su incidencia');
select public.mp_registrar_incidencia('qa-mp-extra-chargeback','topic_chargebacks_wh','qa-incident-extra','qa-pay-extra','opened',null,null);
select is((select count(*) from public.mp_payment_incidents
  where order_id='66666666-6666-4666-8666-666666666666'
  and kind='chargeback' and provider_reference='qa-incident-extra'),1::bigint,
  'MP-QA-44: contracargo de un pago adicional también conserva la asociación');

-- La firma histórica es usada por la acción de transferencia: tampoco debe devolver un pedido MP.
select throws_ok($$select * from public.create_order(
  '66666666-6666-4666-8666-666666666668',
  '{"first_name":"Ana","last_name":"QA MP","email":"mp-qa-6@pgtap.example","phone":"1111111111"}'::jsonb,
  null, '[{"product_name":"Producto ficticio QA","unit_price":100,"quantity":1}]'::jsonb,100,100)$$,
  '23505',null,'MP-QA-45: la firma de transferencia rechaza una clave ya usada con Mercado Pago');

reset role;
select * from finish();
rollback;
