-- Prueba pgTAP de la feature admin-acceso: modelo de acceso (RLS sin políticas, sin privilegios para anon/authenticated),
-- funciones de gestión (permisos por acción, regla de escalamiento R11, RN-09, RF-24/25/26), contraseña temporal y auditoría.
-- Autocontenida: hace rollback; limpia audit_logs, admin_profiles y los roles que no son del sistema DENTRO de su propia
-- transacción para ser determinista aunque haya un superadministrador local, y crea sus usuarios en auth.users con las
-- columnas mínimas. Corre con `pnpm supabase:test`.
--
-- Ids de la prueba (todos con el prefijo aaaaaaaa-0000-0000-0000-... para usuarios y bbbbbbbb-... para roles):
--   usuarios: SA ...00a1 y SB ...00a2 (superadministradores) · A ...00b1 (rol A) · UB ...00b2 (rol B) · UC ...00b3 (rol C)
--             UV ...00b4 (solo Ver) · UR ...00b5 (Ver y Crear) · N1..N4 ...00c1..c4 (altas) · UX ...00d0 (sin perfil)
--   roles:    RA ...00a1 · RB ...00a2 · RC ...00a3 · RV ...00a4 · RR ...00a5
--   Rol A = {Usuarios y roles: Ver, Crear, Editar, Eliminar; Productos: Ver; Pedidos: Ver}
--   Rol B = {Productos: Ver, Pedidos: Ver, Clientes: Ver} · Rol C = {Productos: Ver}   (escenario de CA-31)
begin;

select plan(131);

-- ---------------------------------------------------------------------------
-- Limpieza determinista (rollback al final)
-- ---------------------------------------------------------------------------
delete from public.audit_logs;
delete from public.admin_profiles;
delete from public.role_permissions where role_id in (select id from public.roles where code is null);
delete from public.roles where code is null;

-- ---------------------------------------------------------------------------
-- Estructura y datos de referencia (CA-20, RF-17, RF-29)
-- ---------------------------------------------------------------------------
select ok(
  (select bool_and(c.relrowsecurity)
   from pg_class c
   where c.oid in ('public.roles'::regclass, 'public.permissions'::regclass, 'public.role_permissions'::regclass,
                   'public.admin_profiles'::regclass, 'public.audit_logs'::regclass)),
  'RLS está habilitado en las 5 tablas del panel'
);

select is(
  (select count(*) from pg_policies
   where schemaname = 'public' and tablename in ('roles', 'permissions', 'role_permissions', 'admin_profiles', 'audit_logs')),
  0::bigint,
  'las 5 tablas del panel no tienen ninguna política'
);

select is(
  (select count(*)
   from (values ('roles'), ('permissions'), ('role_permissions'), ('admin_profiles'), ('audit_logs')) as t(nombre)
   cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) as p(privilegio)
   cross join (values ('anon'), ('authenticated')) as r(rol)
   where has_table_privilege(r.rol, 'public.' || t.nombre, p.privilegio)),
  0::bigint,
  'anon y authenticated no tienen ningún privilegio sobre las 5 tablas del panel'
);

select is(
  (select count(*)
   from (values ('roles'), ('permissions'), ('role_permissions'), ('admin_profiles'), ('audit_logs')) as t(nombre)
   cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) as p(privilegio)
   where has_table_privilege('service_role', 'public.' || t.nombre, p.privilegio)),
  20::bigint,
  'service_role tiene SELECT, INSERT, UPDATE y DELETE sobre las 5 tablas'
);

select is(
  (select count(*) from pg_proc f join pg_namespace n on n.oid = f.pronamespace
   where n.nspname = 'public' and f.proname like 'admin\_%'
     and (has_function_privilege('anon', f.oid, 'EXECUTE') or has_function_privilege('authenticated', f.oid, 'EXECUTE')
          or has_function_privilege('public', f.oid, 'EXECUTE'))),
  0::bigint,
  'ninguna función admin_* es ejecutable por anon, authenticated ni public'
);

select ok(
  (select bool_and(has_function_privilege('service_role', f.oid, 'EXECUTE'))
   from pg_proc f join pg_namespace n on n.oid = f.pronamespace
   where n.nspname = 'public' and f.proname like 'admin\_%'),
  'service_role ejecuta todas las funciones admin_*'
);

select is(
  (select count(*) from pg_proc f join pg_namespace n on n.oid = f.pronamespace
   where n.nspname = 'public' and f.proname like 'admin\_%'
     and (f.prosecdef or not coalesce(f.proconfig @> array['search_path=""'], false))),
  0::bigint,
  'todas las funciones admin_* son security invoker y con search_path vacío'
);

select is((select count(*) from public.permissions), 33::bigint, 'el catálogo tiene 33 permisos (7 módulos x 4 acciones, ORDERS:REFUND y Facturación y Libro de quejas)');

select is(
  (select count(*) from public.roles r join public.role_permissions rp on rp.role_id = r.id where r.code = 'SUPER_ADMIN'),
  33::bigint,
  'SUPER_ADMIN tiene los 33 permisos (incluye ORDERS:REFUND, Facturación y Libro de quejas)'
);

select is(
  (select array_agg(name) from public.roles),
  array['Superadministrador']::text[],
  'la base solo tiene el rol Superadministrador'
);

