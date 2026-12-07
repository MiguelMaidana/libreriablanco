-- Prueba pgTAP de la feature admin-catalogo: funciones admin_catalog_* (migración 20261205120100).
-- Permisos por función y por campo (Precios), historial de precios, publicación/disponibilidad/destacado, baja,
-- rehabilitación y eliminación, SKU y nombre de categoría duplicados, categorías, variantes en el lugar, fotos (reservas,
-- autorización, verificación, objeto reemplazado), alícuota de IVA, planilla y auditoría de cada operación.
-- Autocontenida: inserta sus datos dentro de la transacción y hace rollback. Corre con `pnpm exec supabase test db`.
--
-- Actores (usuarios aaaaaaaa-...-00XX; roles bbbbbbbb-...-00aX):
--   SA  ...00a1  Superadministrador
--   UED ...00b1  Productos: Ver y Editar (sin Precios)
--   UPR ...00b2  Productos: Ver y Editar · Precios: Ver y Editar
--   UCR ...00b3  Productos: Ver y Crear (sin Precios -> Crear)
--   UNO ...00b4  Productos: Ver
--   UDL ...00b5  Productos: Ver y Eliminar
--   UCT ...00b6  Categorías: Ver, Crear, Editar y Eliminar
begin;

select plan(204);

create temp table ids (k text primary key, v uuid);
create temp table textos (k text primary key, v text);
grant all on ids, textos to public;

