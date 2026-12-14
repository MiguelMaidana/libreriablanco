begin;
select plan(13);

select has_table('public', 'order_refunds', 'se crea la tabla privada de devoluciones');
select ok((select relrowsecurity from pg_class where oid='public.order_refunds'::regclass), 'order_refunds tiene RLS');
select ok(not has_table_privilege('anon','public.order_refunds','SELECT,INSERT,UPDATE,DELETE')
  and not has_table_privilege('authenticated','public.order_refunds','SELECT,INSERT,UPDATE,DELETE'), 'los roles de navegador no acceden a devoluciones');
select ok(has_table_privilege('service_role','public.order_refunds','SELECT,INSERT,UPDATE'), 'service_role lee y opera devoluciones');
select is((select count(*) from public.role_permissions rp join public.roles r on r.id=rp.role_id join public.permissions p on p.id=rp.permission_id where p.module='ORDERS' and p.action='REFUND' and r.code='SUPER_ADMIN'),1::bigint,'SUPER_ADMIN recibe ORDERS:REFUND');
select is((select count(*) from public.role_permissions rp join public.roles r on r.id=rp.role_id join public.permissions p on p.id=rp.permission_id where p.module='ORDERS' and p.action='REFUND' and r.code is distinct from 'SUPER_ADMIN'),0::bigint,'otros roles no reciben el permiso automáticamente');
select has_function('public','admin_cancel_order',array['uuid','uuid','integer','text','text','boolean','uuid','jsonb'], 'existe la RPC transaccional de cancelación');
select ok(has_function_privilege('service_role','public.admin_cancel_order(uuid,uuid,integer,text,text,boolean,uuid,jsonb)','EXECUTE')
  and not has_function_privilege('anon','public.admin_cancel_order(uuid,uuid,integer,text,text,boolean,uuid,jsonb)','EXECUTE')
  and not has_function_privilege('authenticated','public.admin_cancel_order(uuid,uuid,integer,text,text,boolean,uuid,jsonb)','EXECUTE'), 'la RPC de cancelación solo se ejecuta desde servidor');
select ok(has_function_privilege('service_role','public.admin_refund_complete(uuid,uuid,text)','EXECUTE')
  and not has_function_privilege('anon','public.admin_refund_complete(uuid,uuid,text)','EXECUTE')
  and not has_function_privilege('authenticated','public.admin_refund_complete(uuid,uuid,text)','EXECUTE'), 'la RPC manual solo se ejecuta desde servidor');
select ok(to_regprocedure('public.mp_registrar_pago(text,text,text,text,numeric,text)') is null, 'se eliminó la firma anterior de mp_registrar_pago');
select ok(to_regprocedure('public.mp_registrar_incidencia(text,text,text,text,text)') is null, 'se eliminó la firma anterior de mp_registrar_incidencia');
select ok(has_function_privilege('service_role','public.mp_registrar_pago(text,text,text,text,numeric,text,text,numeric)','EXECUTE')
  and not has_function_privilege('anon','public.mp_registrar_pago(text,text,text,text,numeric,text,text,numeric)','EXECUTE')
  and not has_function_privilege('authenticated','public.mp_registrar_pago(text,text,text,text,numeric,text,text,numeric)','EXECUTE'), 'solo service_role ejecuta la firma MP con evidencia');
select ok(has_function_privilege('service_role','public.mp_registrar_incidencia(text,text,text,text,text,numeric,text)','EXECUTE')
  and not has_function_privilege('anon','public.mp_registrar_incidencia(text,text,text,text,text,numeric,text)','EXECUTE')
  and not has_function_privilege('authenticated','public.mp_registrar_incidencia(text,text,text,text,text,numeric,text)','EXECUTE'), 'solo service_role ejecuta la firma de incidencias con evidencia');

select * from finish();
rollback;
