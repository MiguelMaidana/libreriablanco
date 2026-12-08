-- Contratos de autorización de la migración, sobre la base local.
begin;
select plan(3);

create temp table tablas_privadas_qa (nombre regclass primary key);
insert into tablas_privadas_qa values
  ('public.customers'), ('public.orders'), ('public.order_items'),
  ('public.withdrawal_requests'), ('public.order_status_history'), ('public.audit_logs'),
  ('public.arca_invoices'), ('public.arca_invoice_items'), ('public.arca_invoice_attempts');

select is_empty(
  $$select t.nombre::text, r.nombre
    from tablas_privadas_qa t
    cross join (values ('anon'), ('authenticated')) as r(nombre)
    where has_any_column_privilege(r.nombre, t.nombre, 'SELECT')
      or has_table_privilege(r.nombre, t.nombre, 'INSERT, UPDATE, DELETE')$$,
  'los roles de la API carecen de acceso directo a datos privados, incluso por columna'
);

select is_empty(
  $$select t.nombre::text from tablas_privadas_qa t
    join pg_catalog.pg_class c on c.oid = t.nombre
    where not c.relrowsecurity$$,
  'todas las tablas privadas del flujo tienen RLS habilitada'
);

select is_empty(
  $$select p.oid::regprocedure::text
    from pg_catalog.pg_proc p
    where p.oid in (
      'public.admin_order_transition(uuid,uuid,integer,text,text)'::regprocedure,
      'public.admin_withdrawal_attend(uuid,uuid,uuid,text)'::regprocedure,
      'public.admin_customer_update(uuid,uuid,integer,text,text,text,text,text,text,text)'::regprocedure,
      'public.admin_settings_update(uuid,integer,text,jsonb)'::regprocedure,
      'public.arca_reservar_factura(uuid,uuid,text,integer,smallint,bigint,jsonb,boolean)'::regprocedure,
      'public.arca_actualizar_intento(uuid,uuid,text,jsonb)'::regprocedure,
      'public.arca_consultar_factura(uuid,uuid)'::regprocedure,
      'public.create_order(uuid,jsonb,jsonb,jsonb,numeric,numeric)'::regprocedure
    ) and (
      p.prosecdef
      or not coalesce(p.proconfig @> array['search_path=""'], false)
      or has_function_privilege('anon', p.oid, 'EXECUTE')
      or has_function_privilege('authenticated', p.oid, 'EXECUTE')
      or not has_function_privilege('service_role', p.oid, 'EXECUTE')
    )$$,
  'las ocho RPC usan SECURITY INVOKER, search_path vacío y ejecución restringida al servidor'
);

select * from finish();
rollback;