-- ---------------------------------------------------------------------------
-- Datos de la prueba (como postgres)
-- ---------------------------------------------------------------------------
insert into auth.users (id, aud, role, email) values
  ('aaaaaaaa-0000-0000-0000-0000000000a1', 'authenticated', 'authenticated', 'sa@pgtap-admin.example'),
  ('aaaaaaaa-0000-0000-0000-0000000000a2', 'authenticated', 'authenticated', 'sb@pgtap-admin.example'),
  ('aaaaaaaa-0000-0000-0000-0000000000b1', 'authenticated', 'authenticated', 'a@pgtap-admin.example'),
  ('aaaaaaaa-0000-0000-0000-0000000000b2', 'authenticated', 'authenticated', 'ub@pgtap-admin.example'),
  ('aaaaaaaa-0000-0000-0000-0000000000b3', 'authenticated', 'authenticated', 'uc@pgtap-admin.example'),
  ('aaaaaaaa-0000-0000-0000-0000000000b4', 'authenticated', 'authenticated', 'uv@pgtap-admin.example'),
  ('aaaaaaaa-0000-0000-0000-0000000000b5', 'authenticated', 'authenticated', 'ur@pgtap-admin.example'),
  ('aaaaaaaa-0000-0000-0000-0000000000c1', 'authenticated', 'authenticated', 'n1@pgtap-admin.example'),
  ('aaaaaaaa-0000-0000-0000-0000000000c2', 'authenticated', 'authenticated', 'n2@pgtap-admin.example'),
  ('aaaaaaaa-0000-0000-0000-0000000000c3', 'authenticated', 'authenticated', 'n3@pgtap-admin.example'),
  ('aaaaaaaa-0000-0000-0000-0000000000c4', 'authenticated', 'authenticated', 'n4@pgtap-admin.example');

insert into public.roles (id, name) values
  ('bbbbbbbb-0000-0000-0000-0000000000a1', 'Rol A'),
  ('bbbbbbbb-0000-0000-0000-0000000000a2', 'Rol B'),
  ('bbbbbbbb-0000-0000-0000-0000000000a3', 'Rol C'),
  ('bbbbbbbb-0000-0000-0000-0000000000a4', 'Solo ver'),
  ('bbbbbbbb-0000-0000-0000-0000000000a5', 'Ver y crear');

insert into public.role_permissions (role_id, permission_id)
select v.role_id::uuid, p.id
from (values
  ('bbbbbbbb-0000-0000-0000-0000000000a1', 'USERS_ROLES:VIEW'),
  ('bbbbbbbb-0000-0000-0000-0000000000a1', 'USERS_ROLES:CREATE'),
  ('bbbbbbbb-0000-0000-0000-0000000000a1', 'USERS_ROLES:EDIT'),
  ('bbbbbbbb-0000-0000-0000-0000000000a1', 'USERS_ROLES:DELETE'),
  ('bbbbbbbb-0000-0000-0000-0000000000a1', 'PRODUCTS:VIEW'),
  ('bbbbbbbb-0000-0000-0000-0000000000a1', 'ORDERS:VIEW'),
  ('bbbbbbbb-0000-0000-0000-0000000000a2', 'PRODUCTS:VIEW'),
  ('bbbbbbbb-0000-0000-0000-0000000000a2', 'ORDERS:VIEW'),
  ('bbbbbbbb-0000-0000-0000-0000000000a2', 'CUSTOMERS:VIEW'),
  ('bbbbbbbb-0000-0000-0000-0000000000a3', 'PRODUCTS:VIEW'),
  ('bbbbbbbb-0000-0000-0000-0000000000a4', 'USERS_ROLES:VIEW'),
  ('bbbbbbbb-0000-0000-0000-0000000000a5', 'USERS_ROLES:VIEW'),
  ('bbbbbbbb-0000-0000-0000-0000000000a5', 'USERS_ROLES:CREATE')
) as v(role_id, code)
join public.permissions p on p.module || ':' || p.action = v.code;

insert into public.admin_profiles (id, email, full_name, role_id) values
  ('aaaaaaaa-0000-0000-0000-0000000000a1', 'sa@pgtap-admin.example', 'Super Uno', (select id from public.roles where code = 'SUPER_ADMIN')),
  ('aaaaaaaa-0000-0000-0000-0000000000a2', 'sb@pgtap-admin.example', 'Super Dos', (select id from public.roles where code = 'SUPER_ADMIN')),
  ('aaaaaaaa-0000-0000-0000-0000000000b1', 'a@pgtap-admin.example', 'Usuario A', 'bbbbbbbb-0000-0000-0000-0000000000a1'),
  ('aaaaaaaa-0000-0000-0000-0000000000b2', 'ub@pgtap-admin.example', 'Usuario B', 'bbbbbbbb-0000-0000-0000-0000000000a2'),
  ('aaaaaaaa-0000-0000-0000-0000000000b3', 'uc@pgtap-admin.example', 'Usuario C', 'bbbbbbbb-0000-0000-0000-0000000000a3'),
  ('aaaaaaaa-0000-0000-0000-0000000000b4', 'uv@pgtap-admin.example', 'Usuario Ver', 'bbbbbbbb-0000-0000-0000-0000000000a4'),
  ('aaaaaaaa-0000-0000-0000-0000000000b5', 'ur@pgtap-admin.example', 'Usuario Crear', 'bbbbbbbb-0000-0000-0000-0000000000a5');

create temp table snap as
select (select count(*) from public.audit_logs) as auditoria,
       (select count(*) from public.roles) as roles,
       (select count(*) from public.admin_profiles) as perfiles;

