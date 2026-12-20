-- Pruebas pgTAP de sucursales-informativas: columnas nuevas de settings, matriz estricta de enlaces de Maps
-- (CHECK de columna y RPC con la misma entrada), contacto versionado y compatibilidad.
-- Autocontenida: datos ficticios "(ejemplo)", transacción revertida al final. Ejecutar con Supabase local.
begin;
select plan(119);

insert into auth.users (id, aud, role, email) values
  ('aaaaaaaa-0000-0000-0000-0000000000c1','authenticated','authenticated','admin-sucursales@pgtap.example'),
  ('aaaaaaaa-0000-0000-0000-0000000000c2','authenticated','authenticated','admin-sucursales-lectura@pgtap.example');
insert into public.admin_profiles (id,email,full_name,role_id)
select 'aaaaaaaa-0000-0000-0000-0000000000c1','admin-sucursales@pgtap.example','Admin sucursales',id
from public.roles where code='SUPER_ADMIN';
insert into public.roles (id,name) values ('bbbbbbbb-0000-0000-0000-0000000000c1','Sucursales solo lectura');
insert into public.role_permissions (role_id,permission_id)
select 'bbbbbbbb-0000-0000-0000-0000000000c1',id from public.permissions where module='SETTINGS' and action='VIEW';
insert into public.admin_profiles (id,email,full_name,role_id)
values ('aaaaaaaa-0000-0000-0000-0000000000c2','admin-sucursales-lectura@pgtap.example','Admin lectura','bbbbbbbb-0000-0000-0000-0000000000c1');

-- Estado conocido: dirección de Murguiondo de ejemplo y ninguna sucursal adicional.
update public.settings set address='Calle Murguiondo 100 (ejemplo)',branch_name='Murguiondo (ejemplo)' where id=1;

-- 1. Columnas nuevas, nullable, y privilegios públicos (heredan lectura, sin escritura).
select has_column('public','settings','chilavert_branch_name','existe chilavert_branch_name');
select has_column('public','settings','chilavert_address','existe chilavert_address');
select has_column('public','settings','chilavert_phone','existe chilavert_phone');
select has_column('public','settings','chilavert_opening_hours','existe chilavert_opening_hours');
select has_column('public','settings','chilavert_whatsapp_number','existe chilavert_whatsapp_number');
select has_column('public','settings','murguiondo_maps_url','existe murguiondo_maps_url');
select has_column('public','settings','chilavert_maps_url','existe chilavert_maps_url');
select is((select count(*) from information_schema.columns where table_schema='public' and table_name='settings'
  and column_name in ('chilavert_branch_name','chilavert_address','chilavert_phone','chilavert_opening_hours','chilavert_whatsapp_number','murguiondo_maps_url','chilavert_maps_url')
  and is_nullable='YES'),7::bigint,'las 7 columnas nuevas son nullable');
select is((select count(*) from public.settings where id=1 and chilavert_branch_name is null and chilavert_address is null and chilavert_phone is null
  and chilavert_opening_hours is null and chilavert_whatsapp_number is null and murguiondo_maps_url is null and chilavert_maps_url is null),1::bigint,
  'la migración no carga datos de sucursales ni enlaces');
select ok(has_table_privilege('anon','public.settings','SELECT') and has_table_privilege('authenticated','public.settings','SELECT'),
  'anon y authenticated pueden leer settings');
select ok(has_column_privilege('anon','public.settings','chilavert_address','SELECT') and has_column_privilege('anon','public.settings','murguiondo_maps_url','SELECT'),
  'las columnas nuevas son de lectura pública');
select ok(not has_table_privilege('anon','public.settings','UPDATE') and not has_table_privilege('authenticated','public.settings','UPDATE')
  and not has_table_privilege('anon','public.settings','INSERT') and not has_table_privilege('authenticated','public.settings','INSERT')
  and not has_column_privilege('anon','public.settings','chilavert_address','UPDATE') and not has_column_privilege('authenticated','public.settings','chilavert_maps_url','UPDATE'),
  'anon y authenticated no tienen escritura sobre settings ni sobre las columnas nuevas');