-- ---------------------------------------------------------------------------
-- Datos de la prueba
-- ---------------------------------------------------------------------------
insert into auth.users (id, aud, role, email)
select ('aaaaaaaa-0000-0000-0000-0000000000' || n)::uuid, 'authenticated', 'authenticated', 'u' || n || '@pgtap-catalogo.example'
from unnest(array['a1', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6']) as n;

insert into public.roles (id, name) values
  ('bbbbbbbb-0000-0000-0000-0000000000a1', 'PgTap Editor'),
  ('bbbbbbbb-0000-0000-0000-0000000000a2', 'PgTap Editor con precios'),
  ('bbbbbbbb-0000-0000-0000-0000000000a3', 'PgTap Creador sin precios'),
  ('bbbbbbbb-0000-0000-0000-0000000000a4', 'PgTap Solo ver'),
  ('bbbbbbbb-0000-0000-0000-0000000000a5', 'PgTap Eliminador'),
  ('bbbbbbbb-0000-0000-0000-0000000000a6', 'PgTap Categorías');

insert into public.role_permissions (role_id, permission_id)
select v.role_id::uuid, p.id
from (values
  ('bbbbbbbb-0000-0000-0000-0000000000a1', 'PRODUCTS:VIEW'), ('bbbbbbbb-0000-0000-0000-0000000000a1', 'PRODUCTS:EDIT'),
  ('bbbbbbbb-0000-0000-0000-0000000000a2', 'PRODUCTS:VIEW'), ('bbbbbbbb-0000-0000-0000-0000000000a2', 'PRODUCTS:EDIT'),
  ('bbbbbbbb-0000-0000-0000-0000000000a2', 'PRICES:VIEW'), ('bbbbbbbb-0000-0000-0000-0000000000a2', 'PRICES:EDIT'),
  ('bbbbbbbb-0000-0000-0000-0000000000a3', 'PRODUCTS:VIEW'), ('bbbbbbbb-0000-0000-0000-0000000000a3', 'PRODUCTS:CREATE'),
  ('bbbbbbbb-0000-0000-0000-0000000000a4', 'PRODUCTS:VIEW'),
  ('bbbbbbbb-0000-0000-0000-0000000000a5', 'PRODUCTS:VIEW'), ('bbbbbbbb-0000-0000-0000-0000000000a5', 'PRODUCTS:DELETE'),
  ('bbbbbbbb-0000-0000-0000-0000000000a6', 'CATEGORIES:VIEW'), ('bbbbbbbb-0000-0000-0000-0000000000a6', 'CATEGORIES:CREATE'),
  ('bbbbbbbb-0000-0000-0000-0000000000a6', 'CATEGORIES:EDIT'), ('bbbbbbbb-0000-0000-0000-0000000000a6', 'CATEGORIES:DELETE')
) as v(role_id, code)
join public.permissions p on p.module || ':' || p.action = v.code;

insert into public.admin_profiles (id, email, full_name, role_id)
select v.id::uuid, 'u' || right(v.id, 2) || '@pgtap-catalogo.example', v.nombre,
       coalesce(v.role_id::uuid, (select r.id from public.roles r where r.code = 'SUPER_ADMIN'))
from (values
  ('aaaaaaaa-0000-0000-0000-0000000000a1', 'SA', null),
  ('aaaaaaaa-0000-0000-0000-0000000000b1', 'UED', 'bbbbbbbb-0000-0000-0000-0000000000a1'),
  ('aaaaaaaa-0000-0000-0000-0000000000b2', 'UPR', 'bbbbbbbb-0000-0000-0000-0000000000a2'),
  ('aaaaaaaa-0000-0000-0000-0000000000b3', 'UCR', 'bbbbbbbb-0000-0000-0000-0000000000a3'),
  ('aaaaaaaa-0000-0000-0000-0000000000b4', 'UNO', 'bbbbbbbb-0000-0000-0000-0000000000a4'),
  ('aaaaaaaa-0000-0000-0000-0000000000b5', 'UDL', 'bbbbbbbb-0000-0000-0000-0000000000a5'),
  ('aaaaaaaa-0000-0000-0000-0000000000b6', 'UCT', 'bbbbbbbb-0000-0000-0000-0000000000a6')
) as v(id, nombre, role_id);

insert into public.categories (id, slug, name, sort_order, is_active) values
  ('cccccccc-0000-0000-0000-0000000000a1', 'pgtap-activa', 'PgTap Activa', 900, true),
  ('cccccccc-0000-0000-0000-0000000000a2', 'pgtap-inactiva', 'PgTap Inactiva', 901, false);

-- ---------------------------------------------------------------------------
-- Privilegios y forma de las funciones
-- ---------------------------------------------------------------------------
select is(
  (select count(*) from pg_proc f join pg_namespace n on n.oid = f.pronamespace
   where n.nspname = 'public' and f.proname like 'admin\_catalog\_%'
     and (has_function_privilege('anon', f.oid, 'EXECUTE') or has_function_privilege('authenticated', f.oid, 'EXECUTE')
          or has_function_privilege('public', f.oid, 'EXECUTE'))),
  0::bigint,
  'ninguna función admin_catalog_* es ejecutable por anon, authenticated ni public'
);
select ok(
  (select bool_and(has_function_privilege('service_role', f.oid, 'EXECUTE'))
   from pg_proc f join pg_namespace n on n.oid = f.pronamespace
   where n.nspname = 'public' and f.proname like 'admin\_catalog\_%'),
  'service_role ejecuta todas las funciones admin_catalog_*'
);
select is(
  (select count(*) from pg_proc f join pg_namespace n on n.oid = f.pronamespace
   where n.nspname = 'public' and f.proname like 'admin\_catalog\_%'
     and (f.prosecdef or not coalesce(f.proconfig @> array['search_path=""'], false))),
  0::bigint,
  'todas las funciones admin_catalog_* son security invoker y con search_path vacío'
);
select is(
  (select count(*) from pg_proc f join pg_namespace n on n.oid = f.pronamespace
   where n.nspname = 'public' and f.proname like 'admin\_catalog\_%' and f.prosrc like '%2026120401%'),
  0::bigint,
  'ninguna función admin_catalog_* nombra el lock global 2026120401'
);
select is(
  (select count(*) from pg_proc f join pg_namespace n on n.oid = f.pronamespace
   where n.nspname = 'public' and f.proname like 'admin\_catalog\_%' and f.prosrc like '%admin_require_actor%'),
  0::bigint,
  'ninguna función admin_catalog_* usa admin_require_actor'
);

-- ---------------------------------------------------------------------------
-- admin_catalog_actor_permissions
-- ---------------------------------------------------------------------------
select is(
  public.admin_catalog_actor_permissions('aaaaaaaa-0000-0000-0000-0000000000b4'),
  array['PRODUCTS:VIEW']::text[],
  'los permisos del actor se releen de la base'
);
select throws_ok(
  $$select public.admin_catalog_actor_permissions('aaaaaaaa-0000-0000-0000-0000000000ff')$$,
  'P0001', 'admin_sin_permiso', 'un actor inexistente es rechazado'
);
update public.admin_profiles set must_change_password = true where id = 'aaaaaaaa-0000-0000-0000-0000000000b4';
select throws_ok(
  $$select public.admin_catalog_actor_permissions('aaaaaaaa-0000-0000-0000-0000000000b4')$$,
  'P0001', 'admin_cambio_pendiente', 'un actor con contraseña temporal pendiente es rechazado'
);
update public.admin_profiles set must_change_password = false, is_active = false where id = 'aaaaaaaa-0000-0000-0000-0000000000b4';
select throws_ok(
  $$select public.admin_catalog_actor_permissions('aaaaaaaa-0000-0000-0000-0000000000b4')$$,
  'P0001', 'admin_sin_permiso', 'un actor deshabilitado es rechazado'
);
update public.admin_profiles set is_active = true where id = 'aaaaaaaa-0000-0000-0000-0000000000b4';
update public.roles set is_active = false where id = 'bbbbbbbb-0000-0000-0000-0000000000a4';
select throws_ok(
  $$select public.admin_catalog_actor_permissions('aaaaaaaa-0000-0000-0000-0000000000b4')$$,
  'P0001', 'admin_sin_permiso', 'un actor con rol deshabilitado es rechazado'
);
update public.roles set is_active = true where id = 'bbbbbbbb-0000-0000-0000-0000000000a4';

-- ---------------------------------------------------------------------------
-- Alta de producto
-- ---------------------------------------------------------------------------
insert into ids
select 'p1', public.admin_catalog_create_product(
  'aaaaaaaa-0000-0000-0000-0000000000a1',
  '{"name": "Cuaderno PgTap", "category_id": "cccccccc-0000-0000-0000-0000000000a1", "price": 1500, "cost": 1000,
    "sku": "  PGTAP-A1 ", "brand": "Marca", "author": "Autora", "publisher": "Editorial", "isbn": "978-950-07-0000-0"}'::jsonb
);

select is((select slug from public.products where id = (select v from ids where k = 'p1')), 'cuaderno-pgtap', 'el slug se genera a partir del nombre');
select is((select vat_rate from public.products where id = (select v from ids where k = 'p1')), 21::numeric, 'el alta sin alícuota deja 21');
select is((select sku from public.products where id = (select v from ids where k = 'p1')), 'PGTAP-A1', 'el SKU se guarda recortado y con su mayúscula original');
select is((select isbn from public.products where id = (select v from ids where k = 'p1')), '9789500700000', 'el ISBN se guarda sin guiones');
select is((select cost from public.product_costs where product_id = (select v from ids where k = 'p1')), 1000::numeric, 'el costo se guarda en product_costs');
select is(
  (select array_agg(field || ':' || coalesce(old_value::text, 'null') || '>' || new_value::text order by field)
   from public.product_price_history where product_id = (select v from ids where k = 'p1')),
  array['COST:null>1000.00', 'PRICE:null>1500.00']::text[],
  'el alta registra los valores iniciales en el historial'
);
select is(
  (select count(*) from public.audit_logs where action = 'PRODUCT_CREATE' and entity_id = (select v from ids where k = 'p1')),
  1::bigint, 'el alta deja una fila PRODUCT_CREATE en la auditoría'
);
select ok(
  (select not (after ? 'cost') and after ? 'vat_rate' from public.audit_logs
   where action = 'PRODUCT_CREATE' and entity_id = (select v from ids where k = 'p1')),
  'la auditoría incluye la alícuota y nunca el costo'
);
select is(
  (select is_published from public.products where id = (select v from ids where k = 'p1')), false, 'el alta sin is_published queda sin publicar (la pantalla lo marca por defecto)'
);

insert into ids
select 'p1b', public.admin_catalog_create_product(
  'aaaaaaaa-0000-0000-0000-0000000000a1',
  '{"name": "Cuaderno PgTap", "category_id": "cccccccc-0000-0000-0000-0000000000a1", "price": 10, "vat_rate": 10.5}'::jsonb
);
select is((select slug from public.products where id = (select v from ids where k = 'p1b')), 'cuaderno-pgtap-2', 'un nombre repetido lleva sufijo numérico en el slug');
select is((select vat_rate from public.products where id = (select v from ids where k = 'p1b')), 10.5::numeric, 'el alta acepta alícuota 10,5');
select is((select count(*) from public.product_costs where product_id = (select v from ids where k = 'p1b')), 0::bigint, 'sin costo no hay fila en product_costs');

select throws_ok(
  $$select public.admin_catalog_create_product('aaaaaaaa-0000-0000-0000-0000000000b3',
    '{"name": "Sin precios", "category_id": "cccccccc-0000-0000-0000-0000000000a1", "price": 10}'::jsonb)$$,
  'P0001', 'admin_sin_permiso', 'crear sin Precios -> Crear es rechazado'
);
select throws_ok(
  $$select public.admin_catalog_create_product('aaaaaaaa-0000-0000-0000-0000000000b4',
    '{"name": "Sin crear", "category_id": "cccccccc-0000-0000-0000-0000000000a1", "price": 10}'::jsonb)$$,
  'P0001', 'admin_sin_permiso', 'crear sin Productos -> Crear es rechazado'
);
select throws_ok(
  $$select public.admin_catalog_create_product('aaaaaaaa-0000-0000-0000-0000000000a1',
    '{"name": "Iva malo", "category_id": "cccccccc-0000-0000-0000-0000000000a1", "price": 10, "vat_rate": 20}'::jsonb)$$,
  'P0001', 'catalogo_iva_invalido', 'una alícuota distinta de 21, 10,5 o 0 es rechazada'
);
select throws_ok(
  $$select public.admin_catalog_create_product('aaaaaaaa-0000-0000-0000-0000000000a1',
    '{"name": "Iva texto", "category_id": "cccccccc-0000-0000-0000-0000000000a1", "price": 10, "vat_rate": "21"}'::jsonb)$$,
  'P0001', 'catalogo_iva_invalido', 'una alícuota que no es número es rechazada'
);
select lives_ok(
  $$select public.admin_catalog_create_product('aaaaaaaa-0000-0000-0000-0000000000a1',
    '{"name": "Exento", "category_id": "cccccccc-0000-0000-0000-0000000000a1", "price": 10, "vat_rate": 0}'::jsonb)$$,
  'el alta acepta alícuota 0 (exento)'
);
select throws_ok(
  $$select public.admin_catalog_create_product('aaaaaaaa-0000-0000-0000-0000000000a1',
    '{"name": "Precio cero", "category_id": "cccccccc-0000-0000-0000-0000000000a1", "price": 0}'::jsonb)$$,
  'P0001', 'catalogo_precio_invalido', 'un precio 0 es rechazado'
);
select throws_ok(
  $$select public.admin_catalog_create_product('aaaaaaaa-0000-0000-0000-0000000000a1',
    '{"name": "Oferta alta", "category_id": "cccccccc-0000-0000-0000-0000000000a1", "price": 100, "promo_price": 100}'::jsonb)$$,
  'P0001', 'catalogo_oferta_invalida', 'una oferta igual al precio es rechazada'
);
select throws_ok(
  $$select public.admin_catalog_create_product('aaaaaaaa-0000-0000-0000-0000000000a1',
    '{"name": "Cat inactiva", "category_id": "cccccccc-0000-0000-0000-0000000000a2", "price": 100}'::jsonb)$$,
  'P0001', 'catalogo_categoria_inactiva', 'no se crea un producto en una categoría deshabilitada'
);
select throws_ok(
  $$select public.admin_catalog_create_product('aaaaaaaa-0000-0000-0000-0000000000a1',
    '{"name": "Sku repetido", "category_id": "cccccccc-0000-0000-0000-0000000000a1", "price": 100, "sku": "pgtap-a1"}'::jsonb)$$,
  'P0001', 'catalogo_sku_duplicado', 'un SKU repetido (otra mayúscula) es rechazado'
);
select throws_ok(
  $$select public.admin_catalog_create_product('aaaaaaaa-0000-0000-0000-0000000000a1',
    '{"name": "Isbn malo", "category_id": "cccccccc-0000-0000-0000-0000000000a1", "price": 100, "isbn": "123"}'::jsonb)$$,
  'P0001', 'catalogo_isbn_invalido', 'un ISBN inválido es rechazado'
);
select throws_ok(
  $$select public.admin_catalog_create_product('aaaaaaaa-0000-0000-0000-0000000000a1',
    '{"name": "Pierde plata", "category_id": "cccccccc-0000-0000-0000-0000000000a1", "price": 800, "cost": 1000}'::jsonb)$$,
  'P0001', 'catalogo_precio_bajo_costo', 'un precio menor al costo exige confirmación'
);
do $$
declare v_detail text;
begin
  begin
    perform public.admin_catalog_create_product('aaaaaaaa-0000-0000-0000-0000000000a1',
      '{"name": "Pierde plata", "category_id": "cccccccc-0000-0000-0000-0000000000a1", "price": 800, "cost": 1000}'::jsonb);
  exception when others then
    get stacked diagnostics v_detail = pg_exception_detail;
    insert into textos values ('perdida', v_detail);
  end;
end;
$$;
select is((select v::numeric from textos where k = 'perdida'), 200::numeric, 'el aviso de pérdida informa $200 por unidad');
select lives_ok(
  $$select public.admin_catalog_create_product('aaaaaaaa-0000-0000-0000-0000000000a1',
    '{"name": "Pierde plata confirmado", "category_id": "cccccccc-0000-0000-0000-0000000000a1", "price": 800, "cost": 1000}'::jsonb, null, null, null, true)$$,
  'con confirmación se guarda aunque el precio sea menor al costo'
);

-- ---------------------------------------------------------------------------
-- Edición y permisos por campo
-- ---------------------------------------------------------------------------
select lives_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'),
    '{"name": "Cuaderno PgTap editado", "description": "Una descripción"}'::jsonb)$$,
  'con Productos -> Editar sin Precios se edita todo lo demás'
);
select is((select slug from public.products where id = (select v from ids where k = 'p1')), 'cuaderno-pgtap', 'el slug no cambia al renombrar');
select is((select name from public.products where id = (select v from ids where k = 'p1')), 'Cuaderno PgTap editado', 'el nombre se actualiza');
select is((select price from public.products where id = (select v from ids where k = 'p1')), 1500::numeric, 'una edición sin clave de precio no cambia el precio');
select throws_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'), '{"price": 1600}'::jsonb)$$,
  'P0001', 'admin_sin_permiso', 'cambiar el precio sin Precios -> Editar es rechazado'
);
select throws_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'), '{"promo_price": 1200}'::jsonb)$$,
  'P0001', 'admin_sin_permiso', 'cambiar la oferta sin Precios -> Editar es rechazado'
);
select throws_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'), '{"cost": 1000}'::jsonb)$$,
  'P0001', 'admin_sin_permiso', 'una clave cost presente exige Precios -> Editar aunque coincida con el guardado'
);
select lives_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'), '{"price": 1500}'::jsonb)$$,
  'enviar el mismo precio guardado no exige Precios -> Editar'
);
select lives_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'), '{"vat_rate": 10.5}'::jsonb)$$,
  'con solo Productos -> Editar se cambia la alícuota sin exigir Precios -> Editar'
);
select is((select vat_rate from public.products where id = (select v from ids where k = 'p1')), 10.5::numeric, 'la alícuota quedó en 10,5');
select throws_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'), '{"vat_rate": 5}'::jsonb)$$,
  'P0001', 'catalogo_iva_invalido', 'una alícuota inválida en la edición es rechazada'
);
select is((select vat_rate from public.products where id = (select v from ids where k = 'p1')), 10.5::numeric, 'la alícuota inválida no modificó el producto');
select throws_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b4', (select v from ids where k = 'p1'), '{"name": "x"}'::jsonb)$$,
  'P0001', 'admin_sin_permiso', 'editar sin Productos -> Editar es rechazado'
);
select lives_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b2', (select v from ids where k = 'p1'),
    '{"price": 2000, "promo_price": 1800, "cost": 1100}'::jsonb)$$,
  'con Precios -> Editar se cambian precio, oferta y costo'
);
select is(
  (select array_agg(field || ':' || coalesce(old_value::text, 'null') || '>' || coalesce(new_value::text, 'null') order by id)
   from public.product_price_history where product_id = (select v from ids where k = 'p1') and changed_by = 'aaaaaaaa-0000-0000-0000-0000000000b2'),
  array['PRICE:1500.00>2000.00', 'PROMO_PRICE:null>1800.00', 'COST:1000.00>1100.00']::text[],
  'cada cambio de precio, oferta y costo deja su fila de historial con antes, después y persona'
);
select throws_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b2', (select v from ids where k = 'p1'), '{"promo_price": 1000}'::jsonb)$$,
  'P0001', 'catalogo_precio_bajo_costo', 'bajar la oferta por debajo del costo sin confirmar es rechazado'
);
select throws_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b2', (select v from ids where k = 'p1'), '{"price": 1700}'::jsonb)$$,
  'P0001', 'catalogo_precio_menor_oferta', 'bajar el precio por debajo de la oferta guardada es rechazado con su propio código'
);
select throws_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b2', (select v from ids where k = 'p1'), '{"promo_price": 2000}'::jsonb)$$,
  'P0001', 'catalogo_oferta_invalida', 'una oferta igual al precio es rechazada en la edición'
);
select lives_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b2', (select v from ids where k = 'p1'), '{"promo_price": null, "cost": null}'::jsonb)$$,
  'se puede quitar la oferta y el costo (null)'
);
select is((select promo_price from public.products where id = (select v from ids where k = 'p1')), null::numeric, 'la oferta quedó sin valor');
select is((select count(*) from public.product_costs where product_id = (select v from ids where k = 'p1')), 0::bigint, 'quitar el costo borra la fila de product_costs');
select throws_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1b'), '{"sku": " PGTAP-a1"}'::jsonb)$$,
  'P0001', 'catalogo_sku_duplicado', 'editar con un SKU de otro producto es rechazado'
);
select throws_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'),
    '{"category_id": "cccccccc-0000-0000-0000-0000000000a2"}'::jsonb)$$,
  'P0001', 'catalogo_categoria_inactiva', 'guardar con una categoría deshabilitada pide elegir una activa'
);
select throws_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', gen_random_uuid(), '{"name": "x"}'::jsonb)$$,
  'P0001', 'admin_no_encontrado', 'editar un producto inexistente es rechazado'
);
select is(
  (select count(*) from public.audit_logs where action = 'PRODUCT_UPDATE' and entity_id = (select v from ids where k = 'p1')),
  5::bigint, 'cada edición exitosa deja una fila PRODUCT_UPDATE'
);
select ok(
  (select before is not null and after is not null and before ->> 'name' = 'Cuaderno PgTap' from public.audit_logs
   where action = 'PRODUCT_UPDATE' and entity_id = (select v from ids where k = 'p1') order by id limit 1),
  'la auditoría de edición guarda el antes y el después'
);