-- ---------------------------------------------------------------------------
-- CA-20: anon y authenticated (con o sin perfil) no leen ni escriben nada ni ejecutan las funciones
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok($$select * from public.roles$$, '42501', null, 'anon no lee roles');
select throws_ok($$select * from public.admin_profiles$$, '42501', null, 'anon no lee perfiles');
select throws_ok(
  $$insert into public.audit_logs (admin_user_id, action, entity_type) values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'USER_CREATE', 'ADMIN_USER')$$,
  '42501', null, 'anon no escribe en audit_logs'
);
select throws_ok(
  $$select public.admin_create_role('aaaaaaaa-0000-0000-0000-0000000000a1', 'Intruso', array['PRODUCTS:VIEW'])$$,
  '42501', null, 'anon no ejecuta admin_create_role'
);
reset role;

set local role authenticated;
select throws_ok($$select * from public.roles$$, '42501', null, 'authenticated sin claims no lee roles');
select throws_ok($$select * from public.permissions$$, '42501', null, 'authenticated no lee permisos');
select throws_ok(
  $$insert into public.role_permissions (role_id, permission_id) values ('bbbbbbbb-0000-0000-0000-0000000000a3', 1)$$,
  '42501', null, 'authenticated no escribe en role_permissions'
);
select throws_ok(
  $$select public.admin_set_role_active('aaaaaaaa-0000-0000-0000-0000000000a1', 'bbbbbbbb-0000-0000-0000-0000000000a3', false)$$,
  '42501', null, 'authenticated no ejecuta admin_set_role_active'
);
reset role;

-- Un usuario autenticado con perfil activo (incluso el superadministrador) tampoco lee por la API pública.
do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
end;
$$;
set local role authenticated;
select throws_ok($$select * from public.admin_profiles$$, '42501', null, 'authenticated con perfil activo no lee admin_profiles');
select throws_ok(
  $$update public.admin_profiles set is_active = false where id = 'aaaaaaaa-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'authenticated con perfil activo no modifica admin_profiles'
);
reset role;

-- ---------------------------------------------------------------------------
-- CA-31 (a) a (c) y (e), (f): rechazos del usuario A (sin cambios ni auditoría)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$select public.admin_update_role('aaaaaaaa-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-0000000000a1', 'Rol A', array['PRODUCTS:VIEW'])$$,
  'P0001', 'admin_propio', '(a) A no edita su propio rol'
);
select throws_ok(
  $$select public.admin_set_role_active('aaaaaaaa-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-0000000000a1', false)$$,
  'P0001', 'admin_propio', '(a) A no deshabilita su propio rol'
);
select throws_ok(
  $$select public.admin_create_role('aaaaaaaa-0000-0000-0000-0000000000b1', 'Rol Excede', array['CUSTOMERS:VIEW'])$$,
  'P0001', 'admin_rol_excede', '(b) A no crea un rol con un permiso que no posee (Clientes: Ver)'
);
select is((select count(*) from public.roles where name = 'Rol Excede'), 0::bigint, '(b) no se creó el rol rechazado');
select throws_ok(
  $$select public.admin_update_role('aaaaaaaa-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-0000000000a2', 'Rol B', array['PRODUCTS:VIEW'])$$,
  'P0001', 'admin_rol_excede', '(c) A no edita el rol B, ni siquiera para quitarle permisos'
);
select throws_ok(
  $$select public.admin_set_role_active('aaaaaaaa-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-0000000000a2', false)$$,
  'P0001', 'admin_rol_excede', '(c) A no deshabilita el rol B'
);
select throws_ok(
  $$select public.admin_set_role_active('aaaaaaaa-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-0000000000a2', true)$$,
  'P0001', 'admin_rol_excede', '(c) A no rehabilita el rol B'
);
select is(
  public.admin_permission_codes('bbbbbbbb-0000-0000-0000-0000000000a2'),
  array['CUSTOMERS:VIEW', 'ORDERS:VIEW', 'PRODUCTS:VIEW']::text[],
  '(c) el rol B quedó intacto'
);
select throws_ok(
  $$select public.admin_update_role('aaaaaaaa-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-0000000000a3', 'Rol C', array['PRODUCTS:VIEW', 'CUSTOMERS:VIEW'])$$,
  'P0001', 'admin_rol_excede', '(d) A no agrega Clientes: Ver al rol C'
);
select throws_ok(
  $$select public.admin_create_user('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000c1', 'n1@pgtap-admin.example', 'Nuevo Uno', 'bbbbbbbb-0000-0000-0000-0000000000a2')$$,
  'P0001', 'admin_rol_excede', '(e) A no crea un usuario con el rol B'
);
select throws_ok(
  $$select public.admin_update_user('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000b2', 'Otro nombre', null)$$,
  'P0001', 'admin_usuario_excede', '(f) A no edita el nombre de uB'
);
select throws_ok(
  $$select public.admin_update_user('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000b2', 'Usuario B', 'bbbbbbbb-0000-0000-0000-0000000000a3')$$,
  'P0001', 'admin_usuario_excede', '(f) A no le cambia el rol a uB'
);
select throws_ok(
  $$select public.admin_begin_temp_password('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000b2')$$,
  'P0001', 'admin_usuario_excede', '(f) A no asigna contraseña temporal a uB'
);
select throws_ok(
  $$select public.admin_set_user_active('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000b2', false)$$,
  'P0001', 'admin_usuario_excede', '(f) A no deshabilita a uB'
);
select throws_ok(
  $$select public.admin_set_user_active('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000b2', true)$$,
  'P0001', 'admin_usuario_excede', '(f) A no rehabilita a uB'
);
select throws_ok(
  $$select public.admin_update_user('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000a1', 'Otro', null)$$,
  'P0001', 'admin_solo_superadmin', '(f) A no edita al superadministrador'
);
select throws_ok(
  $$select public.admin_begin_temp_password('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000a1')$$,
  'P0001', 'admin_solo_superadmin', '(f) A no asigna contraseña temporal al superadministrador'
);
select throws_ok(
  $$select public.admin_set_user_active('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000a1', false)$$,
  'P0001', 'admin_solo_superadmin', '(f) A no deshabilita al superadministrador'
);
select throws_ok(
  $$select public.admin_update_user('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000b3', 'Usuario C', (select id from public.roles where code = 'SUPER_ADMIN'))$$,
  'P0001', 'admin_solo_superadmin', '(f) A no asigna el rol Superadministrador'
);
select throws_ok(
  $$select public.admin_create_user('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000c1', 'n1@pgtap-admin.example', 'Nuevo Uno', (select id from public.roles where code = 'SUPER_ADMIN'))$$,
  'P0001', 'admin_solo_superadmin', '(f) A no crea un usuario con el rol Superadministrador'
);
select ok(
  (select s.auditoria = (select count(*) from public.audit_logs)
      and s.roles = (select count(*) from public.roles)
      and s.perfiles = (select count(*) from public.admin_profiles)
   from snap s),
  '(i) ningún rechazo dejó cambios ni filas de auditoría'
);

