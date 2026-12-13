-- Pruebas pgTAP para transiciones, concurrencia optimista y bloqueo fiscal de admin-pedidos.
-- Autocontenida: datos ficticios, transacción revertida al final. Ejecutar con Supabase local.
begin;
select plan(71);

insert into auth.users (id, aud, role, email) values
  ('aaaaaaaa-0000-0000-0000-0000000000f1','authenticated','authenticated','admin-pedidos@pgtap.example');
insert into public.admin_profiles (id,email,full_name,role_id)
select 'aaaaaaaa-0000-0000-0000-0000000000f1','admin-pedidos@pgtap.example','Admin pedidos',id
from public.roles where code='SUPER_ADMIN';
insert into auth.users (id, aud, role, email) values
  ('aaaaaaaa-0000-0000-0000-0000000000f2','authenticated','authenticated','admin-pedidos-limitado@pgtap.example');
insert into public.roles (id,name) values ('bbbbbbbb-0000-0000-0000-0000000000f1','Pedidos limitado');
insert into public.role_permissions (role_id,permission_id)
select 'bbbbbbbb-0000-0000-0000-0000000000f1',id from public.permissions
where (module='ORDERS' and action in ('VIEW','EDIT')) or (module='CUSTOMERS' and action='EDIT') or (module='SETTINGS' and action='VIEW');
insert into public.admin_profiles (id,email,full_name,role_id)
values ('aaaaaaaa-0000-0000-0000-0000000000f2','admin-pedidos-limitado@pgtap.example','Admin limitado','bbbbbbbb-0000-0000-0000-0000000000f1');

insert into public.customers (id,first_name,last_name,email,phone) values
  ('cccccccc-0000-0000-0000-0000000000f1','Ana','Prueba','ana-pedidos@pgtap.example','1111111111');
insert into public.orders (id,order_number,public_token,client_request_id,customer_id,status,subtotal,total,
  contact_first_name,contact_last_name,contact_email,contact_phone)
values
  ('dddddddd-0000-0000-0000-0000000000f1','LB-99001','eeeeeeee-0000-0000-0000-0000000000f1','ffffffff-0000-0000-0000-0000000000f1','cccccccc-0000-0000-0000-0000000000f1','NEW',100,100,'Ana','Prueba','ana-pedidos@pgtap.example','1111111111'),
  ('dddddddd-0000-0000-0000-0000000000f2','LB-99002','eeeeeeee-0000-0000-0000-0000000000f2','ffffffff-0000-0000-0000-0000000000f2','cccccccc-0000-0000-0000-0000000000f1','NEW',100,100,'Ana','Prueba','ana-pedidos@pgtap.example','1111111111'),
  ('dddddddd-0000-0000-0000-0000000000f3','LB-99003','eeeeeeee-0000-0000-0000-0000000000f3','ffffffff-0000-0000-0000-0000000000f3','cccccccc-0000-0000-0000-0000000000f1','NEW',100,100,'Ana','Prueba','ana-pedidos@pgtap.example','1111111111');
insert into public.order_items (id,order_id,product_name_snapshot,unit_price,quantity,subtotal,vat_rate_snapshot)
values ('abababab-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f2','Cuaderno ficticio',100,1,100,21);
insert into public.orders (id,order_number,public_token,client_request_id,customer_id,status,subtotal,total,
  contact_first_name,contact_last_name,contact_email,contact_phone)
values
  ('dddddddd-0000-0000-0000-0000000000f4','LB-99004','eeeeeeee-0000-0000-0000-0000000000f4','ffffffff-0000-0000-0000-0000000000f5','cccccccc-0000-0000-0000-0000000000f1','NEW',100,100,'Ana','Prueba','ana-pedidos@pgtap.example','1111111111'),
  ('dddddddd-0000-0000-0000-0000000000f5','LB-99005','eeeeeeee-0000-0000-0000-0000000000f5','ffffffff-0000-0000-0000-0000000000f6','cccccccc-0000-0000-0000-0000000000f1','NEW',100,100,'Ana','Prueba','ana-pedidos@pgtap.example','1111111111'),
  ('dddddddd-0000-0000-0000-0000000000f6','LB-99006','eeeeeeee-0000-0000-0000-0000000000f6','ffffffff-0000-0000-0000-0000000000f7','cccccccc-0000-0000-0000-0000000000f1','NEW',100,100,'Ana','Prueba','ana-pedidos@pgtap.example','1111111111');