select ok(has_function_privilege('service_role','public.admin_settings_update(uuid,integer,text,jsonb)','EXECUTE')
  and not has_function_privilege('anon','public.admin_settings_update(uuid,integer,text,jsonb)','EXECUTE')
  and not has_function_privilege('authenticated','public.admin_settings_update(uuid,integer,text,jsonb)','EXECUTE'),
  'la RPC conserva la firma y se ejecuta solo con service_role');
select is((select prosecdef from pg_proc where oid='public.admin_settings_update(uuid,integer,text,jsonb)'::regprocedure),false,'la RPC sigue siendo SECURITY INVOKER');
select ok((select 'search_path=""' = any(proconfig) from pg_proc where oid='public.admin_settings_update(uuid,integer,text,jsonb)'::regprocedure),
  'la RPC conserva search_path vacío');
select hasnt_column('public','orders','branch_id','los pedidos no tienen columna de sucursal');
select hasnt_table('public','branches','no existe tabla branches');

-- 2. Checks de columna con valores directos (postgres ignora RLS, no los CHECK).
select lives_ok($$update public.settings set chilavert_branch_name='Chilavert (ejemplo)',chilavert_address='Calle Chilavert 200 (ejemplo)',chilavert_phone='011 5555-0200 (ejemplo)',
  chilavert_opening_hours='Lunes a viernes (ejemplo)',chilavert_whatsapp_number='541155550200' where id=1$$,'acepta datos válidos de Chilavert');
select throws_ok($$update public.settings set chilavert_whatsapp_number='no-es-un-numero' where id=1$$,'23514',null,'rechaza WhatsApp de Chilavert con formato inválido');
select throws_ok($$update public.settings set chilavert_branch_name=repeat('a',181) where id=1$$,'23514',null,'rechaza nombre de Chilavert demasiado largo');
select throws_ok($$update public.settings set chilavert_address=repeat('a',501) where id=1$$,'23514',null,'rechaza dirección de Chilavert demasiado larga');
select throws_ok($$update public.settings set chilavert_phone=repeat('a',181) where id=1$$,'23514',null,'rechaza teléfono de Chilavert demasiado largo');
select throws_ok($$update public.settings set chilavert_opening_hours=repeat('a',501) where id=1$$,'23514',null,'rechaza horarios de Chilavert demasiado largos');
select throws_ok($$update public.settings set murguiondo_maps_url=repeat('a',501) where id=1$$,'23514',null,'rechaza enlace de Murguiondo demasiado largo');
select lives_ok($$update public.settings set chilavert_branch_name=null,chilavert_address=null,chilavert_phone=null,chilavert_opening_hours=null,chilavert_whatsapp_number=null where id=1$$,
  'restaura Chilavert a vacío');

-- 3. Matriz estricta de URL: mismas entradas contra CHECK directo y contra la RPC.
create temp table matriz_url (n serial primary key, url text, acepta boolean, caso text);
insert into matriz_url (url, acepta, caso) values
  ('https://www.google.com/maps/place/ejemplo', true, 'www.google.com'),
  ('https://google.com/maps/place/ejemplo', true, 'google.com'),
  ('https://maps.google.com/maps/place/ejemplo', true, 'maps.google.com'),
  ('https://google.com.ar/maps/place/ejemplo', true, 'google.com.ar'),
  ('https://www.google.com.ar/maps/place/ejemplo', true, 'www.google.com.ar'),
  ('https://maps.app.goo.gl/codigoEjemplo', true, 'enlace corto con código'),
  ('https://nombre@www.google.com/maps/place/ejemplo', false, 'credenciales antes del host'),
  ('https://www.google.com@sitio-ajeno.example/maps/place/ejemplo', false, 'host ajeno tras arroba'),
  ('https://www.google.com:444/maps/place/ejemplo', false, 'puerto explícito'),
  ('http://www.google.com/maps/place/ejemplo', false, 'HTTP'),
  ('https://www.google.com.evil/maps/place/ejemplo', false, 'sufijo falso .evil'),
  ('https://www.google.com.sitio-ajeno.example/maps/place/ejemplo', false, 'sufijo falso de dominio ajeno'),
  ('https://www.google.com/search?q=ejemplo', false, 'ruta sin /maps/'),
  ('https://maps.app.goo.gl/', false, 'enlace corto sin código'),
  (E'https://www.google.com/maps/place/ejem\nplo', false, 'salto de línea'),
  (E'https://www.google.com/maps/place/ejem\tplo', false, 'tabulación'),
  ('javascript:alert(1)', false, 'esquema javascript'),
  ('https://sitio-ajeno.example/maps/place/ejemplo', false, 'host ajeno'),
  ('https://falso.google.com/maps/place/ejemplo', false, 'falso subdominio'),
  ('HTTPS://www.google.com/maps/place/ejemplo', false, 'esquema en mayúsculas'),
  ('https://WWW.GOOGLE.COM/maps/place/ejemplo', false, 'host en mayúsculas'),
  (' https://www.google.com/maps/place/ejemplo', false, 'espacio inicial'),
  ('https://www.google.com/maps/place/ejemplo ', false, 'espacio final'),
  ('', false, 'vacío'),
  ('https://www.google.com/maps/../search', false, 'segmento de punto'),
  ('https://www.google.com/maps/' || repeat('a', 500), false, 'más de 500 caracteres');