-- ---------------------------------------------------------------------------
-- CA-31 (d), (e), (f): lo que A sí puede hacer, con una fila de auditoría por operación
-- ---------------------------------------------------------------------------
select lives_ok(
  $$select public.admin_create_role('aaaaaaaa-0000-0000-0000-0000000000b1', 'Rol Libre', array['PRODUCTS:VIEW'])$$,
  '(d) A crea un rol con permisos que posee'
);
select is(
  (select count(*) from public.audit_logs
   where action = 'ROLE_CREATE' and admin_user_id = 'aaaaaaaa-0000-0000-0000-0000000000b1'
     and entity_type = 'ROLE' and before is null and after ->> 'name' = 'Rol Libre'),
  1::bigint,
  'CA-19: crear un rol deja una fila ROLE_CREATE con autor, entidad y después'
);
select lives_ok(
  $$select public.admin_update_role('aaaaaaaa-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-0000000000a3', 'Rol C', array['PRODUCTS:VIEW', 'ORDERS:VIEW'])$$,
  '(d) A agrega Pedidos: Ver al rol C (lo posee)'
);
select is(
  public.admin_permission_codes('bbbbbbbb-0000-0000-0000-0000000000a3'),
  array['ORDERS:VIEW', 'PRODUCTS:VIEW']::text[],
  '(d) el rol C quedó con Pedidos: Ver y Productos: Ver'
);
select is(
  (select count(*) from public.audit_logs where action = 'ROLE_PERMISSIONS_CHANGE' and entity_id = 'bbbbbbbb-0000-0000-0000-0000000000a3'),
  1::bigint,
  'CA-19: cambiar permisos deja una fila ROLE_PERMISSIONS_CHANGE'
);
select lives_ok(
  $$select public.admin_update_role('aaaaaaaa-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-0000000000a3', 'Rol C renombrado', array['PRODUCTS:VIEW', 'ORDERS:VIEW'])$$,
  '(d) A renombra el rol C sin cambiar permisos'
);
select is(
  (select count(*) from public.audit_logs where action = 'ROLE_UPDATE' and entity_id = 'bbbbbbbb-0000-0000-0000-0000000000a3'),
  1::bigint,
  'CA-19: renombrar deja una fila ROLE_UPDATE'
);
select throws_ok(
  $$select public.admin_set_role_active('aaaaaaaa-0000-0000-0000-0000000000b1', 'bbbbbbbb-0000-0000-0000-0000000000a3', false)$$,
  'P0001', 'admin_rol_con_usuarios', 'CA-10: un rol con usuarios activos no se deshabilita'
);
select lives_ok(
  $$select public.admin_set_role_active('aaaaaaaa-0000-0000-0000-0000000000b1', (select id from public.roles where name = 'Rol Libre'), false)$$,
  '(d) A deshabilita un rol sin usuarios activos'
);
select throws_ok(
  $$select public.admin_create_user('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000c1', 'n1@pgtap-admin.example', 'Nuevo Uno', (select id from public.roles where name = 'Rol Libre'))$$,
  'P0001', 'admin_rol_inactivo', 'un rol deshabilitado no se asigna a un usuario'
);
select lives_ok(
  $$select public.admin_set_role_active('aaaaaaaa-0000-0000-0000-0000000000b1', (select id from public.roles where name = 'Rol Libre'), true)$$,
  '(d) A rehabilita el rol'
);
select is(
  (select count(*) from public.audit_logs where action in ('ROLE_DISABLE', 'ROLE_ENABLE') and after ->> 'name' = 'Rol Libre'),
  2::bigint,
  'CA-19: deshabilitar y rehabilitar dejan una fila cada uno'
);
select lives_ok(
  $$select public.admin_create_user('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000c1', 'N1@PgTap-Admin.example ', 'Nuevo Uno', 'bbbbbbbb-0000-0000-0000-0000000000a3')$$,
  '(e) A crea un usuario con el rol C'
);
select results_eq(
  $$select email, must_change_password, is_active from public.admin_profiles where id = 'aaaaaaaa-0000-0000-0000-0000000000c1'$$,
  $$values ('n1@pgtap-admin.example'::text, true, true)$$,
  'el usuario nace activo, con el email normalizado y la contraseña temporal pendiente'
);
select is(
  (select count(*) from public.audit_logs where action = 'USER_CREATE' and entity_id = 'aaaaaaaa-0000-0000-0000-0000000000c1'
     and after ->> 'email' = 'n1@pgtap-admin.example'),
  1::bigint,
  'CA-19: el alta de usuario deja una fila USER_CREATE'
);
select throws_ok(
  $$select public.admin_create_user('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000c4', 'n1@pgtap-admin.example', 'Otro', 'bbbbbbbb-0000-0000-0000-0000000000a3')$$,
  '23505', null, 'CA-11: no se crea un usuario con un email ya usado'
);
select throws_ok(
  $$select public.admin_create_user('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000c4', 'sin-arroba', 'Otro', 'bbbbbbbb-0000-0000-0000-0000000000a3')$$,
  'P0001', 'admin_email_invalido', 'no se crea un usuario con un email inválido'
);
select lives_ok(
  $$select public.admin_update_user('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000b3', 'Cecilia', (select id from public.roles where name = 'Rol Libre'))$$,
  '(f) A edita nombre y rol de uC'
);
select is(
  (select count(*) from public.audit_logs where action = 'USER_ROLE_CHANGE' and entity_id = 'aaaaaaaa-0000-0000-0000-0000000000b3'),
  1::bigint,
  'CA-19: el cambio de rol deja una fila USER_ROLE_CHANGE'
);
select lives_ok(
  $$select public.admin_update_user('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000b3', 'Cecilia C', null)$$,
  '(f) A edita solo el nombre de uC'
);
select results_eq(
  $$select full_name, email from public.admin_profiles where id = 'aaaaaaaa-0000-0000-0000-0000000000b3'$$,
  $$values ('Cecilia C'::text, 'uc@pgtap-admin.example'::text)$$,
  'CA-12: el email no cambia al editar'
);
select is(
  (select count(*) from public.audit_logs where action = 'USER_UPDATE' and entity_id = 'aaaaaaaa-0000-0000-0000-0000000000b3'),
  1::bigint,
  'CA-19: editar el nombre deja una fila USER_UPDATE'
);
select is(
  public.admin_begin_temp_password('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000b3'),
  false,
  '(f) A asigna contraseña temporal a uC (devuelve la marca anterior)'
);
select ok(
  (select must_change_password from public.admin_profiles where id = 'aaaaaaaa-0000-0000-0000-0000000000b3')
  and (select count(*) from public.audit_logs where action = 'USER_TEMP_PASSWORD_SET' and entity_id = 'aaaaaaaa-0000-0000-0000-0000000000b3') = 1,
  'CA-13: uC queda con la contraseña temporal pendiente y hay una fila USER_TEMP_PASSWORD_SET'
);
select lives_ok(
  $$select public.admin_set_user_active('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000b3', false)$$,
  '(f) A deshabilita a uC'
);
select lives_ok(
  $$select public.admin_set_user_active('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000b3', true)$$,
  '(f) A rehabilita a uC'
);
select is(
  (select count(*) from public.audit_logs where action in ('USER_DISABLE', 'USER_ENABLE') and entity_id = 'aaaaaaaa-0000-0000-0000-0000000000b3'),
  2::bigint,
  'CA-19: deshabilitar y rehabilitar un usuario dejan una fila cada uno'
);

