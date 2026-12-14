-- Datos sintéticos. Solo en Supabase local, sin emisión externa.
begin;
select no_plan();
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

create function pg_temp.actor() returns uuid language sql as $$
  select 'aaaaaaaa-0000-0000-0000-0000000000f1'::uuid
$$;
create function pg_temp.p(n int) returns uuid language sql as $$
  select md5('fiscal-test-' || n)::uuid
$$;
insert into public.orders(id,client_request_id,customer_id,order_number,status,subtotal,total,
 contact_first_name,contact_last_name,contact_email,contact_phone,payment_confirmed_at,created_at)
select pg_temp.p(n),gen_random_uuid(),'cccccccc-0000-0000-0000-0000000000f1','LB-'||(99000000+n),
 case when n=6 then 'CANCELLED' when n=7 then 'NEW' else 'CONFIRMED' end,
 n*100,n*100,'Ana','Prueba','fiscal@pgtap.example','1111111111',
 case when n=7 then null when n=8 then '2031-03-01 03:00Z'::timestamptz
      when n=2 then '2031-03-01 02:59:59Z'::timestamptz else '2031-02-01 03:00Z'::timestamptz end,
 '2031-01-01 12:00Z'
from generate_series(1,8) n;
update public.orders set billing_document_type='DNI',billing_document_number='12345678',
 billing_tax_condition='MONOTRIBUTISTA' where id=pg_temp.p(1);
insert into public.arca_invoices(order_id,issuer_cuit,point_of_sale,voucher_type,voucher_number,status,payload,total,created_by)
select pg_temp.p(n),'20123456786',99998,(case when n=2 then 1 else 6 end)::smallint,n,
 'reserved','{}',n*100,pg_temp.actor() from generate_series(2,3) n;
insert into public.arca_invoice_attempts(invoice_id,status,reserved_number,payload,created_by)
select id,'reserved',voucher_number,payload,created_by from public.arca_invoices where order_id in (pg_temp.p(2),pg_temp.p(3));

select ok((select relrowsecurity from pg_class where oid='public.order_fiscal_events'::regclass),'CA-06 RLS');
select ok(not has_table_privilege(r,'public.order_fiscal_events','SELECT') and
 not has_function_privilege(r,'public.fiscal_change(uuid,uuid,bigint,text,text)','EXECUTE'),'CA-06 sin acceso directo '||r)
from unnest(array['anon','authenticated']) r;
select ok(not has_table_privilege('service_role','public.order_fiscal_events','UPDATE,DELETE,TRUNCATE'),'CA-04 historial protegido');

set local role service_role;
select throws_ok($$select public.fiscal_change('aaaaaaaa-0000-0000-0000-0000000000f2',pg_temp.p(1),0,'counter',null)$$,
 'P0001','admin_sin_permiso','CA-06 ORDERS:EDIT no autoriza');
select throws_ok($$select public.fiscal_change(pg_temp.actor(),pg_temp.p(6),0,'counter',null)$$,
 'P0001','fiscal_conflict','CA-04 cancelado');
select throws_ok($$select public.fiscal_change(pg_temp.actor(),pg_temp.p(7),0,'counter',null)$$,
 'P0001','fiscal_conflict','CA-04 impago');
select throws_ok($$select public.fiscal_change(pg_temp.actor(),pg_temp.p(2),0,'counter',null)$$,
 'P0001','fiscal_conflict','CA-03 reservado');
select public.arca_actualizar_intento(pg_temp.actor(),a.id,'uncertain','{}')
 from public.arca_invoice_attempts a join public.arca_invoices i on i.id=a.invoice_id where i.order_id=pg_temp.p(2);
select throws_ok($$select public.fiscal_change(pg_temp.actor(),pg_temp.p(2),0,'unbilled',null)$$,
 'P0001','fiscal_conflict','H-01 no se permite marca con intento incierto');