create function pg_temp.intenta_check(p_col text, p_url text) returns boolean language plpgsql as $$
begin
  execute format('update public.settings set %I=$1 where id=1', p_col) using p_url;
  return true;
exception when check_violation then return false;
end; $$;

create function pg_temp.intenta_rpc(p_url_murguiondo text, p_url_chilavert text) returns text language plpgsql as $$
declare v_version integer;
begin
  select version into v_version from public.settings where id=1;
  perform public.admin_settings_update('aaaaaaaa-0000-0000-0000-0000000000c1', v_version, 'contacto',
    jsonb_build_object('storeName','Tienda (ejemplo)','branchName','Murguiondo (ejemplo)','address','Calle Murguiondo 100 (ejemplo)',
      'murguiondoMapsUrl',p_url_murguiondo,'chilavertMapsUrl',p_url_chilavert));
  return 'ok';
exception when others then return sqlerrm;
end; $$;

-- CHECK directo: ambos campos, cada fila.
select is(pg_temp.intenta_check('murguiondo_maps_url', url), acepta, 'CHECK murguiondo_maps_url: ' || caso) from matriz_url order by n;
select is(pg_temp.intenta_check('chilavert_maps_url', url), acepta, 'CHECK chilavert_maps_url: ' || caso) from matriz_url where n in (1,6,7,9,12,13,14,17);
update public.settings set murguiondo_maps_url=null, chilavert_maps_url=null where id=1;

-- RPC: mismas entradas que el CHECK (ambos campos). Se ejecuta con el dueño de la sesión; los privilegios se prueban aparte.
select is(pg_temp.intenta_rpc(url, null)='ok', acepta, 'RPC murguiondo: ' || caso) from matriz_url order by n;
select is(pg_temp.intenta_rpc(null, url)='ok', acepta, 'RPC chilavert: ' || caso) from matriz_url where n in (1,6,7,9,12,13,14,17) order by n;
update public.settings set murguiondo_maps_url=null, chilavert_maps_url=null where id=1;

-- 4. Contacto: dirección obligatoria, versión, auditoría y compatibilidad (como service_role, el rol real de la RPC).
create temp table previo as select * from public.settings where id=1;
create temp table previo_audit as select count(*) as n from public.audit_logs where action='SETTINGS_UPDATE';
grant select on previo, previo_audit to service_role;
set local role service_role;

select throws_ok($$select public.admin_settings_update('aaaaaaaa-0000-0000-0000-0000000000c1',(select version from public.settings where id=1),'contacto',
  '{"storeName":"Tienda (ejemplo)","branchName":"Murguiondo (ejemplo)","address":null}'::jsonb)$$,'P0001','admin_datos_invalidos','dirección de Murguiondo null rechazada');
select throws_ok($$select public.admin_settings_update('aaaaaaaa-0000-0000-0000-0000000000c1',(select version from public.settings where id=1),'contacto',
  '{"storeName":"Tienda (ejemplo)","branchName":"Murguiondo (ejemplo)","address":""}'::jsonb)$$,'P0001','admin_datos_invalidos','dirección de Murguiondo vacía rechazada');