-- Datos previos con oferta mayor o igual al precio (como el seed): editar otros campos no falla
insert into public.products (id, slug, name, category_id, price, promo_price, is_published)
values ('dddddddd-0000-0000-0000-0000000000b1', 'pgtap-legado', 'PgTap legado', 'cccccccc-0000-0000-0000-0000000000a1', 100, 150, true);
select lives_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', 'dddddddd-0000-0000-0000-0000000000b1', '{"description": "ok"}'::jsonb)$$,
  'editar otros campos de un producto con oferta mayor al precio no falla'
);
select throws_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b2', 'dddddddd-0000-0000-0000-0000000000b1', '{"promo_price": 100}'::jsonb)$$,
  'P0001', 'catalogo_oferta_invalida', 'cambiar la oferta de un producto con datos previos incorrectos sí se valida'
);

-- ---------------------------------------------------------------------------
-- Variantes: se actualizan en el lugar
-- ---------------------------------------------------------------------------
select lives_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'), '{}'::jsonb,
    'Tipo', '[{"value": "Rayado"}, {"value": "Liso", "is_available": false}]'::jsonb)$$,
  'se agregan variantes con un atributo'
);
insert into ids select 'v_rayado', id from public.product_variants where product_id = (select v from ids where k = 'p1') and value = 'Rayado';
insert into ids select 'v_liso', id from public.product_variants where product_id = (select v from ids where k = 'p1') and value = 'Liso';
select is(
  (select array_agg(value || ':' || is_available::text || ':' || sort_order::text order by sort_order)
   from public.product_variants where product_id = (select v from ids where k = 'p1')),
  array['Rayado:true:1', 'Liso:false:2']::text[], 'las variantes quedan con su orden y disponibilidad'
);
select lives_ok(
  format($$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'), '{}'::jsonb,
    'Tipo', '[{"id": "%s", "value": "Liso"}, {"id": "%s", "value": "Rayado", "is_available": true}]'::jsonb)$$,
    (select v from ids where k = 'v_rayado'), (select v from ids where k = 'v_liso')),
  'un renombre cruzado (A -> B y B -> A) no choca con la unicidad'
);
select is(
  (select value from public.product_variants where id = (select v from ids where k = 'v_rayado')), 'Liso',
  'los ids de las variantes son estables al renombrar'
);
select is(
  (select value from public.product_variants where id = (select v from ids where k = 'v_liso')), 'Rayado',
  'los ids de las variantes son estables en el renombre cruzado'
);
select throws_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'), '{}'::jsonb,
    'Tipo', '[{"value": "Rayado"}, {"value": " rayado "}]'::jsonb)$$,
  'P0001', 'catalogo_variante_repetida', 'valores repetidos (sin distinguir mayúsculas ni espacios) son rechazados'
);
select lives_ok(
  format($$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'), '{}'::jsonb,
    'Tipo', '[{"id": "%s", "value": "Liso"}, {"value": "Cuadriculado"}]'::jsonb)$$, (select v from ids where k = 'v_rayado')),
  'una variante que ya no está se borra y una nueva se inserta'
);
select is(
  (select array_agg(value order by sort_order) from public.product_variants where product_id = (select v from ids where k = 'p1')),
  array['Liso', 'Cuadriculado']::text[], 'quedan las variantes enviadas'
);
select throws_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'), '{}'::jsonb,
    'Tipo', jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'value', 'Ajena')))$$,
  'P0001', 'catalogo_datos_invalidos', 'una variante con id que no es del producto es rechazada'
);

