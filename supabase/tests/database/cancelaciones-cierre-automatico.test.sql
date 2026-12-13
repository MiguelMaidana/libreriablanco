-- Cobertura pgTAP del cierre automatico con evidencia recibida por las RPC reales.
-- Fixtures ficticios y transaccion revertida al final; ejecutar solo en Supabase local.
begin;
select plan(47);

insert into auth.users (id, aud, role, email)
values ('aaaaaaaa-0000-0000-0000-0000000000f1','authenticated','authenticated','cancelaciones-cierre-admin@pgtap.example');
insert into public.admin_profiles (id,email,full_name,role_id)
select 'aaaaaaaa-0000-0000-0000-0000000000f1','cancelaciones-cierre-admin@pgtap.example','Admin cancelaciones',id
from public.roles where code='SUPER_ADMIN';

insert into public.customers (id,first_name,last_name,email,phone) values
  ('cccccccc-0000-0000-0000-0000000000f1','Ana','Total','cierre-total@pgtap.example','1111111111'),
  ('cccccccc-0000-0000-0000-0000000000f2','Ana','Parcial','cierre-parcial@pgtap.example','1111111112'),
  ('cccccccc-0000-0000-0000-0000000000f3','Ana','Adicional','cierre-adicional@pgtap.example','1111111113'),
  ('cccccccc-0000-0000-0000-0000000000f4','Ana','Moneda','cierre-moneda@pgtap.example','1111111114'),
  ('cccccccc-0000-0000-0000-0000000000f5','Ana','Ausente','cierre-ausente@pgtap.example','1111111115'),
  ('cccccccc-0000-0000-0000-0000000000f6','Ana','Manual','cierre-manual@pgtap.example','1111111116'),
  ('cccccccc-0000-0000-0000-0000000000f7','Ana','Contracargo','cierre-contracargo@pgtap.example','1111111117'),
  ('cccccccc-0000-0000-0000-0000000000f8','Ana','Transferencia','cierre-transferencia@pgtap.example','1111111118');

insert into public.orders (id,order_number,public_token,client_request_id,customer_id,status,subtotal,total,payment_method,payment_confirmed_at,
  contact_first_name,contact_last_name,contact_email,contact_phone)
values
  ('dddddddd-0000-0000-0000-0000000000f1','LB-99101','eeeeeeee-0000-0000-0000-0000000000f1','ffffffff-0000-0000-0000-0000000000f1','cccccccc-0000-0000-0000-0000000000f1','NEW',100,100,'MERCADO_PAGO',null,'Ana','Total','cierre-total@pgtap.example','1111111111'),
  ('dddddddd-0000-0000-0000-0000000000f2','LB-99102','eeeeeeee-0000-0000-0000-0000000000f2','ffffffff-0000-0000-0000-0000000000f2','cccccccc-0000-0000-0000-0000000000f2','NEW',100,100,'MERCADO_PAGO',null,'Ana','Parcial','cierre-parcial@pgtap.example','1111111112'),
  ('dddddddd-0000-0000-0000-0000000000f3','LB-99103','eeeeeeee-0000-0000-0000-0000000000f3','ffffffff-0000-0000-0000-0000000000f3','cccccccc-0000-0000-0000-0000000000f3','NEW',100,100,'MERCADO_PAGO',null,'Ana','Adicional','cierre-adicional@pgtap.example','1111111113'),
  ('dddddddd-0000-0000-0000-0000000000f4','LB-99104','eeeeeeee-0000-0000-0000-0000000000f4','ffffffff-0000-0000-0000-0000000000f4','cccccccc-0000-0000-0000-0000000000f4','NEW',100,100,'MERCADO_PAGO',null,'Ana','Moneda','cierre-moneda@pgtap.example','1111111114'),
  ('dddddddd-0000-0000-0000-0000000000f5','LB-99105','eeeeeeee-0000-0000-0000-0000000000f5','ffffffff-0000-0000-0000-0000000000f5','cccccccc-0000-0000-0000-0000000000f5','NEW',100,100,'MERCADO_PAGO',null,'Ana','Ausente','cierre-ausente@pgtap.example','1111111115'),
  ('dddddddd-0000-0000-0000-0000000000f6','LB-99106','eeeeeeee-0000-0000-0000-0000000000f6','ffffffff-0000-0000-0000-0000000000f6','cccccccc-0000-0000-0000-0000000000f6','NEW',100,100,'MERCADO_PAGO',null,'Ana','Manual','cierre-manual@pgtap.example','1111111116'),
  ('dddddddd-0000-0000-0000-0000000000f7','LB-99107','eeeeeeee-0000-0000-0000-0000000000f7','ffffffff-0000-0000-0000-0000000000f7','cccccccc-0000-0000-0000-0000000000f7','NEW',100,100,'MERCADO_PAGO',null,'Ana','Contracargo','cierre-contracargo@pgtap.example','1111111117'),
  ('dddddddd-0000-0000-0000-0000000000f8','LB-99108','eeeeeeee-0000-0000-0000-0000000000f8','ffffffff-0000-0000-0000-0000000000f8','cccccccc-0000-0000-0000-0000000000f8','CONFIRMED',100,100,'BANK_TRANSFER',now(),'Ana','Transferencia','cierre-transferencia@pgtap.example','1111111118');

