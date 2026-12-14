-- Prueba pgTAP de la feature admin-catalogo: esquema (migración 20261205120000).
-- RLS y privilegios de las 4 tablas nuevas, CHECK (ISBN, largos, alícuota de IVA, forma del path de las reservas),
-- índices únicos de SKU y nombre de categoría, CHECK ampliados de audit_logs, vistas (catalog_products conserva
-- security_invoker y no expone costo; admin_products_view solo service_role) y Storage sin políticas de escritura.
-- Autocontenida: inserta sus datos dentro de la transacción y hace rollback. Corre con `pnpm exec supabase test db`.
begin;

select plan(60);

-- ---------------------------------------------------------------------------
-- Datos de la prueba (como postgres)
-- ---------------------------------------------------------------------------
insert into public.categories (id, slug, name, icon, sort_order, is_active) values
  ('cccccccc-0000-0000-0000-0000000000a1', 'pgtap-cat-activa', 'PgTap Categoría activa', null, 900, true),
  ('cccccccc-0000-0000-0000-0000000000a2', 'pgtap-cat-inactiva', 'PgTap Categoría inactiva', null, 901, false);

insert into public.products (id, slug, name, brand, sku, category_id, price, is_published, is_active, author, publisher, isbn) values
  ('dddddddd-0000-0000-0000-0000000000a1', 'pgtap-visible', 'PgTap Visible', 'Marca', 'PGTAP-SKU-1',
    'cccccccc-0000-0000-0000-0000000000a1', 1000, true, true, 'Julio Cortázar', 'Editorial Sudamericana', '9789500700000'),
  ('dddddddd-0000-0000-0000-0000000000a2', 'pgtap-oculto', 'PgTap Oculto', null, 'PGTAP-SKU-2',
    'cccccccc-0000-0000-0000-0000000000a1', 1000, false, true, 'Autor Oculto', null, null),
  ('dddddddd-0000-0000-0000-0000000000a3', 'pgtap-deshabilitado', 'PgTap Deshabilitado', null, null,
    'cccccccc-0000-0000-0000-0000000000a1', 1000, true, false, null, null, null),
  ('dddddddd-0000-0000-0000-0000000000a4', 'pgtap-cat-inactiva-prod', 'PgTap De categoría inactiva', null, null,
    'cccccccc-0000-0000-0000-0000000000a2', 1000, true, true, null, null, null);

insert into public.product_images (product_id, path, sort_order) values
  ('dddddddd-0000-0000-0000-0000000000a1', 'productos/aaaaaaaa-0000-4000-8000-000000000001.png', 1),
  ('dddddddd-0000-0000-0000-0000000000a2', 'productos/aaaaaaaa-0000-4000-8000-000000000002.png', 1);

insert into auth.users (id, aud, role, email) values
  ('aaaaaaaa-0000-0000-0000-0000000000e1', 'authenticated', 'authenticated', 'catalogo-esquema@pgtap-admin.example');
insert into public.admin_profiles (id, email, full_name, role_id)
select 'aaaaaaaa-0000-0000-0000-0000000000e1', 'catalogo-esquema@pgtap-admin.example', 'Prueba esquema', r.id
from public.roles r where r.code = 'SUPER_ADMIN';

-- ---------------------------------------------------------------------------
-- RLS y privilegios de las tablas nuevas (CA-19)
-- ---------------------------------------------------------------------------
select ok(
  (select bool_and(c.relrowsecurity)
   from pg_class c
   where c.oid in ('public.product_costs'::regclass, 'public.product_price_history'::regclass,
                   'public.product_images'::regclass, 'public.product_image_uploads'::regclass)),
  'RLS está habilitado en las 4 tablas nuevas'
);

select is(
  (select count(*) from pg_policies
   where schemaname = 'public' and tablename in ('product_costs', 'product_price_history', 'product_image_uploads')),
  0::bigint,
  'costo, historial y reservas no tienen ninguna política'
);

select is(
  (select array_agg(cmd order by cmd) from pg_policies where schemaname = 'public' and tablename = 'product_images'),
  array['SELECT']::text[],
  'product_images solo tiene una política de lectura'
);

select is(
  (select count(*)
   from (values ('product_costs'), ('product_price_history'), ('product_image_uploads')) as t(nombre)
   cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) as p(privilegio)
   cross join (values ('anon'), ('authenticated')) as r(rol)
   where has_table_privilege(r.rol, 'public.' || t.nombre, p.privilegio)),
  0::bigint,
  'anon y authenticated no tienen ningún privilegio sobre costo, historial ni reservas'
);