-- ---------------------------------------------------------------------------
-- CA-14: sobre uno mismo
-- ---------------------------------------------------------------------------
select throws_ok(
  $$select public.admin_set_user_active('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000b1', false)$$,
  'P0001', 'admin_propio', 'nadie se deshabilita a sí mismo'
);
select throws_ok(
  $$select public.admin_update_user('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000b1', 'Usuario A', 'bbbbbbbb-0000-0000-0000-0000000000a3')$$,
  'P0001', 'admin_propio', 'nadie se cambia su propio rol'
);
select throws_ok(
  $$select public.admin_begin_temp_password('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000b1')$$,
  'P0001', 'admin_propio', 'nadie se asigna una contraseña temporal a sí mismo'
);

-- ---------------------------------------------------------------------------
-- CA-31 (g): los permisos se evalúan con lo vigente al guardar
-- ---------------------------------------------------------------------------
select lives_ok(
  $$select public.admin_update_role('aaaaaaaa-0000-0000-0000-0000000000a1', 'bbbbbbbb-0000-0000-0000-0000000000a1', 'Rol A',
      array['USERS_ROLES:VIEW', 'USERS_ROLES:CREATE', 'USERS_ROLES:EDIT', 'USERS_ROLES:DELETE', 'PRODUCTS:VIEW'])$$,
  '(g) el superadministrador le quita Pedidos: Ver al rol A'
);
select throws_ok(
  $$select public.admin_update_user('aaaaaaaa-0000-0000-0000-0000000000b1', 'aaaaaaaa-0000-0000-0000-0000000000b3', 'Cecilia C', 'bbbbbbbb-0000-0000-0000-0000000000a3')$$,
  'P0001', 'admin_rol_excede', '(g) el rol C (Productos y Pedidos) ya no es asignable por A'
);
select lives_ok(
  $$select public.admin_set_role_active('aaaaaaaa-0000-0000-0000-0000000000a1', 'bbbbbbbb-0000-0000-0000-0000000000a3', true)$$,
  'rehabilitar un rol ya activo no cambia nada (no hay error)'
);