insert into public.mp_payment_attempts (id,order_id,attempt_number,status,payment_id) values
  ('abababab-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f1',1,'pending',null),
  ('abababab-0000-0000-0000-0000000000f2','dddddddd-0000-0000-0000-0000000000f2',1,'pending',null),
  ('abababab-0000-0000-0000-0000000000f3','dddddddd-0000-0000-0000-0000000000f3',1,'pending',null),
  ('abababab-0000-0000-0000-0000000000f4','dddddddd-0000-0000-0000-0000000000f4',1,'pending',null),
  ('abababab-0000-0000-0000-0000000000f5','dddddddd-0000-0000-0000-0000000000f5',1,'pending',null),
  ('abababab-0000-0000-0000-0000000000f6','dddddddd-0000-0000-0000-0000000000f6',1,'pending',null),
  ('abababab-0000-0000-0000-0000000000f7','dddddddd-0000-0000-0000-0000000000f7',1,'pending',null),
  ('abababab-0000-0000-0000-0000000000f8','dddddddd-0000-0000-0000-0000000000f8',1,'pending',null);

set local role service_role;

-- Principal: aprobar, cancelar creando refund pendiente y recibir evidencia total ARS.
select lives_ok($$select public.mp_registrar_pago('cierre-total-approved','pay-cierre-total','abababab-0000-0000-0000-0000000000f1','approved',100,'ARS',null,null)$$,'se registra la aprobacion del pago principal total');
select lives_ok($$select public.admin_cancel_order('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f1',2,'ORDER_ERROR','Pedido duplicado',true,null,'[{"id":"abababab-0000-0000-0000-0000000000f1","status":"approved","payment_id":"pay-cierre-total"}]'::jsonb)$$,'la cancelacion crea la devolucion principal pendiente');
select is((select status from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f1'),'PENDING','el refund queda pendiente antes del webhook total');
select lives_ok($$select public.mp_registrar_pago('cierre-total-refunded','pay-cierre-total','abababab-0000-0000-0000-0000000000f1','refunded',100,'ARS','refunded',100)$$,'el webhook informa reintegro total en ARS');
select is((select status from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f1'),'DONE','la evidencia total cierra la devolucion principal');
select is((select completion_origin||':'||completion_reference from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f1'),'MERCADO_PAGO:pay-cierre-total','se conserva origen y referencia del proveedor');
select ok((select completed_at is not null from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f1'),'el cierre automatico registra fecha');
select ok(not public.mp_cliente_tiene_pago_abierto('cierre-total@pgtap.example'),'el email no conserva un pago abierto tras el reintegro');

-- Evidencia parcial: el refund sigue pendiente y se registra shortfall.
select lives_ok($$select public.mp_registrar_pago('cierre-parcial-approved','pay-cierre-parcial','abababab-0000-0000-0000-0000000000f2','approved',100,'ARS',null,null)$$,'se registra la aprobacion para el caso parcial');
select lives_ok($$select public.admin_cancel_order('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f2',2,'ORDER_ERROR','Pedido duplicado',true,null,'[{"id":"abababab-0000-0000-0000-0000000000f2","status":"approved","payment_id":"pay-cierre-parcial"}]'::jsonb)$$,'la cancelacion parcial crea refund pendiente');
select lives_ok($$select public.mp_registrar_pago('cierre-parcial-refunded','pay-cierre-parcial','abababab-0000-0000-0000-0000000000f2','refunded',100,'ARS','refunded',40)$$,'se recibe evidencia de reintegro parcial');
select is((select status from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f2'),'PENDING','el importe parcial no cierra el refund');
select ok(exists(select 1 from public.mp_payment_incidents where order_id='dddddddd-0000-0000-0000-0000000000f2' and kind='refund_shortfall' and incident_amount=40),'el importe parcial deja incidencia de shortfall');

-- Un refund del cobro adicional no sustituye ni cierra el refund del principal.
select lives_ok($$select public.mp_registrar_pago('cierre-adicional-approved','pay-cierre-principal','abababab-0000-0000-0000-0000000000f3','approved',100,'ARS',null,null)$$,'se aprueba el pago principal del caso adicional');
select lives_ok($$select public.admin_cancel_order('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f3',2,'ORDER_ERROR','Pedido duplicado',true,null,'[{"id":"abababab-0000-0000-0000-0000000000f3","status":"approved","payment_id":"pay-cierre-principal"}]'::jsonb)$$,'la cancelacion fija el refund al pago principal');
select lives_ok($$select public.mp_registrar_pago('cierre-adicional-refunded','pay-cierre-adicional','abababab-0000-0000-0000-0000000000f3','refunded',100,'ARS','refunded',100)$$,'se recibe reintegro total del cobro adicional');
select is((select status from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f3'),'PENDING','el reintegro adicional no cierra la devolucion principal');
select ok(exists(select 1 from public.mp_payment_incidents where order_id='dddddddd-0000-0000-0000-0000000000f3' and kind='additional_payment' and provider_reference='pay-cierre-adicional'),'el cobro adicional queda identificado como incidencia');

-- Moneda distinta y monto ausente son evidencia insuficiente independiente.
select lives_ok($$select public.mp_registrar_pago('cierre-moneda-approved','pay-cierre-moneda','abababab-0000-0000-0000-0000000000f4','approved',100,'ARS',null,null)$$,'se aprueba el pago del caso moneda');
select lives_ok($$select public.admin_cancel_order('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f4',2,'ORDER_ERROR','Pedido duplicado',true,null,'[{"id":"abababab-0000-0000-0000-0000000000f4","status":"approved","payment_id":"pay-cierre-moneda"}]'::jsonb)$$,'la cancelacion crea refund para probar moneda');
select lives_ok($$select public.mp_registrar_pago('cierre-moneda-refunded','pay-cierre-moneda','abababab-0000-0000-0000-0000000000f4','refunded',100,'USD','refunded',100)$$,'se recibe refund con moneda distinta');
select is((select status from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f4'),'PENDING','la moneda distinta no cierra el refund');
select ok(exists(select 1 from public.mp_payment_incidents where order_id='dddddddd-0000-0000-0000-0000000000f4' and kind='currency_mismatch'),'la moneda distinta queda como incidencia');

select lives_ok($$select public.mp_registrar_pago('cierre-ausente-approved','pay-cierre-ausente','abababab-0000-0000-0000-0000000000f5','approved',100,'ARS',null,null)$$,'se aprueba el pago del caso sin evidencia');
select lives_ok($$select public.admin_cancel_order('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f5',2,'ORDER_ERROR','Pedido duplicado',true,null,'[{"id":"abababab-0000-0000-0000-0000000000f5","status":"approved","payment_id":"pay-cierre-ausente"}]'::jsonb)$$,'la cancelacion crea refund para probar evidencia ausente');
select lives_ok($$select public.mp_registrar_pago('cierre-ausente-refunded','pay-cierre-ausente','abababab-0000-0000-0000-0000000000f5','refunded',100,'ARS','refunded',null)$$,'se recibe refund sin importe reintegrado');
select is((select status from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f5'),'PENDING','la falta de importe no cierra el refund');
select ok(exists(select 1 from public.mp_payment_incidents where order_id='dddddddd-0000-0000-0000-0000000000f5' and kind='refund_evidence_missing'),'la falta de importe deja incidencia de evidencia ausente');

-- La finalizacion manual prevalece frente a un evento repetido de Mercado Pago.
select lives_ok($$select public.mp_registrar_pago('cierre-manual-approved','pay-cierre-manual','abababab-0000-0000-0000-0000000000f6','approved',100,'ARS',null,null)$$,'se aprueba el pago del caso de cierre manual');
select lives_ok($$select public.admin_cancel_order('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f6',2,'ORDER_ERROR','Pedido duplicado',true,null,'[{"id":"abababab-0000-0000-0000-0000000000f6","status":"approved","payment_id":"pay-cierre-manual"}]'::jsonb)$$,'la cancelacion crea refund antes del cierre manual');
select lives_ok($$select public.admin_refund_complete('aaaaaaaa-0000-0000-0000-0000000000f1',(select id from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f6'),'comprobante-manual-cierre')$$,'el administrador cierra el refund manualmente');
select lives_ok($$select public.mp_registrar_pago('cierre-manual-refunded','pay-cierre-manual','abababab-0000-0000-0000-0000000000f6','refunded',100,'ARS','refunded',100)$$,'se procesa el primer evento MP posterior al cierre manual');
select lives_ok($$select public.mp_registrar_pago('cierre-manual-refunded','pay-cierre-manual','abababab-0000-0000-0000-0000000000f6','refunded',100,'ARS','refunded',100)$$,'se repite el mismo evento MP de forma idempotente');
select is((select status from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f6'),'DONE','el evento no reabre la devolucion manual');
select is((select completion_origin||':'||completion_reference from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f6'),'ADMIN:comprobante-manual-cierre','el cierre conserva origen y referencia manual');
select is((select count(*) from public.mp_webhook_events where event_key='cierre-manual-refunded'),1::bigint,'el mismo evento queda registrado una sola vez');
select is((select count(*) from public.audit_logs where action='ORDER_REFUND_MP_COMPLETE' and entity_id=(select id from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f6')),0::bigint,'el evento repetido no agrega auditoria de cierre MP');

-- El contracargo sin importe confirmado no cierra el refund.
select lives_ok($$select public.mp_registrar_pago('cierre-contracargo-charged','pay-cierre-contracargo','abababab-0000-0000-0000-0000000000f7','approved',100,'ARS',null,null)$$,'se aprueba el pago antes del contracargo');
select lives_ok($$select public.admin_cancel_order('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f7',2,'ORDER_ERROR','Pedido duplicado',true,null,'[{"id":"abababab-0000-0000-0000-0000000000f7","status":"approved","payment_id":"pay-cierre-contracargo"}]'::jsonb)$$,'la cancelacion crea refund pendiente para el contracargo');
select lives_ok($$select public.mp_registrar_pago('cierre-contracargo-status','pay-cierre-contracargo','abababab-0000-0000-0000-0000000000f7','charged_back',100,'ARS','in_process',null)$$,'el estado charged_back no trae importe confirmado');
select lives_ok($$select public.mp_registrar_incidencia('cierre-contracargo-reimbursed','topic_chargebacks_wh','case-cierre-contracargo','pay-cierre-contracargo','reimbursed',null,null)$$,'la incidencia de contracargo informa reintegro sin importe ni moneda');
select is((select status from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f7'),'PENDING','el contracargo sin evidencia confirmada deja refund pendiente');
select ok(exists(select 1 from public.mp_payment_incidents where order_id='dddddddd-0000-0000-0000-0000000000f7' and kind='refund_evidence_missing'),'el contracargo sin importe queda como evidencia ausente');

-- Un evento de Mercado Pago no puede cerrar un refund de transferencia.
select lives_ok($$select public.admin_cancel_order('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f8',1,'ORDER_ERROR','Pedido duplicado',true,null,'[]'::jsonb)$$,'la cancelacion de transferencia crea refund pendiente');
select lives_ok($$select public.mp_registrar_pago('cierre-transferencia-refunded','pay-cierre-transferencia','abababab-0000-0000-0000-0000000000f8','refunded',100,'ARS','refunded',100)$$,'se recibe evento MP asociado al pedido de transferencia');
select is((select status from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f8'),'PENDING','el evento MP no cierra la devolucion de transferencia');
select is((select payment_method from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f8'),'BANK_TRANSFER','la devolucion conserva el medio transferencia');

reset role;
select * from finish();
rollback;