select is(public.fiscal_detail(pg_temp.actor(),pg_temp.p(2))->>'state','pending','CA-03 incierto no emitido');
select public.arca_actualizar_intento(pg_temp.actor(),a.id,'authorized','{"cae":"12345678901234","cae_expires_on":"2031-03-10"}')
 from public.arca_invoice_attempts a join public.arca_invoices i on i.id=a.invoice_id where i.order_id in (pg_temp.p(2),pg_temp.p(3));
select is(public.fiscal_detail(pg_temp.actor(),pg_temp.p(2))->>'state','A','CA-03 autorización recuperada');
select is(public.fiscal_detail(pg_temp.actor(),pg_temp.p(3))->>'state','B','CA-03 autorización directa');
select throws_ok($$select public.fiscal_change(pg_temp.actor(),pg_temp.p(2),0,'pending',null)$$,
 'P0001','fiscal_conflict','CA-03 no deshacer autorización');
select throws_ok($$select public.fiscal_change(pg_temp.actor(),pg_temp.p(4),0,'counter',repeat('a',65))$$,
 'P0001','invalid_fiscal_change','CA-04 límite de caja');
select lives_ok($$select public.fiscal_change(pg_temp.actor(),pg_temp.p(4),0,'counter','0001')$$,'CA-04 caja');
select throws_ok($$select public.fiscal_change(pg_temp.actor(),pg_temp.p(4),0,'unbilled',null)$$,
 'P0001','fiscal_conflict','CA-04 versión obsoleta');
select throws_ok($$select public.arca_reservar_factura(pg_temp.actor(),pg_temp.p(4),'20123456786',1,6::smallint,0,'{}',false)$$,
 'P0001','fiscal_conflict','CA-03 reserva posterior a caja bloqueada');
select lives_ok($$select public.fiscal_change(pg_temp.actor(),pg_temp.p(5),0,'unbilled',null)$$,'CA-04 sin motivo');
select ok((select actor_id=pg_temp.actor() and created_at is not null and receipt_number='0001'
 from public.order_fiscal_events where order_id=pg_temp.p(4)),'CA-04 fecha, usuario y número');
select is((select count(*) from jsonb_array_elements(public.fiscal_pending(pg_temp.actor(),1)->'items') i
 where i->>'id' in (pg_temp.p(4)::text,pg_temp.p(5)::text)),0::bigint,'CA-04 la cola excluye registros manuales');
select throws_ok($$select public.fiscal_change(pg_temp.actor(),pg_temp.p(1),0,'unbilled',repeat('a',251))$$,
 'P0001','invalid_fiscal_change','CA-04 motivo demasiado largo');
select throws_ok($$select public.fiscal_change(pg_temp.actor(),pg_temp.p(1),0,'A',null)$$,
 'P0001','invalid_fiscal_change','CA-06 no se puede forzar una autorización');
select is((select billing_document_number from public.orders where id=pg_temp.p(1)),'12345678','CA-07 conserva DNI histórico');

reset role;
create function pg_temp.resumen(f text default null) returns jsonb language sql as $$
 select public.fiscal_summary(pg_temp.actor(),'2031-02-01','2031-02-28',f,1)
$$;
select is((pg_temp.resumen()->>'total')::int,5,'CA-05 ambos límites argentinos, excluye cancelado, marzo e impago');
select is((select sum((v->>'amount')::numeric) from jsonb_each(pg_temp.resumen()->'totals') t(k,v)),
 1500::numeric,'CA-05 suma sin duplicación');