-- ---------------------------------------------------------------------------
-- Acciones rápidas: disponibilidad, publicación, destacado y novedad
-- ---------------------------------------------------------------------------
select is(
  public.admin_catalog_set_product_flags('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1b'), '{"is_published": true}'::jsonb),
  true, 'publicar devuelve que la categoría está activa'
);
select is((select is_published from public.products where id = (select v from ids where k = 'p1b')), true, 'el producto quedó publicado');
select is(
  (select count(*) from public.audit_logs where action = 'PRODUCT_PUBLISH_CHANGE' and entity_id = (select v from ids where k = 'p1b')),
  1::bigint, 'publicar deja una fila PRODUCT_PUBLISH_CHANGE'
);
select lives_ok(
  $$select public.admin_catalog_set_product_flags('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1b'), '{"is_available": false}'::jsonb)$$,
  'se cambia la disponibilidad de un producto sin variantes'
);
select is(
  (select count(*) from public.audit_logs where action = 'PRODUCT_AVAILABILITY_CHANGE' and entity_id = (select v from ids where k = 'p1b')),
  1::bigint, 'la disponibilidad deja una fila PRODUCT_AVAILABILITY_CHANGE'
);
select throws_ok(
  $$select public.admin_catalog_set_product_flags('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'), '{"is_available": false}'::jsonb)$$,
  'P0001', 'catalogo_tiene_variantes', 'la disponibilidad rápida no aplica a un producto con variantes'
);
select lives_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1b'),
    '{"is_featured": true, "featured_order": 2}'::jsonb)$$,
  'se destaca con prioridad desde el formulario'
);
select lives_ok(
  $$select public.admin_catalog_set_product_flags('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1b'), '{"is_featured": false}'::jsonb)$$,
  'se quita el destacado desde la acción rápida'
);
select is((select featured_order from public.products where id = (select v from ids where k = 'p1b')), null::integer, 'quitar el destacado limpia la prioridad');
select is(
  (select count(*) from public.audit_logs where action = 'PRODUCT_FEATURED_CHANGE' and entity_id = (select v from ids where k = 'p1b')),
  1::bigint, 'quitar el destacado deja una fila PRODUCT_FEATURED_CHANGE'
);
select lives_ok(
  $$select public.admin_catalog_set_product_flags('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1b'), '{"is_new": true}'::jsonb)$$,
  'se marca como novedad'
);
select is(
  (select count(*) from public.audit_logs where action = 'PRODUCT_NEW_CHANGE' and entity_id = (select v from ids where k = 'p1b')),
  1::bigint, 'la novedad deja una fila PRODUCT_NEW_CHANGE'
);
select throws_ok(
  $$select public.admin_catalog_set_product_flags('aaaaaaaa-0000-0000-0000-0000000000b4', (select v from ids where k = 'p1b'), '{"is_published": false}'::jsonb)$$,
  'P0001', 'admin_sin_permiso', 'las acciones rápidas exigen Productos -> Editar'
);
select throws_ok(
  $$select public.admin_catalog_set_product_flags('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1b'), '{"is_published": "si"}'::jsonb)$$,
  'P0001', 'catalogo_datos_invalidos', 'un valor que no es booleano es rechazado'
);
-- D-17: publicar con la categoría deshabilitada se permite y avisa
insert into public.products (id, slug, name, category_id, price, is_published)
values ('dddddddd-0000-0000-0000-0000000000b2', 'pgtap-cat-inactiva-p', 'PgTap en categoría deshabilitada', 'cccccccc-0000-0000-0000-0000000000a2', 100, false);
select is(
  public.admin_catalog_set_product_flags('aaaaaaaa-0000-0000-0000-0000000000b1', 'dddddddd-0000-0000-0000-0000000000b2', '{"is_published": true}'::jsonb),
  false, 'publicar con la categoría deshabilitada se permite y devuelve que la categoría está inactiva (D-17)'
);

-- Cambio de precios desde el diálogo
select throws_ok(
  $$select public.admin_catalog_change_prices('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1b'), '{"price": 20}'::jsonb)$$,
  'P0001', 'admin_sin_permiso', 'cambiar precios desde la lista exige Precios -> Editar'
);
select lives_ok(
  $$select public.admin_catalog_change_prices('aaaaaaaa-0000-0000-0000-0000000000b2', (select v from ids where k = 'p1b'), '{"price": 20, "promo_price": 15}'::jsonb)$$,
  'con Precios -> Editar se cambian precio y oferta desde la lista'
);
select is(
  (select count(*) from public.product_price_history
   where product_id = (select v from ids where k = 'p1b') and changed_by = 'aaaaaaaa-0000-0000-0000-0000000000b2'),
  2::bigint, 'el cambio desde la lista queda en el historial'
);
select throws_ok(
  $$select public.admin_catalog_change_prices('aaaaaaaa-0000-0000-0000-0000000000b2', (select v from ids where k = 'p1b'), '{"price": 5}'::jsonb)$$,
  'P0001', 'catalogo_precio_menor_oferta', 'bajar el precio por debajo de la oferta desde la lista es rechazado'
);

-- ---------------------------------------------------------------------------
-- Baja, rehabilitación y eliminación
-- ---------------------------------------------------------------------------
select throws_ok(
  $$select public.admin_catalog_set_product_active('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1b'), false)$$,
  'P0001', 'admin_sin_permiso', 'deshabilitar exige Productos -> Eliminar o anular'
);
select lives_ok(
  $$select public.admin_catalog_set_product_active('aaaaaaaa-0000-0000-0000-0000000000b5', (select v from ids where k = 'p1b'), false)$$,
  'con Productos -> Eliminar se deshabilita'
);
select is((select is_active from public.products where id = (select v from ids where k = 'p1b')), false, 'el producto quedó deshabilitado');
select is((select is_published from public.products where id = (select v from ids where k = 'p1b')), true, 'deshabilitar no toca la publicación');
select lives_ok(
  $$select public.admin_catalog_set_product_active('aaaaaaaa-0000-0000-0000-0000000000b5', (select v from ids where k = 'p1b'), true)$$,
  'se rehabilita'
);
select is(
  (select is_active and is_published from public.products where id = (select v from ids where k = 'p1b')), true,
  'rehabilitar restituye el estado de publicación anterior'
);
select is(
  (select array_agg(action order by id) from public.audit_logs
   where action in ('PRODUCT_DISABLE', 'PRODUCT_ENABLE') and entity_id = (select v from ids where k = 'p1b')),
  array['PRODUCT_DISABLE', 'PRODUCT_ENABLE']::text[], 'deshabilitar y rehabilitar dejan su auditoría'
);

-- Eliminación: con pedidos se rechaza; sin pedidos se borra
insert into public.customers (id, first_name, last_name, email, phone)
values ('eeeeeeee-0000-0000-0000-0000000000c1', 'A', 'B', 'pgtap-catalogo@example.com', '1155550000');
insert into public.orders (id, client_request_id, customer_id, subtotal, total, contact_first_name, contact_last_name, contact_email, contact_phone)
values ('eeeeeeee-0000-0000-0000-0000000000a1', 'eeeeeeee-0000-0000-0000-0000000000b1', 'eeeeeeee-0000-0000-0000-0000000000c1',
        10, 10, 'A', 'B', 'pgtap-catalogo@example.com', '1155550000');