select is(
  (select count(*)
   from (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) as p(privilegio)
   cross join (values ('anon'), ('authenticated')) as r(rol)
   where has_table_privilege(r.rol, 'public.product_images', p.privilegio)),
  0::bigint,
  'anon y authenticated no escriben product_images'
);

select ok(
  has_table_privilege('anon', 'public.product_images', 'SELECT'),
  'anon puede leer product_images'
);

select is(
  (select count(*)
   from (values ('product_costs'), ('product_price_history'), ('product_images'), ('product_image_uploads')) as t(nombre)
   cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) as p(privilegio)
   where has_table_privilege('service_role', 'public.' || t.nombre, p.privilegio)),
  16::bigint,
  'service_role tiene SELECT, INSERT, UPDATE y DELETE sobre las 4 tablas nuevas'
);

-- El costo no es una columna de products ni de las vistas
select is(
  (select count(*) from information_schema.columns
   where table_schema = 'public' and table_name in ('products', 'catalog_products', 'admin_products_view')
     and column_name in ('cost', 'unit_cost', 'cost_price')),
  0::bigint,
  'products, catalog_products y admin_products_view no tienen columna de costo'
);

select is(
  (select count(*) from information_schema.columns
   where table_schema = 'public' and table_name in ('catalog_products', 'admin_products_view') and column_name = 'barcode'),
  0::bigint,
  'las vistas no exponen el código de barras'
);

-- ---------------------------------------------------------------------------
-- Lo que anon puede y no puede hacer
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok($$select * from public.product_costs$$, '42501', null, 'anon no lee el costo');
select throws_ok($$select * from public.product_price_history$$, '42501', null, 'anon no lee el historial de precios');
select throws_ok($$select * from public.product_image_uploads$$, '42501', null, 'anon no lee las reservas de subida');
select throws_ok(
  $$insert into public.product_costs (product_id, cost) values ('dddddddd-0000-0000-0000-0000000000a1', 10)$$,
  '42501', null, 'anon no escribe el costo'
);
select throws_ok(
  $$insert into public.product_images (product_id, path) values ('dddddddd-0000-0000-0000-0000000000a1', 'productos/aaaaaaaa-0000-4000-8000-000000000009.png')$$,
  '42501', null, 'anon no escribe fotos'
);
select throws_ok($$select * from public.admin_products_view$$, '42501', null, 'anon no lee admin_products_view');
select is(
  (select array_agg(path order by path) from public.product_images where product_id in (
    'dddddddd-0000-0000-0000-0000000000a1', 'dddddddd-0000-0000-0000-0000000000a2')),
  array['productos/aaaaaaaa-0000-4000-8000-000000000001.png']::text[],
  'anon lee las fotos de un producto visible y no las de uno oculto'
);
select is(
  (select array_agg(slug order by slug) from public.catalog_products where slug like 'pgtap-%'),
  array['pgtap-visible']::text[],
  'catalog_products muestra a anon solo el producto publicado, activo y de categoría activa'
);
reset role;

-- ---------------------------------------------------------------------------
-- CHECK de products y order_items
-- ---------------------------------------------------------------------------
select lives_ok(
  $$insert into public.products (slug, name, category_id, price, isbn) values ('pgtap-isbn10', 'x', 'cccccccc-0000-0000-0000-0000000000a1', 1, '012345678X')$$,
  'acepta un ISBN de 10 caracteres con X final'
);
select lives_ok(
  $$insert into public.products (slug, name, category_id, price, isbn) values ('pgtap-isbn13', 'x', 'cccccccc-0000-0000-0000-0000000000a1', 1, '9789500700000')$$,
  'acepta un ISBN de 13 dígitos'
);
select throws_ok(
  $$insert into public.products (slug, name, category_id, price, isbn) values ('pgtap-isbn-malo', 'x', 'cccccccc-0000-0000-0000-0000000000a1', 1, '123-45')$$,
  '23514', null, 'rechaza un ISBN con formato inválido'
);
select throws_ok(
  $$insert into public.products (slug, name, category_id, price, barcode) values ('pgtap-barcode-malo', 'x', 'cccccccc-0000-0000-0000-0000000000a1', 1, 'abc def')$$,
  '23514', null, 'rechaza un código de barras con caracteres no permitidos'
);
select throws_ok(
  $$insert into public.products (slug, name, category_id, price, author) values ('pgtap-autor-largo', 'x', 'cccccccc-0000-0000-0000-0000000000a1', 1, repeat('a', 121))$$,
  '23514', null, 'rechaza un autor de más de 120 caracteres'
);
select throws_ok(
  $$insert into public.products (slug, name, category_id, price, publisher) values ('pgtap-editorial-larga', 'x', 'cccccccc-0000-0000-0000-0000000000a1', 1, repeat('a', 121))$$,
  '23514', null, 'rechaza una editorial de más de 120 caracteres'
);