select throws_ok($$select public.admin_settings_update('aaaaaaaa-0000-0000-0000-0000000000c1',(select version from public.settings where id=1),'contacto',
  '{"storeName":"Tienda (ejemplo)","branchName":"Murguiondo (ejemplo)","address":"   "}'::jsonb)$$,'P0001','admin_datos_invalidos','dirección de Murguiondo con espacios rechazada');
select throws_ok($$select public.admin_settings_update('aaaaaaaa-0000-0000-0000-0000000000c1',(select version from public.settings where id=1),'contacto',
  '{"storeName":"Tienda (ejemplo)","branchName":"Murguiondo (ejemplo)"}'::jsonb)$$,'P0001','admin_datos_invalidos','dirección de Murguiondo ausente rechazada');
select ok((select s.version=p.version and s.address=p.address and s.updated_at=p.updated_at and s.murguiondo_maps_url is null from public.settings s,previo p),
  'los rechazos dejan fila y versión sin cambios');
select throws_ok($$select public.admin_settings_update('aaaaaaaa-0000-0000-0000-0000000000c2',(select version from public.settings where id=1),'contacto',
  '{"storeName":"Tienda (ejemplo)","branchName":"Murguiondo (ejemplo)","address":"Calle Otra 1 (ejemplo)"}'::jsonb)$$,'P0001','admin_sin_permiso','SETTINGS:VIEW no permite editar contacto');
select throws_ok($$select public.admin_settings_update('aaaaaaaa-0000-0000-0000-0000000000f9',(select version from public.settings where id=1),'contacto',
  '{"storeName":"Tienda (ejemplo)","branchName":"Murguiondo (ejemplo)","address":"Calle Otra 1 (ejemplo)"}'::jsonb)$$,'P0001','admin_sin_permiso','un actor inexistente no puede editar');
select throws_ok($$select public.admin_settings_update('aaaaaaaa-0000-0000-0000-0000000000c1',(select version-1 from public.settings where id=1),'contacto',
  '{"storeName":"Tienda (ejemplo)","branchName":"Murguiondo (ejemplo)","address":"Calle Otra 1 (ejemplo)"}'::jsonb)$$,'P0001','admin_conflicto','versión obsoleta rechazada');
select ok((select s.version=p.version and s.address=p.address from public.settings s,previo p),'permiso y conflicto no modifican la fila');

with pre as materialized (select version from public.settings where id=1),
actual as materialized (select public.admin_settings_update('aaaaaaaa-0000-0000-0000-0000000000c1',(select version from pre),'contacto',
  jsonb_build_object('storeName','Tienda (ejemplo)','branchName','Murguiondo (ejemplo)','address','Calle Murguiondo 100 (ejemplo)','phone','011 4444-0100 (ejemplo)',
    'chilavertBranchName','Chilavert (ejemplo)','chilavertAddress','Calle Chilavert 200 (ejemplo)','chilavertPhone','011 5555-0200 (ejemplo)',
    'chilavertOpeningHours','Lunes a viernes (ejemplo)','chilavertWhatsappNumber','541155550200',
    'murguiondoMapsUrl','https://www.google.com/maps/place/ejemplo','chilavertMapsUrl','https://maps.app.goo.gl/codigoEjemplo')) as version)
select is((select version from actual),(select version+1 from pre),'SETTINGS:EDIT guarda el contacto con la versión vigente y la aumenta una vez');
select is((select concat_ws('|',chilavert_branch_name,chilavert_address,chilavert_phone,chilavert_opening_hours,chilavert_whatsapp_number) from public.settings where id=1),
  'Chilavert (ejemplo)|Calle Chilavert 200 (ejemplo)|011 5555-0200 (ejemplo)|Lunes a viernes (ejemplo)|541155550200','los datos de Chilavert quedan persistidos');
select is((select murguiondo_maps_url||'|'||chilavert_maps_url from public.settings where id=1),
  'https://www.google.com/maps/place/ejemplo|https://maps.app.goo.gl/codigoEjemplo','los enlaces manuales quedan persistidos');