insert into public.order_items (order_id, product_id, product_name_snapshot, unit_price, quantity, subtotal)
values ('eeeeeeee-0000-0000-0000-0000000000a1', (select v from ids where k = 'p1b'), 'x', 10, 1, 10);

select throws_ok(
  $$select public.admin_catalog_delete_product('aaaaaaaa-0000-0000-0000-0000000000b5', (select v from ids where k = 'p1b'))$$,
  'P0001', 'catalogo_producto_con_pedidos', 'un producto con pedidos no se elimina'
);
select is((select count(*) from public.products where id = (select v from ids where k = 'p1b')), 1::bigint, 'el producto con pedidos sigue existiendo');
select throws_ok(
  $$select public.admin_catalog_delete_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'))$$,
  'P0001', 'admin_sin_permiso', 'eliminar exige Productos -> Eliminar o anular'
);

-- ---------------------------------------------------------------------------
-- Fotos: reservas, autorización y verificación
-- ---------------------------------------------------------------------------
insert into textos select 'up1', public.admin_catalog_issue_upload('aaaaaaaa-0000-0000-0000-0000000000b1', 'ffffffff-0000-0000-0000-000000000001', (select v from ids where k = 'p1'), 'png');
select ok(
  (select v ~ '^productos/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$' from textos where k = 'up1'),
  'la base emite una ruta productos/<uuid>.png'
);
select is(
  (select status || ':' || (admin_user_id = 'aaaaaaaa-0000-0000-0000-0000000000b1')::text || ':' || (verified_at is null)::text
   from public.product_image_uploads where path = (select v from textos where k = 'up1')),
  'PENDING:true:true', 'la reserva queda PENDING, del actor y sin verificar'
);
select throws_ok(
  $$select public.admin_catalog_issue_upload('aaaaaaaa-0000-0000-0000-0000000000b4', 'ffffffff-0000-0000-0000-000000000001', null, 'png')$$,
  'P0001', 'admin_sin_permiso', 'pedir una reserva sin Productos -> Crear ni Editar es rechazado'
);
select throws_ok(
  $$select public.admin_catalog_issue_upload('aaaaaaaa-0000-0000-0000-0000000000b6', 'ffffffff-0000-0000-0000-000000000001', null, 'png')$$,
  'P0001', 'admin_sin_permiso', 'un rol de solo Categorías no pide reservas'
);
select throws_ok(
  $$select public.admin_catalog_issue_upload('aaaaaaaa-0000-0000-0000-0000000000b1', 'ffffffff-0000-0000-0000-000000000001', null, 'exe')$$,
  'P0001', 'catalogo_datos_invalidos', 'una extensión no permitida es rechazada al reservar'
);
select lives_ok(
  $$select public.admin_catalog_issue_upload('aaaaaaaa-0000-0000-0000-0000000000b1', 'ffffffff-0000-0000-0000-000000000001', null, 'jpg') from generate_series(1, 4)$$,
  'se reservan hasta 5 fotos por sesión'
);
select throws_ok(
  $$select public.admin_catalog_issue_upload('aaaaaaaa-0000-0000-0000-0000000000b1', 'ffffffff-0000-0000-0000-000000000001', null, 'webp')$$,
  'P0001', 'catalogo_demasiadas_fotos', 'la sexta reserva de la misma sesión es rechazada'
);
select lives_ok(
  $$select public.admin_catalog_issue_upload('aaaaaaaa-0000-0000-0000-0000000000b1', 'ffffffff-0000-0000-0000-000000000002', null, 'jpg') from generate_series(1, 5)$$,
  'otra sesión puede reservar hasta llegar al tope por persona'
);
select throws_ok(
  $$select public.admin_catalog_issue_upload('aaaaaaaa-0000-0000-0000-0000000000b1', 'ffffffff-0000-0000-0000-000000000003', null, 'jpg')$$,
  'P0001', 'catalogo_demasiadas_subidas', 'más de 10 reservas pendientes por persona es rechazado'
);

-- resolve: reserva propia, ajena, forma inválida y sin permiso
select is(
  public.admin_catalog_resolve_upload('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from textos where k = 'up1')),
  (select v from textos where k = 'up1'), 'resolver una reserva propia PENDING devuelve el path canónico'
);
select throws_ok(
  format($$select public.admin_catalog_resolve_upload('aaaaaaaa-0000-0000-0000-0000000000b2', %L)$$, (select v from textos where k = 'up1')),
  'P0001', 'admin_no_encontrado', 'resolver la reserva de otra persona es rechazado como no encontrada'
);
select throws_ok(
  $$select public.admin_catalog_resolve_upload('aaaaaaaa-0000-0000-0000-0000000000b1', '../x.png')$$,
  'P0001', 'catalogo_foto_invalida', 'un path con ../ es rechazado antes de buscar la reserva'
);
select throws_ok(
  $$select public.admin_catalog_resolve_upload('aaaaaaaa-0000-0000-0000-0000000000b1', 'productos/x.exe')$$,
  'P0001', 'catalogo_foto_invalida', 'un path con extensión no permitida es rechazado'
);
select throws_ok(
  $$select public.admin_catalog_resolve_upload('aaaaaaaa-0000-0000-0000-0000000000b1', 'productos/sub/aaaaaaaa-0000-4000-8000-000000000001.png')$$,
  'P0001', 'catalogo_foto_invalida', 'un path con barras extra es rechazado'
);
select throws_ok(
  $$select public.admin_catalog_resolve_upload('aaaaaaaa-0000-0000-0000-0000000000b1', 'productos/aaaaaaaa-0000-4000-8000-0000000000ff.png')$$,
  'P0001', 'admin_no_encontrado', 'un path con buena forma pero sin reserva es no encontrado'
);
select throws_ok(
  format($$select public.admin_catalog_resolve_upload('aaaaaaaa-0000-0000-0000-0000000000b4', %L)$$, (select v from textos where k = 'up1')),
  'P0001', 'admin_sin_permiso', 'resolver sin Productos -> Crear ni Editar es rechazado'
);

-- confirm: sin objeto, ajena (aunque el contenido sea inválido), etag que no coincide y válido
select throws_ok(
  format($$select public.admin_catalog_confirm_upload('aaaaaaaa-0000-0000-0000-0000000000b1', %L, 'abc', 100)$$, (select v from textos where k = 'up1')),
  'P0001', 'catalogo_foto_no_subida', 'confirmar una reserva sin objeto en Storage es rechazado'
);
insert into storage.objects (bucket_id, name, metadata)
select 'product-images', v, '{"eTag": "\"abc123\"", "size": 100, "mimetype": "image/png"}'::jsonb from textos where k = 'up1';

select throws_ok(
  format($$select public.admin_catalog_confirm_upload('aaaaaaaa-0000-0000-0000-0000000000b2', %L, 'abc123', 100)$$, (select v from textos where k = 'up1')),
  'P0001', 'admin_no_encontrado', 'confirmar la reserva de otra persona es rechazado aunque el objeto exista'
);
select is(
  (select verified_at is null from public.product_image_uploads where path = (select v from textos where k = 'up1')),
  true, 'la reserva ajena quedó intacta'
);
select throws_ok(
  format($$select public.admin_catalog_confirm_upload('aaaaaaaa-0000-0000-0000-0000000000b4', %L, 'abc123', 100)$$, (select v from textos where k = 'up1')),
  'P0001', 'admin_sin_permiso', 'confirmar sin Productos -> Crear ni Editar es rechazado'
);
select throws_ok(
  format($$select public.admin_catalog_confirm_upload('aaaaaaaa-0000-0000-0000-0000000000b1', %L, 'otro', 100)$$, (select v from textos where k = 'up1')),
  'P0001', 'catalogo_foto_modificada', 'un etag informado que no coincide es rechazado'
);
select throws_ok(
  format($$select public.admin_catalog_confirm_upload('aaaaaaaa-0000-0000-0000-0000000000b1', %L, 'abc123', 999)$$, (select v from textos where k = 'up1')),
  'P0001', 'catalogo_foto_modificada', 'un tamaño informado que no coincide es rechazado'
);

-- una reserva sin verificar no se asocia al producto
select throws_ok(
  format($$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'), '{}'::jsonb, null, null,
    jsonb_build_array(jsonb_build_object('path', %L)))$$, (select v from textos where k = 'up1')),
  'P0001', 'catalogo_foto_no_subida', 'una reserva sin verificar es rechazada al asociar'
);
select lives_ok(
  format($$select public.admin_catalog_confirm_upload('aaaaaaaa-0000-0000-0000-0000000000b1', %L, '"abc123"', 100)$$, (select v from textos where k = 'up1')),
  'confirmar con el etag y el tamaño reales (con comillas) registra la verificación'
);
select is(
  (select verified_etag || ':' || verified_size::text from public.product_image_uploads where path = (select v from textos where k = 'up1')),
  'abc123:100', 'la reserva guarda el etag normalizado y el tamaño'
);