select lives_ok(
  $$insert into public.products (slug, name, category_id, price, vat_rate) values ('pgtap-iva-21', 'x', 'cccccccc-0000-0000-0000-0000000000a1', 1, 21)$$,
  'acepta alícuota 21'
);
select lives_ok(
  $$insert into public.products (slug, name, category_id, price, vat_rate) values ('pgtap-iva-105', 'x', 'cccccccc-0000-0000-0000-0000000000a1', 1, 10.5)$$,
  'acepta alícuota 10,5'
);
select lives_ok(
  $$insert into public.products (slug, name, category_id, price, vat_rate) values ('pgtap-iva-0', 'x', 'cccccccc-0000-0000-0000-0000000000a1', 1, 0)$$,
  'acepta alícuota 0 (exento)'
);
select throws_ok(
  $$insert into public.products (slug, name, category_id, price, vat_rate) values ('pgtap-iva-20', 'x', 'cccccccc-0000-0000-0000-0000000000a1', 1, 20)$$,
  '23514', null, 'rechaza alícuota 20'
);
select throws_ok(
  $$insert into public.products (slug, name, category_id, price, vat_rate) values ('pgtap-iva-5', 'x', 'cccccccc-0000-0000-0000-0000000000a1', 1, 5)$$,
  '23514', null, 'rechaza alícuota 5'
);
select throws_ok(
  $$insert into public.products (slug, name, category_id, price, vat_rate) values ('pgtap-iva-neg', 'x', 'cccccccc-0000-0000-0000-0000000000a1', 1, -21)$$,
  '23514', null, 'rechaza alícuota negativa'
);
select is(
  (select vat_rate from public.products where slug = 'pgtap-visible'),
  21::numeric,
  'un producto insertado sin alícuota queda en 21'
);
select is(
  (select is_nullable from information_schema.columns
   where table_schema = 'public' and table_name = 'order_items' and column_name = 'vat_rate_snapshot'),
  'YES',
  'order_items.vat_rate_snapshot admite nulo (pedidos anteriores)'
);

-- order_items.vat_rate_snapshot: CHECK
insert into public.customers (id, first_name, last_name, email, phone)
values ('eeeeeeee-0000-0000-0000-0000000000c1', 'A', 'B', 'pgtap-esquema@example.com', '1155550000');
insert into public.orders (id, client_request_id, customer_id, subtotal, total, contact_first_name, contact_last_name, contact_email, contact_phone)
values ('eeeeeeee-0000-0000-0000-0000000000a1', 'eeeeeeee-0000-0000-0000-0000000000b1', 'eeeeeeee-0000-0000-0000-0000000000c1',
        10, 10, 'A', 'B', 'pgtap-esquema@example.com', '1155550000');

select lives_ok(
  $$insert into public.order_items (order_id, product_name_snapshot, unit_price, quantity, subtotal, vat_rate_snapshot)
    values ('eeeeeeee-0000-0000-0000-0000000000a1', 'x', 10, 1, 10, 10.5)$$,
  'order_items acepta una alícuota válida en el snapshot'
);
select throws_ok(
  $$insert into public.order_items (order_id, product_name_snapshot, unit_price, quantity, subtotal, vat_rate_snapshot)
    values ('eeeeeeee-0000-0000-0000-0000000000a1', 'x', 10, 1, 10, 7)$$,
  '23514', null, 'order_items rechaza una alícuota inválida en el snapshot'
);