select ok((pg_temp.resumen(k)->>'total')::int=1 and
 (pg_temp.resumen(k)#>>'{items,0,total}')::numeric=(v->>'amount')::numeric and
 (v->>'quantity')::int=1,'CA-05 coincidencia de lista y grupo '||k)
 from jsonb_each(pg_temp.resumen()->'totals') t(k,v);
select throws_ok($$delete from public.orders where id=pg_temp.p(4)$$,'23503',null,'CA-04 FK de pedido');
select throws_ok($$delete from public.admin_profiles where id=pg_temp.actor()$$,'23503',null,'CA-04 FK de perfil');
update public.orders set status='CANCELLED' where id=pg_temp.p(4);
select lives_ok($$select public.fiscal_change(pg_temp.actor(),pg_temp.p(4),
 (select version from public.order_fiscal_status where id=pg_temp.p(4)),'pending',null)$$,'CA-04 deshacer tras cancelar');
select is(jsonb_array_length(public.fiscal_detail(pg_temp.actor(),pg_temp.p(4))->'events'),2,'CA-04 reversión conserva historial');
select is((pg_temp.resumen('counter')->>'total')::int,0,'CA-05 grupo vacío');
update public.arca_invoices set voucher_type=11 where order_id=pg_temp.p(3);
select throws_ok($$select pg_temp.resumen()$$,'P0001','unsupported_voucher','CA-07 no reclasificar C');

insert into public.orders(id,client_request_id,customer_id,order_number,status,subtotal,total,
 contact_first_name,contact_last_name,contact_email,contact_phone,payment_confirmed_at)
select pg_temp.p(n),gen_random_uuid(),'cccccccc-0000-0000-0000-0000000000f1','LB-'||(99000000+n),
 'CONFIRMED',10,10,'Ana','Prueba','fiscal@pgtap.example','1111111111','2031-05-02 03:00Z'
from generate_series(100,1100) n;
select is((public.fiscal_summary(pg_temp.actor(),'2031-05-01','2031-05-31',null,1)->>'total')::int,1001,'CA-05 más de mil cobros');
select is(jsonb_array_length(public.fiscal_summary(pg_temp.actor(),'2031-05-01','2031-05-31',null,41)->'items'),1,'CA-05 última página');
select throws_ok($$select public.fiscal_summary(pg_temp.actor(),'2031-05-31','2031-05-01',null,1)$$,
 'P0001','invalid_period','CA-05 fechas invertidas');

select lives_ok($$select public.validate_checkout_billing(null)$$,'CA-01 consumidor final');
select lives_ok($$select public.validate_checkout_billing('{"document_type":"CUIT","document_number":"20123456786","tax_condition":"MONOTRIBUTISTA","business_name":"Prueba"}')$$,'CA-02 A');
select throws_ok($$select * from public.create_order(gen_random_uuid(),'{}','{"document_type":"DNI","document_number":"12345678","tax_condition":"MONOTRIBUTISTA","business_name":"Prueba"}','[{}]',10,10)$$,
 '22023','invalid_billing','CA-02 DNI rechazado por transferencia');
select throws_ok($$select * from public.create_order(gen_random_uuid(),'{}','{"document_type":"CUIT","document_number":"20123456780","tax_condition":"MONOTRIBUTISTA","business_name":"Prueba"}','[{}]',10,10,'MERCADO_PAGO')$$,
 '22023','invalid_cuit','CA-02 verificador rechazado en MP');
select throws_ok($$select public.validate_checkout_billing('{"document_type":"CUIT","document_number":20123456786,"tax_condition":"MONOTRIBUTISTA","business_name":"Prueba"}')$$,
 '22023','invalid_billing','CA-02 tipo JSON inválido');
select throws_ok($$select public.validate_checkout_billing('{}')$$,'22023','invalid_billing','CA-02 faltantes');
-- MP con un ítem ficticio sin producto (snapshot permitido) y reintento idéntico.
update public.settings set purchase_enabled=true where id=1;
create function pg_temp.compra_mp(clave uuid,correo text,datos jsonb) returns boolean language sql as $$
 select ya_existia from public.create_order(clave,
  jsonb_build_object('first_name','Ana','last_name','Ejemplo','email',correo,'phone','1111111111'),
  datos,'[{"product_name":"Prueba","quantity":1,"unit_price":10}]',10,10,'MERCADO_PAGO')
$$;
select is(pg_temp.compra_mp(pg_temp.p(2001),'cliente-mp-a@pgtap.example',
 '{"document_type":"CUIT","document_number":"30123456781","tax_condition":"RESPONSABLE_INSCRIPTO","business_name":"Prueba"}'),
 false,'CA-02 MP con A');
select is(pg_temp.compra_mp(pg_temp.p(2001),'cliente-mp-a@pgtap.example',null),true,'CA-07 reintento MP');
select is((select billing_document_number from public.orders where client_request_id=pg_temp.p(2001)),
 '30123456781','CA-07 el reintento no cambia la copia fiscal');
select is(pg_temp.compra_mp(pg_temp.p(2002),'cliente-mp-b@pgtap.example',null),false,'CA-01 MP sin A');
insert into public.order_items(id,order_id,product_name_snapshot,unit_price,quantity,subtotal,vat_rate_snapshot)
 values('81818181-0000-4000-8000-000000000008',pg_temp.p(8),'Libro',800,1,800,0);
-- La ausencia confirmada vuelve a habilitar el registro manual sin perder el intento.
insert into public.arca_invoices(order_id,issuer_cuit,point_of_sale,voucher_type,voucher_number,status,payload,total,created_by)
 values(pg_temp.p(8),'20123456786',99998,6,8,'reserved','{}',800,pg_temp.actor());
insert into public.arca_invoice_attempts(invoice_id,status,reserved_number,payload,created_by)
 select id,'reserved',8,payload,created_by from public.arca_invoices where order_id=pg_temp.p(8);
select public.arca_actualizar_intento(pg_temp.actor(),a.id,'absent',
 '{"consulted":true,"issuer_cuit":"20123456786","point_of_sale":99998,"voucher_type":6,"voucher_number":8}')
 from public.arca_invoice_attempts a join public.arca_invoices i on i.id=a.invoice_id where i.order_id=pg_temp.p(8);
select is(public.fiscal_detail(pg_temp.actor(),pg_temp.p(8))->>'editable','true','CA-07 ausencia confirmada');
select throws_ok($$select public.arca_reservar_factura(pg_temp.actor(),pg_temp.p(8),'20123456786',99998,6::smallint,7,
 '{"total":800,"items":[{"order_item_id":"81818181-0000-4000-8000-000000000008","original_vat_rate":0,"applied_vat_rate":0}]}',false)$$,
 'P0001','arca_requiere_confirmacion','CA-07 exige confirmación tras ausencia');
select lives_ok($$select public.fiscal_change(pg_temp.actor(),pg_temp.p(8),0,'counter',null)$$,'CA-04 caja sin número');
select is((public.fiscal_detail(pg_temp.actor(),pg_temp.p(8))#>>'{events,0,note}'),null::text,'CA-04 nota opcional nula');
-- H-01. El pedido 8 tiene ausencia conciliada y luego caja. El 5 tiene No se factura.
insert into public.arca_invoices(order_id,issuer_cuit,point_of_sale,voucher_type,voucher_number,status,payload,total,created_by)
 values(pg_temp.p(5),'20123456786',99998,1,5,'absent','{}',500,pg_temp.actor());
insert into public.arca_invoice_attempts(invoice_id,status,reserved_number,payload,created_by)
 select id,'absent',5,payload,created_by from public.arca_invoices where order_id=pg_temp.p(5);
create function pg_temp.tardio(n integer) returns void language sql as $$
 select public.arca_actualizar_intento(pg_temp.actor(),a.id,'authorized',
   jsonb_build_object('cae',lpad(n::text,14,'1'),'cae_expires_on','2031-03-10'),true)
 from public.arca_invoice_attempts a join public.arca_invoices i on i.id=a.invoice_id
 where i.order_id=pg_temp.p(n)
$$;
create function pg_temp.version_fiscal(n integer) returns bigint language sql as $$
 select version from public.order_fiscal_status where id=pg_temp.p(n)
$$;
select ok(not has_function_privilege(r,'public.arca_actualizar_intento(uuid,uuid,text,jsonb,boolean)','EXECUTE'),
 'H-01 autorización privada para '||r) from unnest(array['anon','authenticated']) r;
set local role service_role;
select lives_ok($$select pg_temp.tardio(8)$$,'H-01 acepta CAE tardío sobre caja');
select lives_ok($$select pg_temp.tardio(5)$$,'H-01 acepta CAE tardío sobre No se factura');
select ok((select i.status='authorized' and a.status='authorized' and i.cae=lpad(n::text,14,'1')
  and a.resolution->>'cae'=i.cae and i.cae_expires_on='2031-03-10'::date
  from public.arca_invoices i join public.arca_invoice_attempts a on a.invoice_id=i.id where i.order_id=pg_temp.p(n)),
  'H-01 preserva CAE e intento '||n) from unnest(array[5,8]) n;
select ok((select state='review' and blocked from public.order_fiscal_status where id=pg_temp.p(n))
  and public.fiscal_detail(pg_temp.actor(),pg_temp.p(n))#>>'{events,1,state}'=marca,
  'H-01 revisión sin revertir '||marca) from (values(5,'unbilled'),(8,'counter')) t(n,marca);
select is((public.fiscal_summary(pg_temp.actor(),'2031-03-01','2031-03-31','review',1)#>>'{totals,review,amount}')::numeric,
  800::numeric,'H-01 revisión en resumen por cobro');
select throws_ok($$select public.fiscal_change(pg_temp.actor(),pg_temp.p(8),pg_temp.version_fiscal(8),'pending',null)$$,
 'P0001','fiscal_conflict','H-01 revisión impide deshacer');
select throws_ok($$select public.fiscal_change(pg_temp.actor(),pg_temp.p(8),pg_temp.version_fiscal(8),'unbilled',null)$$,
 'P0001','fiscal_conflict','H-01 revisión impide nueva marca');
select throws_ok($$select public.arca_reservar_factura(pg_temp.actor(),pg_temp.p(8),'20123456786',99998,6::smallint,8,'{}',false)$$,
 'P0001','fiscal_conflict','H-01 revisión impide nueva reserva');
select throws_ok($$select public.fiscal_change(pg_temp.actor(),pg_temp.p(8),pg_temp.version_fiscal(8),'resolve','  ')$$,
 'P0001','invalid_fiscal_change','H-01 nota obligatoria');
select throws_ok($$select public.fiscal_change('aaaaaaaa-0000-0000-0000-0000000000f2',pg_temp.p(8),pg_temp.version_fiscal(8),'resolve','Revisado')$$,
 'P0001','admin_sin_permiso','H-01 resolución requiere CREATE');
select throws_ok($$select public.fiscal_change(pg_temp.actor(),pg_temp.p(8),0,'resolve','Revisado')$$,
 'P0001','fiscal_conflict','H-01 revisión obsoleta');
select lives_ok($$select public.fiscal_change(pg_temp.actor(),pg_temp.p(8),pg_temp.version_fiscal(8),'resolve','Revisado')$$,
 'H-01 resolución documentada');
select lives_ok($$select pg_temp.tardio(8)$$,'H-01 reentrega de autorización idempotente');
select ok((select state='B' and blocked from public.order_fiscal_status where id=pg_temp.p(8))
 and (select count(*)=3 from public.order_fiscal_events where order_id=pg_temp.p(8))
 and public.fiscal_detail(pg_temp.actor(),pg_temp.p(8))#>>'{events,0,note}'='Revisado',
 'H-01 vuelve a B sin duplicar historial ni perder nota');
select throws_ok($$select public.arca_actualizar_intento(pg_temp.actor(),
 (select a.id from public.arca_invoice_attempts a join public.arca_invoices i on i.id=a.invoice_id where i.order_id=pg_temp.p(8)),
 'uncertain',null)$$,'P0001','arca_ya_autorizada','H-01 otra respuesta no sobrescribe el CAE');
reset role;
select * from finish();
rollback;