-- el objeto se reemplaza después de verificar
update storage.objects set metadata = '{"eTag": "\"otro\"", "size": 100}'::jsonb where name = (select v from textos where k = 'up1');
select throws_ok(
  format($$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'), '{}'::jsonb, null, null,
    jsonb_build_array(jsonb_build_object('path', %L)))$$, (select v from textos where k = 'up1')),
  'P0001', 'catalogo_foto_modificada', 'un objeto con otro etag después de verificar rechaza el guardado'
);
update storage.objects set metadata = '{"eTag": "\"abc123\"", "size": 4096}'::jsonb where name = (select v from textos where k = 'up1');
select throws_ok(
  format($$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'), '{}'::jsonb, null, null,
    jsonb_build_array(jsonb_build_object('path', %L)))$$, (select v from textos where k = 'up1')),
  'P0001', 'catalogo_foto_modificada', 'un objeto con otro tamaño después de verificar rechaza el guardado'
);
select is(
  (select count(*) from public.product_images where product_id = (select v from ids where k = 'p1')), 0::bigint,
  'la foto rechazada no quedó asociada al producto'
);
update storage.objects set metadata = '{"eTag": "\"abc123\"", "size": 100}'::jsonb where name = (select v from textos where k = 'up1');

select lives_ok(
  format($$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'p1'), '{}'::jsonb, null, null,
    jsonb_build_array(jsonb_build_object('path', %L, 'alt', 'Cuaderno de frente')))$$, (select v from textos where k = 'up1')),
  'una reserva verificada y sin cambios se asocia al producto'
);
select is(
  (select image_path from public.products where id = (select v from ids where k = 'p1')), (select v from textos where k = 'up1'),
  'la primera foto queda como imagen principal'
);
select is(
  (select alt_text from public.product_images where product_id = (select v from ids where k = 'p1')), 'Cuaderno de frente', 'se guarda el texto alternativo'
);
select is(
  (select count(*) from public.product_image_uploads where path = (select v from textos where k = 'up1')), 0::bigint,
  'la reserva usada deja de existir'
);

-- una segunda foto, reordenar y quitar
insert into textos select 'up2', public.admin_catalog_issue_upload('aaaaaaaa-0000-0000-0000-0000000000a1', 'ffffffff-0000-0000-0000-000000000009', (select v from ids where k = 'p1'), 'webp');
insert into storage.objects (bucket_id, name, metadata)
select 'product-images', v, '{"eTag": "\"def456\"", "size": 200}'::jsonb from textos where k = 'up2';
select lives_ok(
  format($$select public.admin_catalog_confirm_upload('aaaaaaaa-0000-0000-0000-0000000000a1', %L, 'def456', 200)$$, (select v from textos where k = 'up2')),
  'el superadministrador confirma su propia reserva'
);
select lives_ok(
  format($$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000a1', (select v from ids where k = 'p1'), '{}'::jsonb, null, null,
    jsonb_build_array(jsonb_build_object('path', %L), jsonb_build_object('path', %L)))$$,
    (select v from textos where k = 'up2'), (select v from textos where k = 'up1')),
  'reordenar las fotos cambia la principal'
);
select is(
  (select image_path from public.products where id = (select v from ids where k = 'p1')), (select v from textos where k = 'up2'),
  'la nueva primera foto es la principal'
);
select lives_ok(
  format($$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000a1', (select v from ids where k = 'p1'), '{}'::jsonb, null, null,
    jsonb_build_array(jsonb_build_object('path', %L)))$$, (select v from textos where k = 'up2')),
  'quitar una foto la desasocia'
);
select is(
  (select status from public.product_image_uploads where path = (select v from textos where k = 'up1')), 'DELETE',
  'la foto quitada pasa a la cola de borrado'
);
select throws_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000a1', (select v from ids where k = 'p1'), '{}'::jsonb, null, null,
    '[{"path":"productos/aaaaaaaa-0000-4000-8000-000000000021.png"},{"path":"productos/aaaaaaaa-0000-4000-8000-000000000022.png"},
      {"path":"productos/aaaaaaaa-0000-4000-8000-000000000023.png"},{"path":"productos/aaaaaaaa-0000-4000-8000-000000000024.png"},
      {"path":"productos/aaaaaaaa-0000-4000-8000-000000000025.png"},{"path":"productos/aaaaaaaa-0000-4000-8000-000000000026.png"}]'::jsonb)$$,
  'P0001', 'catalogo_demasiadas_fotos', 'más de 5 fotos es rechazado'
);
select throws_ok(
  $$select public.admin_catalog_update_product('aaaaaaaa-0000-0000-0000-0000000000a1', (select v from ids where k = 'p1'), '{}'::jsonb, null, null,
    '[{"path":"../x.png"}]'::jsonb)$$,
  'P0001', 'catalogo_foto_invalida', 'una foto con path de forma inválida es rechazada al guardar'
);

-- discard: ajena rechazada e intacta, propia pasa a DELETE y devuelve el path canónico
insert into textos select 'up3', public.admin_catalog_issue_upload('aaaaaaaa-0000-0000-0000-0000000000b2', 'ffffffff-0000-0000-0000-000000000010', null, 'png');
select throws_ok(
  format($$select public.admin_catalog_discard_upload('aaaaaaaa-0000-0000-0000-0000000000b1', %L)$$, (select v from textos where k = 'up3')),
  'P0001', 'admin_no_encontrado', 'descartar la reserva de otra persona es rechazado'
);
select is(
  (select status from public.product_image_uploads where path = (select v from textos where k = 'up3')), 'PENDING',
  'la reserva ajena sigue PENDING'
);
select throws_ok(
  format($$select public.admin_catalog_discard_upload('aaaaaaaa-0000-0000-0000-0000000000b4', %L)$$, (select v from textos where k = 'up3')),
  'P0001', 'admin_sin_permiso', 'descartar sin Productos -> Crear ni Editar es rechazado'
);
select throws_ok(
  $$select public.admin_catalog_discard_upload('aaaaaaaa-0000-0000-0000-0000000000b2', 'productos/x.exe')$$,
  'P0001', 'catalogo_foto_invalida', 'descartar con un path de forma inválida es rechazado'
);
select is(
  public.admin_catalog_discard_upload('aaaaaaaa-0000-0000-0000-0000000000b2', (select v from textos where k = 'up3')),
  (select v from textos where k = 'up3'), 'descartar una reserva propia devuelve el path canónico'
);
select is(
  (select status from public.product_image_uploads where path = (select v from textos where k = 'up3')), 'DELETE',
  'la reserva descartada pasa a DELETE'
);
select throws_ok(
  format($$select public.admin_catalog_resolve_upload('aaaaaaaa-0000-0000-0000-0000000000b2', %L)$$, (select v from textos where k = 'up3')),
  'P0001', 'admin_no_encontrado', 'solo se resuelven reservas PENDING'
);
select throws_ok(
  format($$select public.admin_catalog_confirm_upload('aaaaaaaa-0000-0000-0000-0000000000b2', %L, 'x', 1)$$, (select v from textos where k = 'up3')),
  'P0001', 'admin_no_encontrado', 'solo se confirman reservas PENDING'
);

-- limpieza: vencidas pasan a DELETE y purge las borra
insert into textos select 'up4', public.admin_catalog_issue_upload('aaaaaaaa-0000-0000-0000-0000000000a1', 'ffffffff-0000-0000-0000-000000000011', null, 'png');
update public.product_image_uploads set requested_at = now() - interval '4 hours' where path = (select v from textos where k = 'up4');
select is(public.admin_catalog_sweep_uploads(), 1::integer, 'la limpieza marca la reserva vencida (más de 3 horas)');
select is(
  (select status from public.product_image_uploads where path = (select v from textos where k = 'up4')), 'DELETE',
  'la reserva vencida pasa a DELETE'
);
select is(public.admin_catalog_purge_uploads(array[(select v from textos where k = 'up4')]), 1::integer, 'purgar borra la fila ya limpiada en Storage');
select is(
  public.admin_catalog_purge_uploads(array[(select v from textos where k = 'up2')]), 0::integer,
  'purgar no toca una reserva que no está en DELETE'
);