-- ---------------------------------------------------------------------------
-- Índices únicos
-- ---------------------------------------------------------------------------
select throws_ok(
  $$insert into public.products (slug, name, category_id, price, sku) values ('pgtap-sku-dup', 'x', 'cccccccc-0000-0000-0000-0000000000a1', 1, '  pgtap-sku-1 ')$$,
  '23505', null, 'el SKU es único sin distinguir mayúsculas ni espacios de los extremos'
);
select lives_ok(
  $$insert into public.products (slug, name, category_id, price, sku) values ('pgtap-sin-sku-1', 'x', 'cccccccc-0000-0000-0000-0000000000a1', 1, null),
                                                                              ('pgtap-sin-sku-2', 'x', 'cccccccc-0000-0000-0000-0000000000a1', 1, null)$$,
  'varios productos sin SKU conviven'
);
select throws_ok(
  $$insert into public.categories (slug, name) values ('pgtap-cat-dup', ' pgtap categoría ACTIVA ')$$,
  '23505', null, 'el nombre de categoría es único sin distinguir mayúsculas ni espacios de los extremos'
);

-- ---------------------------------------------------------------------------
-- Reservas de subida: forma del path
-- ---------------------------------------------------------------------------
select lives_ok(
  $$insert into public.product_image_uploads (path, admin_user_id) values ('productos/aaaaaaaa-0000-4000-8000-000000000011.webp', 'aaaaaaaa-0000-0000-0000-0000000000e1')$$,
  'una reserva con la forma productos/<uuid>.webp es válida'
);
select throws_ok(
  $$insert into public.product_image_uploads (path, admin_user_id) values ('../x.png', 'aaaaaaaa-0000-0000-0000-0000000000e1')$$,
  '23514', null, 'una reserva con ../ es rechazada'
);
select throws_ok(
  $$insert into public.product_image_uploads (path, admin_user_id) values ('productos/x.exe', 'aaaaaaaa-0000-0000-0000-0000000000e1')$$,
  '23514', null, 'una reserva con extensión no permitida es rechazada'
);
select throws_ok(
  $$insert into public.product_image_uploads (path, admin_user_id) values ('productos/sub/aaaaaaaa-0000-4000-8000-000000000012.png', 'aaaaaaaa-0000-0000-0000-0000000000e1')$$,
  '23514', null, 'una reserva con barras extra es rechazada'
);
select throws_ok(
  $$insert into public.product_image_uploads (path, admin_user_id) values ('productos/aaaaaaaa-0000-4000-8000-000000000013.PNG', 'aaaaaaaa-0000-0000-0000-0000000000e1')$$,
  '23514', null, 'una reserva con extensión en mayúsculas es rechazada'
);

-- ---------------------------------------------------------------------------
-- audit_logs ampliado
-- ---------------------------------------------------------------------------
select lives_ok(
  $$insert into public.audit_logs (admin_user_id, action, entity_type, entity_id)
    select 'aaaaaaaa-0000-0000-0000-0000000000e1', a, e, gen_random_uuid()
    from (values ('PRODUCT_CREATE', 'PRODUCT'), ('PRODUCT_UPDATE', 'PRODUCT'), ('PRODUCT_DISABLE', 'PRODUCT'), ('PRODUCT_ENABLE', 'PRODUCT'),
                 ('PRODUCT_DELETE', 'PRODUCT'), ('PRODUCT_PUBLISH_CHANGE', 'PRODUCT'), ('PRODUCT_AVAILABILITY_CHANGE', 'PRODUCT'),
                 ('PRODUCT_FEATURED_CHANGE', 'PRODUCT'), ('PRODUCT_NEW_CHANGE', 'PRODUCT'), ('CATEGORY_CREATE', 'CATEGORY'),
                 ('CATEGORY_UPDATE', 'CATEGORY'), ('CATEGORY_REORDER', 'CATEGORY'), ('CATEGORY_DISABLE', 'CATEGORY'),
                 ('CATEGORY_ENABLE', 'CATEGORY'), ('CATEGORY_DELETE', 'CATEGORY'), ('PRODUCT_IMPORT', 'PRODUCT_IMPORT')) as v(a, e)$$,
  'audit_logs acepta las 16 acciones nuevas con sus entidades'
);
select lives_ok(
  $$insert into public.audit_logs (admin_user_id, action, entity_type, entity_id)
    values ('aaaaaaaa-0000-0000-0000-0000000000e1', 'USER_CREATE', 'ADMIN_USER', gen_random_uuid()),
           ('aaaaaaaa-0000-0000-0000-0000000000e1', 'ROLE_ENABLE', 'ROLE', gen_random_uuid())$$,
  'audit_logs conserva las acciones y entidades anteriores'
);
select throws_ok(
  $$insert into public.audit_logs (admin_user_id, action, entity_type) values ('aaaaaaaa-0000-0000-0000-0000000000e1', 'PRODUCT_INVENTADO', 'PRODUCT')$$,
  '23514', null, 'audit_logs rechaza una acción desconocida'
);
select throws_ok(
  $$insert into public.audit_logs (admin_user_id, action, entity_type) values ('aaaaaaaa-0000-0000-0000-0000000000e1', 'PRODUCT_CREATE', 'ENTIDAD_INEXISTENTE')$$,
  '23514', null, 'audit_logs rechaza una entidad desconocida'
);