insert into public.orders (id,order_number,public_token,client_request_id,customer_id,status,subtotal,total,payment_confirmed_at,
  contact_first_name,contact_last_name,contact_email,contact_phone)
values ('dddddddd-0000-0000-0000-0000000000f7','LB-99007','eeeeeeee-0000-0000-0000-0000000000f7','ffffffff-0000-0000-0000-0000000000f8',
  'cccccccc-0000-0000-0000-0000000000f1','CONFIRMED',100,100,now(),'Ana','Prueba','ana-pedidos@pgtap.example','1111111111');

set local role service_role;
select throws_ok($$select public.admin_order_transition('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f7',1,'CANCELLED','Pago confirmado')$$,
  'P0001','pedido_requiere_devolucion','la RPC de transición antigua rechaza cancelar pedidos con pago confirmado');
select ok((select status='CONFIRMED' and version=1 from public.orders where id='dddddddd-0000-0000-0000-0000000000f7')
  and not exists(select 1 from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f7'),
  'la RPC antigua no modifica el pedido ni crea una devolución');
select is(public.admin_order_transition('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f2',1,'CONFIRMED',null),2,
  'el fixture fiscal pasa por la transición NEW a CONFIRMED y recibe versión 2');
select ok((select status='CONFIRMED' and payment_confirmed_at is not null and version=2 from public.orders where id='dddddddd-0000-0000-0000-0000000000f2'),
  'la factura reservada se monta sobre un pedido confirmado por RPC');
select is(public.admin_order_transition('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f1',1,'CONFIRMED',null),2,
  'confirmar actualiza la versión esperada');
select is((select status from public.orders where id='dddddddd-0000-0000-0000-0000000000f1'),'CONFIRMED','confirmar persiste el estado');
select ok((select payment_confirmed_at is not null from public.orders where id='dddddddd-0000-0000-0000-0000000000f1'),'confirmar fija la fecha de pago');
select is((select count(*) from public.order_status_history where order_id='dddddddd-0000-0000-0000-0000000000f1'),1::bigint,'confirmar agrega exactamente un evento al historial');
select throws_ok($$select public.admin_order_transition('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f1',1,'COMPLETED',null)$$,
  'P0001','admin_conflicto','una versión obsoleta no cambia el pedido');
select is((select version from public.orders where id='dddddddd-0000-0000-0000-0000000000f1'),2,'el conflicto conserva la versión');
select throws_ok($$select public.admin_order_transition('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f1',2,'CANCELLED',' ')$$,
  'P0001','pedido_motivo_requerido','cancelar exige motivo');
select is(public.admin_order_transition('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f1',2,'COMPLETED',null),3,
  'confirmado puede finalizar');
select is((select completed_at is not null from public.orders where id='dddddddd-0000-0000-0000-0000000000f1'),true,'finalizar registra fecha');
select is(public.admin_order_transition('aaaaaaaa-0000-0000-0000-0000000000f2','dddddddd-0000-0000-0000-0000000000f3',1,'CONFIRMED',null),2,
  'ORDERS:EDIT alcanza para confirmar');
select throws_ok($$select public.admin_order_transition('aaaaaaaa-0000-0000-0000-0000000000f2','dddddddd-0000-0000-0000-0000000000f3',2,'CANCELLED','Pedido duplicado')$$,
  'P0001','admin_sin_permiso','ORDERS:EDIT sin DELETE no alcanza para cancelar');

with pre as materialized (select version from public.customers where id='cccccccc-0000-0000-0000-0000000000f1'),
actual as materialized (select public.admin_customer_update('aaaaaaaa-0000-0000-0000-0000000000f2','cccccccc-0000-0000-0000-0000000000f1',
  (select version from pre),'Ana nueva','Prueba','2222222222','CUIT','20123456789','RESPONSABLE_INSCRIPTO','Librería Prueba') as version)
select is((select version from actual),(select version+1 from pre),
  'CUSTOMERS:EDIT actualiza con versión vigente');
select is((select email from public.customers where id='cccccccc-0000-0000-0000-0000000000f1'),'ana-pedidos@pgtap.example','la edición no altera email');
select is((select document_type||':'||document_number||':'||tax_condition||':'||business_name from public.customers where id='cccccccc-0000-0000-0000-0000000000f1'),
  'CUIT:20123456789:RESPONSABLE_INSCRIPTO:Librería Prueba','CUSTOMERS:EDIT conserva los datos fiscales editables');
select throws_ok($$select public.admin_customer_update('aaaaaaaa-0000-0000-0000-0000000000f2','cccccccc-0000-0000-0000-0000000000f1',(select version-1 from public.customers where id='cccccccc-0000-0000-0000-0000000000f1'),'Otra','Persona','3333333333')$$,
  'P0001','admin_conflicto','CUSTOMERS:EDIT rechaza versión obsoleta');
with pre as materialized (select version from public.settings where id=1),
actual as materialized (select public.admin_settings_update('aaaaaaaa-0000-0000-0000-0000000000f1',(select version from pre),'compra','{"purchaseEnabled":false}'::jsonb) as version)
select is((select version from actual),(select version+1 from pre),
  'SETTINGS:EDIT actualiza la sección de compra');
select is((select purchase_enabled from public.settings where id=1),false,'la pausa de compra queda persistida');
select throws_ok($$select * from public.create_order('ffffffff-0000-0000-0000-0000000000f4',
  '{"first_name":"Cliente","last_name":"Nuevo","email":"nuevo-pedidos@pgtap.example","phone":"1111111111"}'::jsonb,null,
  '[{"product_id":"00000000-0000-0000-0000-000000000001"}]'::jsonb,100,100)$$,
  'P0001','compra_pausada','la base rechaza pedidos nuevos cuando la compra está pausada');
select is((select count(*) from public.orders where client_request_id='ffffffff-0000-0000-0000-0000000000f4'),0::bigint,
  'la pausa no deja un pedido parcial');
select is((select ya_existia from public.create_order('ffffffff-0000-0000-0000-0000000000f2',
  '{"first_name":"Ana","last_name":"Prueba","email":"ana-pedidos@pgtap.example","phone":"1111111111"}'::jsonb,null,
  '[{"product_id":"00000000-0000-0000-0000-000000000001"}]'::jsonb,100,100)),true,
  'el reintento idempotente previo sigue devolviendo el pedido con compra pausada');
select throws_ok($$select public.admin_settings_update('aaaaaaaa-0000-0000-0000-0000000000f1',(select version-1 from public.settings where id=1),'compra','{"purchaseEnabled":true}'::jsonb)$$,
  'P0001','admin_conflicto','SETTINGS rechaza versión obsoleta');
select throws_ok($$select public.admin_settings_update('aaaaaaaa-0000-0000-0000-0000000000f2',(select version from public.settings where id=1),'compra','{"purchaseEnabled":true}'::jsonb)$$,
  'P0001','admin_sin_permiso','SETTINGS:VIEW no permite editar');
select ok(not has_table_privilege('anon','public.order_status_history','SELECT') and not has_table_privilege('authenticated','public.order_status_history','SELECT'),
  'historial de estados no es legible por anon ni authenticated');
select ok(not has_table_privilege('anon','public.orders','SELECT') and not has_table_privilege('authenticated','public.orders','SELECT')
  and not has_table_privilege('anon','public.arca_invoices','SELECT') and not has_table_privilege('authenticated','public.arca_invoices','SELECT'),
  'pedidos e invoices siguen privados para anon y authenticated');
select ok(has_function_privilege('service_role','public.admin_order_transition(uuid,uuid,integer,text,text)','EXECUTE')
  and not has_function_privilege('authenticated','public.admin_order_transition(uuid,uuid,integer,text,text)','EXECUTE'),
  'RPC de transición queda sólo para service_role');
select is((select count(*) from public.order_status_history where order_id='dddddddd-0000-0000-0000-0000000000f3'),1::bigint,
  'una transición denegada no agrega historial');

insert into public.withdrawal_requests (id,confirmation_code,order_number_entered,email,reason)
values ('abababab-0000-0000-0000-0000000000f4','ARR-ABCDEFG2','LB-99002','ana-pedidos@pgtap.example','Ficticio');
select lives_ok($$select public.admin_withdrawal_attend('aaaaaaaa-0000-0000-0000-0000000000f1','abababab-0000-0000-0000-0000000000f4','dddddddd-0000-0000-0000-0000000000f1','Nota interna ficticia')$$,
  'atiende y recalcula la coincidencia exacta aunque el cliente envíe otro pedido');
select is((select status from public.withdrawal_requests where id='abababab-0000-0000-0000-0000000000f4'),'ATTENDED','la atención es terminal');
select is((select order_id from public.withdrawal_requests where id='abababab-0000-0000-0000-0000000000f4'),'dddddddd-0000-0000-0000-0000000000f2','el ID asociado sale del cotejo de número y email en snapshots');
select is((select internal_note from public.withdrawal_requests where id='abababab-0000-0000-0000-0000000000f4'),'Nota interna ficticia','la nota interna queda persistida');
select ok((select handled_by='aaaaaaaa-0000-0000-0000-0000000000f1' and handled_at is not null from public.withdrawal_requests where id='abababab-0000-0000-0000-0000000000f4'),
  'la atención conserva responsable y fecha');
select throws_ok($$select public.admin_withdrawal_attend('aaaaaaaa-0000-0000-0000-0000000000f1','abababab-0000-0000-0000-0000000000f4','dddddddd-0000-0000-0000-0000000000f2',null)$$,
  'P0001','admin_conflicto','la solicitud atendida no se reabre');
insert into public.withdrawal_requests (id,confirmation_code,order_number_entered,email,reason)
values ('abababab-0000-0000-0000-0000000000f5','ARR-ABCDEFG3','LB-99002','otro@pgtap.example','Discrepancia ficticia');
select lives_ok($$select public.admin_withdrawal_attend('aaaaaaaa-0000-0000-0000-0000000000f1','abababab-0000-0000-0000-0000000000f5','dddddddd-0000-0000-0000-0000000000f2',null)$$,
  'atiende discrepancia sin asociar el pedido sugerido por el cliente');
select is((select order_id from public.withdrawal_requests where id='abababab-0000-0000-0000-0000000000f5'),null::uuid,'email discrepante no crea vínculo');
insert into public.withdrawal_requests (id,confirmation_code,order_number_entered,email,reason)
values ('abababab-0000-0000-0000-0000000000f6','ARR-ABCDEFG4','LB-99099','ana-pedidos@pgtap.example','Sin pedido ficticio');
select lives_ok($$select public.admin_withdrawal_attend('aaaaaaaa-0000-0000-0000-0000000000f1','abababab-0000-0000-0000-0000000000f6','dddddddd-0000-0000-0000-0000000000f2',null)$$,
  'atiende solicitud sin número coincidente sin confiar en el ID del cliente');
select is((select order_id from public.withdrawal_requests where id='abababab-0000-0000-0000-0000000000f6'),null::uuid,'número inexistente no crea vínculo');

-- La reserva fiscal y la cancelación comparten el lock del pedido; una factura abierta bloquea cancelar.
insert into public.arca_invoices (id,order_id,issuer_cuit,point_of_sale,voucher_type,voucher_number,status,payload,total,created_by)
values ('abababab-0000-0000-0000-0000000000f2','dddddddd-0000-0000-0000-0000000000f2','20123456789',3,6,9001,'reserved',
  jsonb_build_object('items',jsonb_build_array(jsonb_build_object('order_item_id','abababab-0000-0000-0000-0000000000f1','original_vat_rate',21,'applied_vat_rate',21,'description','Cuaderno ficticio','quantity',1,'subtotal',100,'taxable_base',82.64,'vat_amount',17.36,'exempt_amount',0)),'total',100),
  100,'aaaaaaaa-0000-0000-0000-0000000000f1');
insert into public.arca_invoice_attempts (id,invoice_id,status,reserved_number,payload,created_by)
values ('abababab-0000-0000-0000-0000000000f3','abababab-0000-0000-0000-0000000000f2','reserved',9001,
  (select payload from public.arca_invoices where id='abababab-0000-0000-0000-0000000000f2'),'aaaaaaaa-0000-0000-0000-0000000000f1');
select throws_ok($$select public.admin_order_transition('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f2',2,'CANCELLED','Pedido duplicado')$$,
  'P0001','pedido_bloqueado_por_factura','reservada impide cancelar');
select throws_ok($$select public.arca_actualizar_intento('aaaaaaaa-0000-0000-0000-0000000000f1','abababab-0000-0000-0000-0000000000f3','absent','{}'::jsonb)$$,
  'P0001','arca_evidencia_ausencia_invalida','ausencia sin consulta y misma serie es rechazada');
select lives_ok($$select public.arca_actualizar_intento('aaaaaaaa-0000-0000-0000-0000000000f1','abababab-0000-0000-0000-0000000000f3','absent',
  '{"consulted":true,"issuer_cuit":"20123456789","point_of_sale":3,"voucher_type":6,"voucher_number":9001}'::jsonb)$$,
  'ausencia consultada de la misma serie resuelve el intento');
select is((select status from public.arca_invoices where id='abababab-0000-0000-0000-0000000000f2'),'absent','la factura queda ausente confirmado');
select is(public.admin_cancel_order('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f2',2,'ORDER_ERROR','Pedido duplicado',true,null,'[]'::jsonb),3,
  'rechazo/ausencia definitiva libera la cancelación pagada con devolución');
select is((select cancellation_reason from public.orders where id='dddddddd-0000-0000-0000-0000000000f2'),'Pedido duplicado','se conserva motivo de cancelación');
select is((select status from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f2'),'PENDING','la cancelación pagada registra devolución pendiente');
select throws_ok($$select public.admin_refund_complete('aaaaaaaa-0000-0000-0000-0000000000f2',(select id from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f2'),'ref limitada')$$,
  'P0001','admin_sin_permiso','EDIT sin ORDERS:REFUND no permite cerrar devolución');
select lives_ok($$select public.admin_refund_complete('aaaaaaaa-0000-0000-0000-0000000000f1',(select id from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f2'),'transferencia ficticia')$$,
  'superadmin registra el cierre manual con referencia');
select is((select status from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f2'),'DONE','el cierre manual cambia el estado una vez');
select ok((select completed_by='aaaaaaaa-0000-0000-0000-0000000000f1' and completion_reference='transferencia ficticia' and completed_at is not null and completion_origin='ADMIN' from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f2'),
  'el cierre manual conserva actor, fecha, referencia y origen');
select throws_ok($$select public.arca_reservar_factura(
  'aaaaaaaa-0000-0000-0000-0000000000f1'::uuid,
  'dddddddd-0000-0000-0000-0000000000f2'::uuid,
  '20123456789'::text,3::integer,6::smallint,9001::bigint,
  (select payload from public.arca_invoices where id='abababab-0000-0000-0000-0000000000f2')::jsonb,false::boolean)$$,
  'P0001','arca_pedido_no_facturable','cancelar antes impide reservar luego');
insert into public.arca_invoices (id,order_id,issuer_cuit,point_of_sale,voucher_type,voucher_number,status,payload,cae,cae_expires_on,total,created_by)
values ('abababab-0000-0000-0000-0000000000f4','dddddddd-0000-0000-0000-0000000000f3','20123456789',3,6,9002,'authorized','{}'::jsonb,'12345678901234',current_date+10,100,
  'aaaaaaaa-0000-0000-0000-0000000000f1');
select throws_ok($$select public.admin_order_transition('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f3',2,'CANCELLED','Factura autorizada')$$,
  'P0001','pedido_bloqueado_por_factura','factura autorizada bloquea cancelación');
select is((select count(*) from public.audit_logs where admin_user_id='aaaaaaaa-0000-0000-0000-0000000000f1' and action='ORDER_STATUS_CHANGE'),4::bigint,
  'el superadministrador tiene cuatro cambios de estado auditados, incluidos los de cancelación y devolución');
select is((select count(*) from public.audit_logs where admin_user_id='aaaaaaaa-0000-0000-0000-0000000000f2' and action='ORDER_STATUS_CHANGE'),1::bigint,
  'el cambio exitoso del administrador limitado también queda auditado');
select is((select count(*) from public.audit_logs where action='ORDER_STATUS_CHANGE'),5::bigint,
  'los cinco cambios exitosos de estado están auditados y los intentos rechazados no agregan eventos');

select is(public.admin_order_transition('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f4',1,'CANCELLED',repeat('m',1000)),2,
  'el motivo de cancelación admite el máximo de 1000 caracteres');
select is((select char_length(reason) from public.order_status_history where order_id='dddddddd-0000-0000-0000-0000000000f4'),1000,
  'el historial conserva el motivo máximo');
select is(public.admin_order_transition('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f5',1,'CANCELLED','x'),2,
  'el motivo de cancelación admite el mínimo de un carácter');
select is((select char_length(cancellation_reason) from public.orders where id='dddddddd-0000-0000-0000-0000000000f5'),1,
  'el pedido conserva el motivo mínimo');
select throws_ok($$select public.admin_order_transition('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f6',1,'CANCELLED',repeat('x',1001))$$,
  'P0001','pedido_motivo_requerido','rechaza motivo de más de 1000 caracteres');

-- Pago automático y confirmación manual compiten sobre la misma fila y la versión del pedido.
update public.orders set payment_method='MERCADO_PAGO' where id='dddddddd-0000-0000-0000-0000000000f6';
insert into public.mp_payment_attempts(id,order_id,attempt_number,status,payment_id)
values ('abababab-0000-0000-0000-0000000000f7','dddddddd-0000-0000-0000-0000000000f6',1,'pending',null);
select throws_ok($$select public.admin_order_transition('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f6',1,'CONFIRMED',null)$$,
  'P0001','pedido_confirmacion_manual_no_permitida','la confirmación manual no puede adelantarse al webhook de Mercado Pago');
select lives_ok($$select public.mp_registrar_pago('evt-mp-prueba-001','pay-mp-prueba-001','abababab-0000-0000-0000-0000000000f7','approved',100,'ARS','accredited',null)$$,
  'el webhook aprobado toma el bloqueo y registra el pago');
select is((select status from public.orders where id='dddddddd-0000-0000-0000-0000000000f6'),'CONFIRMED','el webhook confirma el pedido Mercado Pago');
select ok((select version=2 and payment_confirmed_at is not null from public.orders where id='dddddddd-0000-0000-0000-0000000000f6'),
  'el webhook incrementa versión e informa pago confirmado para invalidar ediciones concurrentes');
select is((select origin||':'||provider_reference from public.order_status_history where order_id='dddddddd-0000-0000-0000-0000000000f6'),
  'MERCADO_PAGO:pay-mp-prueba-001','la confirmación automática conserva origen y referencia en el historial');
select throws_ok($$select public.admin_order_transition('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f6',1,'CONFIRMED',null)$$,
  'P0001','admin_conflicto','si el webhook gana el bloqueo, la versión obsoleta impide confirmar otra vez');
select is((select count(*) from public.order_status_history where order_id='dddddddd-0000-0000-0000-0000000000f6'),1::bigint,
  'la confirmación automática ganadora deja un único evento de historial');
select is(public.admin_cancel_order('aaaaaaaa-0000-0000-0000-0000000000f1','dddddddd-0000-0000-0000-0000000000f6',2,'ORDER_ERROR','Pedido duplicado',true,null,
  '[{"id":"abababab-0000-0000-0000-0000000000f7","status":"approved","payment_id":"pay-mp-prueba-001"}]'::jsonb),3,
  'se crea la devolución principal ligada al pago confirmado');
select lives_ok($$select public.mp_registrar_pago('evt-mp-adicional','pay-mp-adicional','abababab-0000-0000-0000-0000000000f7','refunded',100,'ARS','refunded',100)$$,
  'el reintegro total de un cobro adicional se registra sin sustituir el principal');
select ok((select status='PENDING' from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f6')
  and (select mp_payment_id='pay-mp-prueba-001' from public.order_refunds where order_id='dddddddd-0000-0000-0000-0000000000f6')
  and exists(select 1 from public.mp_payment_incidents where order_id='dddddddd-0000-0000-0000-0000000000f6' and kind='additional_payment' and provider_reference='pay-mp-adicional'),
  'el cobro adicional reintegrado deja pendiente la devolución principal fijada al pago confirmado');

reset role;
select * from finish();
rollback;