-- ---------------------------------------------------------------------------
-- Superadministrador (h) y rol del sistema (CA-09, RN-09, RN-12)
-- ---------------------------------------------------------------------------
select lives_ok(
  $$select public.admin_create_role('aaaaaaaa-0000-0000-0000-0000000000a1', 'Rol 28', (select array_agg(p.module || ':' || p.action) from public.permissions p))$$,
  '(h) el superadministrador crea un rol con las 28 casillas'
);
select lives_ok(
  $$select public.admin_create_user('aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000c2', 'n2@pgtap-admin.example', 'Usuario 28', (select id from public.roles where name = 'Rol 28'))$$,
  '(h) el superadministrador crea un usuario con ese rol'
);
select lives_ok(
  $$select public.admin_complete_password_change('aaaaaaaa-0000-0000-0000-0000000000c2')$$,
  'CA-06: el usuario completa su cambio obligatorio de contraseña'
);
select is(
  (select count(*) from public.audit_logs where action = 'USER_PASSWORD_CHANGED' and admin_user_id = 'aaaaaaaa-0000-0000-0000-0000000000c2'
     and entity_id = 'aaaaaaaa-0000-0000-0000-0000000000c2'),
  1::bigint,
  'CA-06: el cambio de contraseña deja una fila USER_PASSWORD_CHANGED'
);
select throws_ok(
  $$select public.admin_complete_password_change('aaaaaaaa-0000-0000-0000-0000000000c2')$$,
  'P0001', 'admin_sin_cambio_pendiente', 'CA-06: sin la marca de temporal no se puede "completar" el cambio'
);
select throws_ok(
  $$select public.admin_create_user('aaaaaaaa-0000-0000-0000-0000000000c2', 'aaaaaaaa-0000-0000-0000-0000000000c3', 'n3@pgtap-admin.example', 'Tres', (select id from public.roles where code = 'SUPER_ADMIN'))$$,
  'P0001', 'admin_solo_superadmin', 'R11-1: con las 28 casillas marcadas, no superadministrador no asigna el rol del sistema'
);
select throws_ok(
  $$select public.admin_update_user('aaaaaaaa-0000-0000-0000-0000000000c2', 'aaaaaaaa-0000-0000-0000-0000000000a2', 'Otro', null)$$,
  'P0001', 'admin_solo_superadmin', 'R11-1: con las 28 casillas marcadas, no edita a un superadministrador'
);
select throws_ok(
  $$select public.admin_set_role_active('aaaaaaaa-0000-0000-0000-0000000000c2', (select id from public.roles where code = 'SUPER_ADMIN'), false)$$,
  'P0001', 'admin_rol_sistema', 'R11-1: con las 28 casillas marcadas, no deshabilita el rol del sistema'
);
select throws_ok(
  $$select public.admin_update_role('aaaaaaaa-0000-0000-0000-0000000000a1', (select id from public.roles where code = 'SUPER_ADMIN'), 'Otro nombre', (select array_agg(p.module || ':' || p.action) from public.permissions p))$$,
  'P0001', 'admin_rol_sistema', 'CA-09: ni el superadministrador edita ni renombra el rol Superadministrador'
);
select throws_ok(
  $$select public.admin_set_role_active('aaaaaaaa-0000-0000-0000-0000000000a1', (select id from public.roles where code = 'SUPER_ADMIN'), false)$$,
  'P0001', 'admin_rol_sistema', 'CA-09: ni el superadministrador deshabilita el rol Superadministrador'
);
select throws_ok(
  $$update public.roles set name = 'Otro' where code = 'SUPER_ADMIN'$$,
  'P0001', 'admin_rol_sistema', 'CA-09: el trigger impide renombrar el rol del sistema (aun con UPDATE directo)'
);
select throws_ok(
  $$delete from public.roles where code = 'SUPER_ADMIN'$$,
  'P0001', 'admin_rol_sistema', 'CA-09: el trigger impide borrar el rol del sistema'
);
select throws_ok(
  $$delete from public.role_permissions where role_id = (select id from public.roles where code = 'SUPER_ADMIN')$$,
  'P0001', 'admin_rol_sistema', 'CA-09: el trigger impide quitarle permisos al rol del sistema'
);
select lives_ok(
  $$select public.admin_update_user('aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000c1', 'Nuevo Uno', (select id from public.roles where name = 'Rol 28'))$$,
  '(h) el superadministrador cambia el rol de cualquier usuario'
);
select throws_ok(
  $$select public.admin_set_user_active('aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000a1', false)$$,
  'P0001', 'admin_propio', '(h) ni el superadministrador se deshabilita a sí mismo'
);
select throws_ok(
  $$select public.admin_begin_temp_password('aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000a1')$$,
  'P0001', 'admin_propio', '(h) ni el superadministrador se asigna una contraseña temporal'
);

-- RF-23: rehabilitar a un usuario cuyo rol está deshabilitado exige elegir un rol activo
select lives_ok(
  $$select public.admin_set_user_active('aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000b3', false)$$,
  'el superadministrador deshabilita a uC (rol Libre)'
);
select lives_ok(
  $$select public.admin_set_role_active('aaaaaaaa-0000-0000-0000-0000000000a1', (select id from public.roles where name = 'Rol Libre'), false)$$,
  'sin usuarios activos, el superadministrador deshabilita el rol Libre'
);
select throws_ok(
  $$select public.admin_set_user_active('aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000b3', true)$$,
  'P0001', 'admin_rol_inactivo', 'RF-23: rehabilitar con el rol deshabilitado exige elegir un rol activo'
);
select lives_ok(
  $$select public.admin_set_user_active('aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000b3', true, 'bbbbbbbb-0000-0000-0000-0000000000a3')$$,
  'RF-23: rehabilitar eligiendo un rol activo funciona'
);
select is(
  (select role_id from public.admin_profiles where id = 'aaaaaaaa-0000-0000-0000-0000000000b3'),
  'bbbbbbbb-0000-0000-0000-0000000000a3'::uuid,
  'RF-23: uC quedó con el rol elegido'
);