-- ---------------------------------------------------------------------------
-- Vistas
-- ---------------------------------------------------------------------------
select ok(
  (select coalesce(reloptions @> array['security_invoker=true'], false) from pg_class where oid = 'public.catalog_products'::regclass),
  'catalog_products sigue siendo security_invoker tras la migración'
);
select ok(
  (select coalesce(reloptions @> array['security_invoker=true'], false) from pg_class where oid = 'public.admin_products_view'::regclass),
  'admin_products_view es security_invoker'
);
select is(
  (select array_agg(column_name::text order by ordinal_position) from information_schema.columns
   where table_schema = 'public' and table_name = 'catalog_products' and ordinal_position > 23),
  array['author', 'publisher', 'isbn', 'vat_rate', 'national_net_price']::text[],
  'las columnas nuevas de catalog_products van al final'
);
select ok(
  has_table_privilege('anon', 'public.catalog_products', 'SELECT') and has_table_privilege('authenticated', 'public.catalog_products', 'SELECT'),
  'catalog_products conserva el SELECT para anon y authenticated'
);
select ok(
  not has_table_privilege('anon', 'public.admin_products_view', 'SELECT')
    and not has_table_privilege('authenticated', 'public.admin_products_view', 'SELECT')
    and has_table_privilege('service_role', 'public.admin_products_view', 'SELECT'),
  'admin_products_view solo la lee service_role'
);

select is(
  (select vat_rate from public.catalog_products where slug = 'pgtap-visible'),
  21::numeric,
  'catalog_products expone vat_rate'
);
select is(
  (select count(*) from public.catalog_products where slug = 'pgtap-visible' and search_text like '%cortazar%'),
  1::bigint,
  'la búsqueda pública encuentra por autor (sin acentos)'
);
select is(
  (select count(*) from public.catalog_products where slug = 'pgtap-visible' and search_text like '%sudamericana%'),
  1::bigint,
  'la búsqueda pública encuentra por editorial'
);
select is(
  (select count(*) from public.catalog_products where slug = 'pgtap-visible' and search_text like '%9789500700000%'),
  1::bigint,
  'la búsqueda pública encuentra por ISBN'
);
select is(
  (select count(*) from public.admin_products_view where slug like 'pgtap-%' and is_active),
  (select count(*) from public.products where slug like 'pgtap-%' and is_active),
  'admin_products_view incluye los productos ocultos y los de categorías deshabilitadas'
);
select is(
  (select count(*) from public.admin_products_view where slug = 'pgtap-oculto' and search_text like '%autor oculto%'),
  1::bigint,
  'la búsqueda del admin incluye el autor'
);
select is(
  (select count(*) from public.admin_products_view where slug = 'pgtap-visible' and search_text like '%pgtap categoria activa%'),
  1::bigint,
  'la búsqueda del admin incluye la categoría sin acentos'
);

-- ---------------------------------------------------------------------------
-- Storage: sin políticas de escritura para anon ni authenticated
-- ---------------------------------------------------------------------------
select is(
  (select count(*) from pg_policies
   where schemaname = 'storage' and tablename = 'objects'
     and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
     and (roles && array['anon', 'authenticated', 'public']::name[])),
  0::bigint,
  'storage.objects no tiene políticas de escritura para anon, authenticated ni public'
);
select is(
  (select count(*) from storage.buckets
   where id = 'product-images' and public and file_size_limit = 5242880
     and allowed_mime_types @> array['image/jpeg', 'image/png', 'image/webp']),
  1::bigint,
  'el bucket product-images es público, de 5 MB y solo JPEG, PNG y WebP'
);

-- ---------------------------------------------------------------------------
-- Relleno de product_images desde image_path
-- ---------------------------------------------------------------------------
select is(
  (select count(*) from public.products p where p.image_path is not null
     and not exists (select 1 from public.product_images i where i.product_id = p.id and i.path = p.image_path)),
  0::bigint,
  'todo products.image_path tiene su fila en product_images'
);

select * from finish();
rollback;