-- Eliminación definitiva con fotos: se encolan para borrar
select lives_ok(
  $$select public.admin_catalog_delete_product('aaaaaaaa-0000-0000-0000-0000000000b5', (select v from ids where k = 'p1'))$$,
  'un producto sin pedidos se elimina definitivamente'
);
select is((select count(*) from public.products where id = (select v from ids where k = 'p1')), 0::bigint, 'el producto ya no existe');
select is((select count(*) from public.product_variants where product_id = (select v from ids where k = 'p1')), 0::bigint, 'sus variantes se borraron');
select is(
  (select status from public.product_image_uploads where path = (select v from textos where k = 'up2')), 'DELETE',
  'sus fotos pasan a la cola de borrado'
);
select is(
  (select count(*) from public.audit_logs where action = 'PRODUCT_DELETE' and entity_id = (select v from ids where k = 'p1')),
  1::bigint, 'la eliminación deja una fila PRODUCT_DELETE'
);
select throws_ok(
  $$select public.admin_catalog_delete_product('aaaaaaaa-0000-0000-0000-0000000000b5', (select v from ids where k = 'p1'))$$,
  'P0001', 'admin_no_encontrado', 'eliminar un producto que ya no existe es rechazado'
);

-- ---------------------------------------------------------------------------
-- Categorías
-- ---------------------------------------------------------------------------
select throws_ok(
  $$select public.admin_catalog_create_category('aaaaaaaa-0000-0000-0000-0000000000b1', 'Sin permiso')$$,
  'P0001', 'admin_sin_permiso', 'crear una categoría exige Categorías -> Crear'
);
insert into ids select 'c1', public.admin_catalog_create_category('aaaaaaaa-0000-0000-0000-0000000000b6', 'Librería PgTap', '📚');
insert into ids select 'c2', public.admin_catalog_create_category('aaaaaaaa-0000-0000-0000-0000000000b6', 'Oficina PgTap');
insert into ids select 'c3', public.admin_catalog_create_category('aaaaaaaa-0000-0000-0000-0000000000b6', 'Arte PgTap', null);
select is((select slug from public.categories where id = (select v from ids where k = 'c1')), 'libreria-pgtap', 'el slug de la categoría sale del nombre sin acentos');
select is((select icon from public.categories where id = (select v from ids where k = 'c1')), '📚', 'se guarda el emoji');
select is((select icon from public.categories where id = (select v from ids where k = 'c2')), null::text, 'el emoji es opcional');
select ok(
  (select a.sort_order < b.sort_order and b.sort_order < c.sort_order
   from public.categories a, public.categories b, public.categories c
   where a.id = (select v from ids where k = 'c1') and b.id = (select v from ids where k = 'c2') and c.id = (select v from ids where k = 'c3')),
  'cada categoría nueva va al final del orden'
);
select throws_ok(
  $$select public.admin_catalog_create_category('aaaaaaaa-0000-0000-0000-0000000000b6', '  librería PGTAP ')$$,
  'P0001', 'catalogo_categoria_duplicada', 'un nombre repetido (otras mayúsculas o espacios) es rechazado al crear'
);
select throws_ok(
  $$select public.admin_catalog_create_category('aaaaaaaa-0000-0000-0000-0000000000b6', '   ')$$,
  'P0001', 'catalogo_datos_invalidos', 'un nombre vacío es rechazado'
);
select lives_ok(
  $$select public.admin_catalog_update_category('aaaaaaaa-0000-0000-0000-0000000000b6', (select v from ids where k = 'c1'), 'Librería PgTap 2', '✏️')$$,
  'se edita nombre y emoji'
);
select is((select slug from public.categories where id = (select v from ids where k = 'c1')), 'libreria-pgtap', 'renombrar no cambia el slug');
select throws_ok(
  $$select public.admin_catalog_update_category('aaaaaaaa-0000-0000-0000-0000000000b6', (select v from ids where k = 'c1'), 'OFICINA pgtap')$$,
  'P0001', 'catalogo_categoria_duplicada', 'renombrar con el nombre de otra categoría es rechazado'
);
select throws_ok(
  $$select public.admin_catalog_update_category('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'c1'), 'x')$$,
  'P0001', 'admin_sin_permiso', 'editar una categoría exige Categorías -> Editar'
);
select lives_ok(
  $$select public.admin_catalog_move_category('aaaaaaaa-0000-0000-0000-0000000000b6', (select v from ids where k = 'c3'), 'UP')$$,
  'se sube una categoría'
);
select ok(
  (select c.sort_order < b.sort_order
   from public.categories b, public.categories c
   where b.id = (select v from ids where k = 'c2') and c.id = (select v from ids where k = 'c3')),
  'subir la deja antes de la que estaba arriba'
);
select lives_ok(
  $$select public.admin_catalog_move_category('aaaaaaaa-0000-0000-0000-0000000000b6', (select v from ids where k = 'c3'), 'DOWN')$$,
  'se baja una categoría'
);
select ok(
  (select b.sort_order < c.sort_order
   from public.categories b, public.categories c
   where b.id = (select v from ids where k = 'c2') and c.id = (select v from ids where k = 'c3')),
  'bajarla restituye el orden'
);
select throws_ok(
  $$select public.admin_catalog_move_category('aaaaaaaa-0000-0000-0000-0000000000b6', (select v from ids where k = 'c3'), 'LEFT')$$,
  'P0001', 'catalogo_datos_invalidos', 'una dirección inválida es rechazada'
);
select is(
  (select count(distinct sort_order) from public.categories), (select count(*) from public.categories),
  'tras mover, cada categoría tiene una posición distinta'
);
select is(
  (select count(*) from public.audit_logs where action = 'CATEGORY_REORDER' and entity_id = (select v from ids where k = 'c3')),
  2::bigint, 'subir y bajar dejan su auditoría CATEGORY_REORDER'
);

insert into public.products (id, slug, name, category_id, price, is_published)
values ('dddddddd-0000-0000-0000-0000000000c1', 'pgtap-en-c1', 'PgTap en c1', (select v from ids where k = 'c1'), 100, true);
select lives_ok(
  $$select public.admin_catalog_set_category_active('aaaaaaaa-0000-0000-0000-0000000000b6', (select v from ids where k = 'c1'), false)$$,
  'se deshabilita una categoría con productos'
);
set local role anon;
select is((select count(*) from public.catalog_products where slug = 'pgtap-en-c1'), 0::bigint, 'sus productos dejan de verse en la tienda (RN-08)');
reset role;
select lives_ok(
  $$select public.admin_catalog_set_category_active('aaaaaaaa-0000-0000-0000-0000000000b6', (select v from ids where k = 'c1'), true)$$,
  'se rehabilita'
);
set local role anon;
select is((select count(*) from public.catalog_products where slug = 'pgtap-en-c1'), 1::bigint, 'rehabilitar vuelve a mostrar sus productos');
reset role;
select throws_ok(
  $$select public.admin_catalog_set_category_active('aaaaaaaa-0000-0000-0000-0000000000b1', (select v from ids where k = 'c1'), false)$$,
  'P0001', 'admin_sin_permiso', 'deshabilitar exige Categorías -> Eliminar o anular'
);
select throws_ok(
  $$select public.admin_catalog_delete_category('aaaaaaaa-0000-0000-0000-0000000000b6', (select v from ids where k = 'c1'))$$,
  'P0001', 'catalogo_categoria_con_productos', 'una categoría con productos no se elimina'
);
select lives_ok(
  $$select public.admin_catalog_delete_category('aaaaaaaa-0000-0000-0000-0000000000b6', (select v from ids where k = 'c3'))$$,
  'una categoría sin productos se elimina'
);
select is((select count(*) from public.categories where id = (select v from ids where k = 'c3')), 0::bigint, 'la categoría ya no existe');
select is(
  (select array_agg(action order by id) filter (where entity_id = (select v from ids where k = 'c1'))
   from public.audit_logs where entity_type = 'CATEGORY' and action in ('CATEGORY_CREATE', 'CATEGORY_UPDATE', 'CATEGORY_DISABLE', 'CATEGORY_ENABLE')),
  array['CATEGORY_CREATE', 'CATEGORY_UPDATE', 'CATEGORY_DISABLE', 'CATEGORY_ENABLE']::text[],
  'alta, edición, deshabilitación y rehabilitación de categorías quedan auditadas'
);
select is(
  (select count(*) from public.audit_logs where action = 'CATEGORY_DELETE' and entity_id = (select v from ids where k = 'c3')),
  1::bigint, 'la eliminación de una categoría deja su auditoría'
);

-- ---------------------------------------------------------------------------
-- Planilla
-- ---------------------------------------------------------------------------
insert into ids select 'imp', gen_random_uuid();
insert into public.products (id, slug, name, category_id, price, promo_price, sku, is_published, vat_rate)
values ('dddddddd-0000-0000-0000-0000000000d1', 'pgtap-planilla-1', 'PgTap planilla 1', 'cccccccc-0000-0000-0000-0000000000a1', 100, 80, 'PLAN-1', true, 21);
insert into public.product_costs (product_id, cost) values ('dddddddd-0000-0000-0000-0000000000d1', 50);

select is(
  (select r ->> 'created' || ':' || (r ->> 'updated') || ':' || jsonb_array_length(r -> 'errors')::text
   from (select public.admin_catalog_import_apply('aaaaaaaa-0000-0000-0000-0000000000a1', (select v from ids where k = 'imp'),
     '[{"line": 2, "sku": "PLAN-NUEVO", "data": {"name": "Nuevo por planilla", "category": "pgtap activa", "price": 300, "vat_rate": 10.5}},
       {"line": 3, "sku": "plan-1", "data": {"promo_price": null, "description": "Actualizado"}},
       {"line": 4, "sku": "PLAN-SIN-CAT", "data": {"name": "Sin categoría", "category": "No existe", "price": 10}},
       {"line": 5, "sku": "PLAN-IVA", "data": {"name": "Iva malo", "category": "PgTap Activa", "price": 10, "vat_rate": 20}},
       {"line": 6, "sku": "PLAN-1", "data": {"vat_rate": 5}}]'::jsonb) as r) t),
  '1:1:3', 'la planilla aplica las filas válidas y reporta las inválidas'
);
select is(
  (select vat_rate::text || ':' || is_available::text || ':' || is_published::text from public.products where sku = 'PLAN-NUEVO'),
  '10.50:true:false', 'una alta por planilla usa disponible = Sí, publicado = No y la alícuota indicada'
);
select is(
  (select name from public.products where sku = 'PLAN-NUEVO'), 'Nuevo por planilla', 'la alta por planilla guarda el nombre'
);
select is(
  (select promo_price is null and description = 'Actualizado' and price = 100 and vat_rate = 21 from public.products where id = 'dddddddd-0000-0000-0000-0000000000d1'),
  true, 'sin oferta quita la oferta y una celda vacía (clave ausente) no cambia el resto ni la alícuota'
);
select is((select count(*) from public.products where sku in ('PLAN-SIN-CAT', 'PLAN-IVA')), 0::bigint, 'las filas con error no se aplican');
select is(
  (select array_agg(e ->> 'line' || ':' || (e ->> 'code') order by e ->> 'line')
   from jsonb_array_elements(public.admin_catalog_import_apply('aaaaaaaa-0000-0000-0000-0000000000a1', gen_random_uuid(),
     '[{"line": 4, "sku": "PLAN-SIN-CAT", "data": {"name": "Sin categoría", "category": "No existe", "price": 10}},
       {"line": 5, "sku": "PLAN-IVA", "data": {"name": "Iva malo", "category": "PgTap Activa", "price": 10, "vat_rate": 20}},
       {"line": 6, "sku": "PLAN-1", "data": {"vat_rate": 5}}]'::jsonb) -> 'errors') e),
  array['4:catalogo_categoria_inactiva', '5:catalogo_iva_invalido', '6:catalogo_iva_invalido']::text[],
  'cada error de fila trae su línea y su código'
);
select is(
  (select vat_rate from public.products where id = 'dddddddd-0000-0000-0000-0000000000d1'), 21::numeric,
  'la fila con alícuota inválida no modificó el producto'
);
select is(
  (select count(*) from public.audit_logs where action = 'PRODUCT_IMPORT' and entity_id = (select v from ids where k = 'imp')),
  1::bigint, 'cada lote deja una fila PRODUCT_IMPORT con el identificador de la carga'
);
select is(
  (select (after ->> 'created') || ':' || (after ->> 'updated') || ':' || (after ->> 'errors') from public.audit_logs
   where action = 'PRODUCT_IMPORT' and entity_id = (select v from ids where k = 'imp')),
  '1:1:3', 'la auditoría del lote guarda altas, actualizaciones y errores'
);
select is(
  (select count(*) from public.audit_logs where action = 'PRODUCT_CREATE' and entity_id = (select id from public.products where sku = 'PLAN-NUEVO')),
  1::bigint, 'el alta por planilla también audita el producto'
);
select is(
  (select count(*) from public.product_price_history where product_id = 'dddddddd-0000-0000-0000-0000000000d1' and field = 'PROMO_PRICE' and new_value is null),
  1::bigint, 'el cambio de oferta por planilla queda en el historial'
);

-- permisos por fila: UED (sin Precios) y UCR (sin Productos -> Editar)
select is(
  (select array_agg(e ->> 'line' || ':' || (e ->> 'code') order by e ->> 'line')
   from jsonb_array_elements(public.admin_catalog_import_apply('aaaaaaaa-0000-0000-0000-0000000000b1', gen_random_uuid(),
     '[{"line": 2, "sku": "PLAN-1", "data": {"price": 999}},
       {"line": 3, "sku": "PLAN-1", "data": {"cost": 40}},
       {"line": 4, "sku": "PLAN-1", "data": {"description": "Solo descripción"}},
       {"line": 5, "sku": "PLAN-ED", "data": {"name": "Alta sin crear", "category": "PgTap Activa", "price": 10}}]'::jsonb) -> 'errors') e),
  array['2:admin_sin_permiso', '3:admin_sin_permiso', '5:admin_sin_permiso']::text[],
  'sin Precios -> Editar los cambios de precio y costo son error de fila; sin Crear, las altas también'
);
select is((select price from public.products where id = 'dddddddd-0000-0000-0000-0000000000d1'), 100::numeric, 'la fila con precio sin permiso no se aplicó');
select is((select description from public.products where id = 'dddddddd-0000-0000-0000-0000000000d1'), 'Solo descripción', 'la fila permitida del mismo lote sí se aplicó');
select is(
  (select array_agg(e ->> 'code') from jsonb_array_elements(public.admin_catalog_import_apply('aaaaaaaa-0000-0000-0000-0000000000b3', gen_random_uuid(),
     '[{"line": 2, "sku": "PLAN-1", "data": {"description": "x"}},
       {"line": 3, "sku": "PLAN-CR", "data": {"name": "Alta sin precios", "category": "PgTap Activa", "price": 10}}]'::jsonb) -> 'errors') e),
  array['admin_sin_permiso', 'admin_sin_permiso']::text[],
  'sin Productos -> Editar la actualización es error de fila y sin Precios -> Crear la alta también'
);
select throws_ok(
  $$select public.admin_catalog_import_apply('aaaaaaaa-0000-0000-0000-0000000000b4', gen_random_uuid(), '[]'::jsonb)$$,
  'P0001', 'admin_sin_permiso', 'la planilla exige Productos -> Crear o Editar'
);
select throws_ok(
  format($$select public.admin_catalog_import_apply('aaaaaaaa-0000-0000-0000-0000000000a1', gen_random_uuid(), %L::jsonb)$$,
    (select jsonb_agg(jsonb_build_object('line', n, 'sku', 'X' || n, 'data', '{}'::jsonb))::text from generate_series(1, 51) n)),
  'P0001', 'catalogo_planilla_invalida', 'un lote de más de 50 filas es rechazado'
);

-- ---------------------------------------------------------------------------
-- Auditoría: todas las acciones nuevas tienen al menos una fila de esta prueba
-- ---------------------------------------------------------------------------
select is(
  (select count(distinct action) from public.audit_logs
   where action in ('PRODUCT_CREATE', 'PRODUCT_UPDATE', 'PRODUCT_DISABLE', 'PRODUCT_ENABLE', 'PRODUCT_DELETE', 'PRODUCT_PUBLISH_CHANGE',
                    'PRODUCT_AVAILABILITY_CHANGE', 'PRODUCT_FEATURED_CHANGE', 'PRODUCT_NEW_CHANGE', 'CATEGORY_CREATE', 'CATEGORY_UPDATE',
                    'CATEGORY_REORDER', 'CATEGORY_DISABLE', 'CATEGORY_ENABLE', 'CATEGORY_DELETE', 'PRODUCT_IMPORT')),
  16::bigint, 'las 16 acciones del catálogo quedaron auditadas'
);

select * from finish();
rollback;