-- ---------------------------------------------------------------------------
-- Permisos por acción (CA-18) y estado del actor (RF-04, R4)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$select public.admin_create_role('aaaaaaaa-0000-0000-0000-0000000000b4', 'Nada', array['PRODUCTS:VIEW'])$$,
  'P0001', 'admin_sin_permiso', 'CA-18: Solo ver no crea roles'
);
select throws_ok(
  $$select public.admin_update_role('aaaaaaaa-0000-0000-0000-0000000000b5', 'bbbbbbbb-0000-0000-0000-0000000000a3', 'Rol C', array['PRODUCTS:VIEW'])$$,
  'P0001', 'admin_sin_permiso', 'CA-18: con Crear sin Editar no edita roles'
);
select throws_ok(
  $$select public.admin_set_role_active('aaaaaaaa-0000-0000-0000-0000000000b5', 'bbbbbbbb-0000-0000-0000-0000000000a3', false)$$,
  'P0001', 'admin_sin_permiso', 'CA-18: con Crear sin Eliminar no deshabilita roles'
);
select throws_ok(
  $$select public.admin_update_user('aaaaaaaa-0000-0000-0000-0000000000b5', 'aaaaaaaa-0000-0000-0000-0000000000b3', 'X', null)$$,
  'P0001', 'admin_sin_permiso', 'CA-18: con Crear sin Editar no edita usuarios'
);
select throws_ok(
  $$select public.admin_begin_temp_password('aaaaaaaa-0000-0000-0000-0000000000b5', 'aaaaaaaa-0000-0000-0000-0000000000b3')$$,
  'P0001', 'admin_sin_permiso', 'CA-18: con Crear sin Editar no asigna contraseñas temporales'
);
select throws_ok(
  $$select public.admin_set_user_active('aaaaaaaa-0000-0000-0000-0000000000b5', 'aaaaaaaa-0000-0000-0000-0000000000b3', false)$$,
  'P0001', 'admin_sin_permiso', 'CA-18: con Crear sin Eliminar no deshabilita usuarios'
);
select throws_ok(
  $$select public.admin_create_user('aaaaaaaa-0000-0000-0000-0000000000b4', 'aaaaaaaa-0000-0000-0000-0000000000c4', 'n4@pgtap-admin.example', 'Cuatro', 'bbbbbbbb-0000-0000-0000-0000000000a3')$$,
  'P0001', 'admin_sin_permiso', 'CA-18: Solo ver no crea usuarios'
);
select lives_ok(
  $$select public.admin_create_role('aaaaaaaa-0000-0000-0000-0000000000b5', 'Rol de UR', array['USERS_ROLES:VIEW'])$$,
  'CA-18: con Crear sí crea roles (con permisos que posee)'
);
select throws_ok(
  $$select public.admin_create_role('aaaaaaaa-0000-0000-0000-0000000000d0', 'Fantasma', array['PRODUCTS:VIEW'])$$,
  'P0001', 'admin_sin_permiso', 'RF-04: una cuenta sin perfil no gestiona nada'
);
select throws_ok(
  $$select public.admin_create_role('aaaaaaaa-0000-0000-0000-0000000000c1', 'Con temporal', array['PRODUCTS:VIEW'])$$,
  'P0001', 'admin_cambio_pendiente', 'R4: con la contraseña temporal pendiente no se gestiona nada'
);

-- ---------------------------------------------------------------------------
-- Validación de roles (CA-07, CA-08)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$select public.admin_create_role('aaaaaaaa-0000-0000-0000-0000000000a1', 'Solo editar', array['PRODUCTS:EDIT'])$$,
  'P0001', 'admin_permisos_invalidos', 'CA-07: Editar sin Ver se rechaza'
);
select throws_ok(
  $$select public.admin_create_role('aaaaaaaa-0000-0000-0000-0000000000a1', 'Fuera de catálogo', array['PRODUCTS:VIEW', 'STOCK:VIEW'])$$,
  'P0001', 'admin_permisos_invalidos', 'un permiso fuera del catálogo se rechaza'
);
select throws_ok(
  $$select public.admin_create_role('aaaaaaaa-0000-0000-0000-0000000000a1', '   ', array['PRODUCTS:VIEW'])$$,
  'P0001', 'admin_nombre_invalido', 'un nombre de rol vacío se rechaza'
);
select throws_ok(
  $$select public.admin_create_role('aaaaaaaa-0000-0000-0000-0000000000a1', '  ROL 28 ', array['PRODUCTS:VIEW'])$$,
  '23505', null, 'CA-08: el nombre de rol es único sin distinguir mayúsculas ni espacios de los extremos'
);
select is(
  (select count(*) from public.roles where lower(btrim(name)) = 'rol 28'),
  1::bigint,
  'CA-08: no se creó el rol repetido'
);