select is((select phone from public.settings where id=1),'011 4444-0100 (ejemplo)','los campos de Murguiondo siguen editables');
select ok((select s.hero_title=p.hero_title and s.hero_subtitle=p.hero_subtitle and s.hero_button_text=p.hero_button_text and s.hero_button_href=p.hero_button_href
  and s.transfer_alias is not distinct from p.transfer_alias and s.transfer_cbu is not distinct from p.transfer_cbu and s.transfer_holder is not distinct from p.transfer_holder
  and s.transfer_bank is not distinct from p.transfer_bank and s.transfer_instructions is not distinct from p.transfer_instructions and s.purchase_enabled=p.purchase_enabled
  and s.pickup_text=p.pickup_text and s.whatsapp_general_template=p.whatsapp_general_template and s.whatsapp_proof_template=p.whatsapp_proof_template
  and s.whatsapp_shipping_template=p.whatsapp_shipping_template from public.settings s,previo p),'los demás apartados de configuración quedan intactos');
select is((select count(*) from public.audit_logs where action='SETTINGS_UPDATE')-(select n from previo_audit),1::bigint,'el guardado de contacto agrega una auditoría');

-- Un formulario anterior no envía las claves nuevas: no debe borrar los datos de Chilavert.
select lives_ok($$select public.admin_settings_update('aaaaaaaa-0000-0000-0000-0000000000c1',(select version from public.settings where id=1),'contacto',
  '{"storeName":"Tienda (ejemplo)","branchName":"Murguiondo (ejemplo)","address":"Calle Murguiondo 100 (ejemplo)"}'::jsonb)$$,'el payload anterior sin claves nuevas se acepta');
select ok((select chilavert_address='Calle Chilavert 200 (ejemplo)' and murguiondo_maps_url='https://www.google.com/maps/place/ejemplo' from public.settings where id=1),
  'el payload anterior conserva Chilavert y los enlaces');
-- Un valor explícito null borra solo ese dato opcional.
select lives_ok($$select public.admin_settings_update('aaaaaaaa-0000-0000-0000-0000000000c1',(select version from public.settings where id=1),'contacto',
  '{"storeName":"Tienda (ejemplo)","branchName":"Murguiondo (ejemplo)","address":"Calle Murguiondo 100 (ejemplo)","chilavertPhone":null,"chilavertOpeningHours":null,"chilavertWhatsappNumber":null,"chilavertMapsUrl":null,"murguiondoMapsUrl":null}'::jsonb)$$,
  'null explícito en los opcionales se acepta');
select ok((select chilavert_phone is null and chilavert_whatsapp_number is null and chilavert_maps_url is null and murguiondo_maps_url is null
  and chilavert_branch_name='Chilavert (ejemplo)' and chilavert_address='Calle Chilavert 200 (ejemplo)' from public.settings where id=1),
  'el null explícito borra solo los opcionales y deja nombre y dirección');
-- Otras secciones con versión correcta no tocan contacto ni sucursales.
with pre as materialized (select version from public.settings where id=1),
actual as materialized (select public.admin_settings_update('aaaaaaaa-0000-0000-0000-0000000000c1',(select version from pre),'compra','{"purchaseEnabled":true}'::jsonb) as version)
select is((select version from actual),(select version+1 from pre),'la sección compra sigue guardando con la misma firma');
select ok((select chilavert_address='Calle Chilavert 200 (ejemplo)' and address='Calle Murguiondo 100 (ejemplo)' from public.settings where id=1),
  'guardar otra sección conserva contacto y Chilavert');
reset role;

-- 5. Roles públicos: sin permiso de ejecutar la RPC ni de escribir.
set local role anon;
select throws_ok($$select public.admin_settings_update('aaaaaaaa-0000-0000-0000-0000000000c1',1,'compra','{"purchaseEnabled":true}'::jsonb)$$,'42501',null,'anon no puede ejecutar la RPC');
select throws_ok($$update public.settings set chilavert_address='hackeado' where id=1$$,'42501',null,'anon no puede escribir settings');
reset role;
set local role authenticated;
select throws_ok($$select public.admin_settings_update('aaaaaaaa-0000-0000-0000-0000000000c1',1,'compra','{"purchaseEnabled":true}'::jsonb)$$,'42501',null,'authenticated no puede ejecutar la RPC');
select throws_ok($$update public.settings set chilavert_address='hackeado' where id=1$$,'42501',null,'authenticated no puede escribir settings');
reset role;
select is((select chilavert_address from public.settings where id=1),'Calle Chilavert 200 (ejemplo)','los intentos públicos no cambian la fila');

select * from finish();
rollback;