-- ---------------------------------------------------------------------------
-- CA-15: nunca queda el sistema sin superadministrador activo
-- ---------------------------------------------------------------------------
select lives_ok(
  $$select public.admin_set_user_active('aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000a2', false)$$,
  'CA-15: con dos superadministradores activos, uno deshabilita al otro'
);
select throws_ok(
  $$update public.admin_profiles set is_active = false where id = 'aaaaaaaa-0000-0000-0000-0000000000a1'$$,
  'P0001', 'admin_ultimo_superadmin', 'CA-15: el único superadministrador activo no se puede deshabilitar (UPDATE directo)'
);
select throws_ok(
  $$update public.admin_profiles set role_id = 'bbbbbbbb-0000-0000-0000-0000000000a1' where id = 'aaaaaaaa-0000-0000-0000-0000000000a1'$$,
  'P0001', 'admin_ultimo_superadmin', 'CA-15: al único superadministrador activo no se le puede quitar el rol (UPDATE directo)'
);
select lives_ok(
  $$update public.admin_profiles set full_name = 'Super Uno B' where id = 'aaaaaaaa-0000-0000-0000-0000000000a1'$$,
  'CA-15: otros cambios sobre el único superadministrador no se bloquean'
);
select lives_ok(
  $$select public.admin_set_user_active('aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000a2', true)$$,
  'CA-15: se rehabilita al segundo superadministrador'
);
select lives_ok(
  $$select public.admin_set_user_active('aaaaaaaa-0000-0000-0000-0000000000a2', 'aaaaaaaa-0000-0000-0000-0000000000a1', false)$$,
  'CA-15: y ahora el segundo deshabilita al primero'
);
select throws_ok(
  $$select public.admin_create_role('aaaaaaaa-0000-0000-0000-0000000000a1', 'Deshabilitado', array['PRODUCTS:VIEW'])$$,
  'P0001', 'admin_sin_permiso', 'RF-04: un usuario deshabilitado pierde el acceso a la gestión'
);
select lives_ok(
  $$select public.admin_set_user_active('aaaaaaaa-0000-0000-0000-0000000000a2', 'aaaaaaaa-0000-0000-0000-0000000000a1', true)$$,
  'CA-15: se rehabilita al primer superadministrador'
);

-- ---------------------------------------------------------------------------
-- CA-19 / R9: si la auditoría falla, el cambio completo no se aplica
-- ---------------------------------------------------------------------------
create function public.pgtap_fallar_auditoria() returns trigger language plpgsql as $$
begin
  raise exception 'auditoria_fallida';
end;
$$;

create trigger pgtap_fallar_auditoria before insert on public.audit_logs
for each row execute function public.pgtap_fallar_auditoria();

select throws_ok(
  $$select public.admin_create_role('aaaaaaaa-0000-0000-0000-0000000000a1', 'Rol sin auditoria', array['PRODUCTS:VIEW'])$$,
  'P0001', 'auditoria_fallida', 'R9: si falla la auditoría, crear un rol falla'
);
select is((select count(*) from public.roles where name = 'Rol sin auditoria'), 0::bigint, 'R9: el rol no quedó creado');
select throws_ok(
  $$select public.admin_update_user('aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000b2', 'Nombre nuevo', 'bbbbbbbb-0000-0000-0000-0000000000a3')$$,
  'P0001', 'auditoria_fallida', 'R9: si falla la auditoría, editar un usuario falla'
);
select results_eq(
  $$select full_name, role_id from public.admin_profiles where id = 'aaaaaaaa-0000-0000-0000-0000000000b2'$$,
  $$values ('Usuario B'::text, 'bbbbbbbb-0000-0000-0000-0000000000a2'::uuid)$$,
  'R9: el usuario quedó sin cambios'
);
select throws_ok(
  $$select public.admin_update_role('aaaaaaaa-0000-0000-0000-0000000000a1', 'bbbbbbbb-0000-0000-0000-0000000000a2', 'Rol B', array['PRODUCTS:VIEW'])$$,
  'P0001', 'auditoria_fallida', 'R9: si falla la auditoría, cambiar permisos falla'
);
select is(
  public.admin_permission_codes('bbbbbbbb-0000-0000-0000-0000000000a2'),
  array['CUSTOMERS:VIEW', 'ORDERS:VIEW', 'PRODUCTS:VIEW']::text[],
  'R9: los permisos del rol quedaron sin cambios'
);
select throws_ok(
  $$select public.admin_complete_password_change('aaaaaaaa-0000-0000-0000-0000000000b3')$$,
  'P0001', 'auditoria_fallida', 'CA-06: si falla la auditoría, el cambio de contraseña no se registra como hecho'
);
select ok(
  (select must_change_password from public.admin_profiles where id = 'aaaaaaaa-0000-0000-0000-0000000000b3'),
  'CA-06: la marca de contraseña temporal sigue activa'
);
select throws_ok(
  $$select public.admin_begin_temp_password('aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000b2')$$,
  'P0001', 'auditoria_fallida', 'R9: si falla la auditoría, la marca de temporal no se activa'
);
select ok(
  not (select must_change_password from public.admin_profiles where id = 'aaaaaaaa-0000-0000-0000-0000000000b2'),
  'R9: la marca de uB sigue apagada'
);

drop trigger pgtap_fallar_auditoria on public.audit_logs;
drop function public.pgtap_fallar_auditoria();

-- ---------------------------------------------------------------------------
-- Compensación de la contraseña temporal y auditoría sin contraseñas
-- ---------------------------------------------------------------------------
select lives_ok(
  $$select public.admin_revert_password_flag('aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-0000000000b3', false)$$,
  'la compensación restaura la marca anterior'
);
select ok(
  not (select must_change_password from public.admin_profiles where id = 'aaaaaaaa-0000-0000-0000-0000000000b3')
  and (select count(*) from public.audit_logs where action = 'USER_AUTH_STEP_FAILED' and entity_id = 'aaaaaaaa-0000-0000-0000-0000000000b3') = 1,
  'la compensación deja la marca apagada y una fila USER_AUTH_STEP_FAILED'
);
select is(
  (select count(*) from public.audit_logs where before ? 'password' or after ? 'password' or before ? 'encrypted_password' or after ? 'encrypted_password'),
  0::bigint,
  'CA-19: ninguna fila de auditoría contiene contraseñas'
);

select * from finish();

rollback;
