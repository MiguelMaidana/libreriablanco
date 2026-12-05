-- Prueba pgTAP del catálogo (feature tienda-publica). Autocontenida: inserta sus propios datos dentro de la
-- transacción y hace rollback. Corre con `pnpm exec supabase test db`.
begin;

select plan(35);

-- ---------------------------------------------------------------------------
-- Estructura: RLS activo y privilegios de escritura inexistentes para el público
-- ---------------------------------------------------------------------------
select ok(
  (select bool_and(c.relrowsecurity)
   from pg_class c
   where c.oid in ('public.categories'::regclass, 'public.products'::regclass,
                   'public.product_variants'::regclass, 'public.settings'::regclass)),
  'RLS está habilitado en categories, products, product_variants y settings'
);

select is(
  (select count(*)
   from (values ('categories'), ('products'), ('product_variants'), ('settings'), ('catalog_products')) as t(nombre)
   cross join (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) as p(privilegio)
   cross join (values ('anon'), ('authenticated')) as r(rol)
   where has_table_privilege(r.rol, 'public.' || t.nombre, p.privilegio)),
  0::bigint,
  'anon y authenticated no tienen INSERT, UPDATE, DELETE ni TRUNCATE en las tablas ni en la vista'
);

select ok(
  (select bool_and(has_table_privilege('anon', 'public.' || t.nombre, 'SELECT'))
   from (values ('categories'), ('products'), ('product_variants'), ('settings'), ('catalog_products')) as t(nombre)),
  'anon puede leer (SELECT) las 4 tablas y la vista'
);

select ok(
  (select coalesce((reloptions @> array['security_invoker=true']), false)
   from pg_class where oid = 'public.catalog_products'::regclass),
  'la vista catalog_products es security_invoker'
);

select is(
  (select count(*) from public.settings),
  1::bigint,
  'settings tiene exactamente una fila (la crea la migración)'
);

-- ---------------------------------------------------------------------------
-- Checks de settings (como postgres, que ignora la RLS pero no los checks)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$update public.settings set hero_button_href = '//host.example' where id = 1$$,
  '23514',
  null,
  'settings rechaza hero_button_href = //host'
);

select lives_ok(
  $$update public.settings set hero_button_href = '/tienda' where id = 1$$,
  'settings acepta una ruta interna en hero_button_href'
);

select throws_ok(
  $$update public.settings set whatsapp_number = 'no-es-un-numero' where id = 1$$,
  '23514',
  null,
  'settings rechaza un whatsapp_number no numérico'
);

select throws_ok(
  $$update public.settings set facebook_url = 'http://sin-https.example' where id = 1$$,
  '23514',
  null,
  'settings rechaza una red social que no es https'
);

select throws_ok(
  $$insert into public.settings (id, store_name, branch_name, hero_title, hero_subtitle, hero_button_text, hero_button_href)
    values (2, 'x', 'x', 'x', 'x', 'x', '/')$$,
  '23514',
  null,
  'settings solo admite la fila id = 1'
);

-- ---------------------------------------------------------------------------
-- Datos propios de la prueba (como postgres)
-- ---------------------------------------------------------------------------
insert into public.categories (id, slug, name, is_active) values
  ('00000000-0000-0000-0000-0000000000a1', 'pgtap-cat-activa', 'Categoría pgTAP activa', true),
  ('00000000-0000-0000-0000-0000000000a2', 'pgtap-cat-inactiva', 'Categoría pgTAP inactiva', false);

insert into public.products (id, slug, name, category_id, price, promo_price, is_published, is_active, is_available) values
  -- visibles, para los casos de oferta y disponibilidad
  ('00000000-0000-0000-0000-0000000000b1', 'pgtap-sin-promo', 'Sin promo', '00000000-0000-0000-0000-0000000000a1', 1000, null, true, true, true),
  ('00000000-0000-0000-0000-0000000000b2', 'pgtap-promo-menor', 'Promo menor', '00000000-0000-0000-0000-0000000000a1', 1000, 800, true, true, true),
  ('00000000-0000-0000-0000-0000000000b3', 'pgtap-promo-igual', 'Promo igual', '00000000-0000-0000-0000-0000000000a1', 1000, 1000, true, true, true),
  ('00000000-0000-0000-0000-0000000000b4', 'pgtap-promo-mayor', 'Promo mayor', '00000000-0000-0000-0000-0000000000a1', 1000, 1200, true, true, true),
  ('00000000-0000-0000-0000-0000000000b5', 'pgtap-no-disponible', 'No disponible', '00000000-0000-0000-0000-0000000000a1', 1000, null, true, true, false),
  ('00000000-0000-0000-0000-0000000000b6', 'pgtap-var-mixtas', 'Variantes mixtas', '00000000-0000-0000-0000-0000000000a1', 1000, null, true, true, false),
  ('00000000-0000-0000-0000-0000000000b7', 'pgtap-var-todas-no', 'Variantes todas no', '00000000-0000-0000-0000-0000000000a1', 1000, null, true, true, true),
  -- ocultos
  ('00000000-0000-0000-0000-0000000000c1', 'pgtap-no-publicado', 'No publicado', '00000000-0000-0000-0000-0000000000a1', 1000, null, false, true, true),
  ('00000000-0000-0000-0000-0000000000c2', 'pgtap-inactivo', 'Inactivo', '00000000-0000-0000-0000-0000000000a1', 1000, null, true, false, true),
  ('00000000-0000-0000-0000-0000000000c3', 'pgtap-cat-inactiva-prod', 'En categoría inactiva', '00000000-0000-0000-0000-0000000000a2', 1000, null, true, true, true);

insert into public.product_variants (product_id, attribute_name, value, is_available, sort_order) values
  ('00000000-0000-0000-0000-0000000000b6', 'Tipo', 'A', false, 1),
  ('00000000-0000-0000-0000-0000000000b6', 'Tipo', 'B', true, 2),
  ('00000000-0000-0000-0000-0000000000b7', 'Tipo', 'A', false, 1),
  ('00000000-0000-0000-0000-0000000000b7', 'Tipo', 'B', false, 2),
  ('00000000-0000-0000-0000-0000000000c1', 'Tipo', 'Oculta', true, 1);

-- Búsqueda sin acentos: una categoría y un producto con acentos y ñ
insert into public.products (id, slug, name, brand, category_id, price, is_published, is_active)
values ('00000000-0000-0000-0000-0000000000d1', 'pgtap-acentos', 'Cuaderno Ñandú', 'Éxito', '00000000-0000-0000-0000-0000000000a1', 1000, true, true);

-- ---------------------------------------------------------------------------
-- Lecturas como anon (sujetas a RLS)
-- ---------------------------------------------------------------------------
set local role anon;

select is(
  (select count(*) from public.categories where slug like 'pgtap-%'),
  1::bigint,
  'anon solo ve la categoría activa'
);

select is(
  (select count(*) from public.products where slug like 'pgtap-%'),
  8::bigint,
  'anon ve los 8 productos visibles de la prueba (7 de casos + 1 con acentos)'
);

select is(
  (select count(*) from public.products where slug in ('pgtap-no-publicado', 'pgtap-inactivo', 'pgtap-cat-inactiva-prod')),
  0::bigint,
  'anon no ve productos no publicados, inactivos ni de categorías inactivas'
);

select is(
  (select count(*) from public.product_variants where product_id = '00000000-0000-0000-0000-0000000000c1'),
  0::bigint,
  'anon no ve las variantes de un producto no publicado'
);

select is(
  (select count(*) from public.product_variants where product_id = '00000000-0000-0000-0000-0000000000b6'),
  2::bigint,
  'anon ve las variantes de un producto visible'
);

select is(
  (select count(*) from public.catalog_products where slug like 'pgtap-%'),
  8::bigint,
  'la vista catalog_products respeta la RLS: solo los 8 productos visibles'
);

select is(
  (select count(*) from public.catalog_products where slug in ('pgtap-no-publicado', 'pgtap-inactivo', 'pgtap-cat-inactiva-prod')),
  0::bigint,
  'la vista no expone productos ocultos'
);

select is(
  (select count(*) from public.settings),
  1::bigint,
  'anon lee la configuración pública'
);

-- is_offer / effective_price
select is(
  (select is_offer from public.catalog_products where slug = 'pgtap-sin-promo'),
  false, 'sin precio promocional: no es oferta'
);
select is(
  (select is_offer from public.catalog_products where slug = 'pgtap-promo-menor'),
  true, 'promo menor que el precio: es oferta'
);
select is(
  (select effective_price from public.catalog_products where slug = 'pgtap-promo-menor'),
  800.00::numeric, 'en oferta, el precio efectivo es el promocional'
);
select is(
  (select is_offer from public.catalog_products where slug = 'pgtap-promo-igual'),
  false, 'promo igual al precio: no es oferta'
);
select is(
  (select is_offer or effective_price <> 1000 from public.catalog_products where slug = 'pgtap-promo-mayor'),
  false, 'promo mayor que el precio: no es oferta y el precio efectivo es el de venta'
);

-- is_available
select is(
  (select is_available from public.catalog_products where slug = 'pgtap-no-disponible'),
  false, 'sin variantes y no disponible: no disponible'
);
select is(
  (select is_available from public.catalog_products where slug = 'pgtap-var-mixtas'),
  true, 'con variantes: disponible si alguna variante lo está (aunque el producto diga false)'
);
select is(
  (select is_available from public.catalog_products where slug = 'pgtap-var-todas-no'),
  false, 'con variantes: no disponible si ninguna lo está (aunque el producto diga true)'
);

-- Búsqueda sin acentos sobre search_text
select is(
  (select count(*) from public.catalog_products where search_text like '%nandu%' and search_text like '%exito%'),
  1::bigint,
  'search_text no tiene acentos ni ñ (Ñandú / Éxito se encuentran como nandu / exito)'
);

-- ---------------------------------------------------------------------------
-- Escrituras como anon: todas denegadas
-- ---------------------------------------------------------------------------
select throws_ok(
  $$insert into public.categories (slug, name) values ('pgtap-intruso', 'Intruso')$$,
  '42501', null, 'anon no puede insertar categorías'
);
select throws_ok(
  $$update public.products set price = 1 where slug = 'pgtap-sin-promo'$$,
  '42501', null, 'anon no puede modificar productos'
);
select throws_ok(
  $$delete from public.product_variants where product_id = '00000000-0000-0000-0000-0000000000b6'$$,
  '42501', null, 'anon no puede borrar variantes'
);
select throws_ok(
  $$update public.settings set hero_title = 'hackeado' where id = 1$$,
  '42501', null, 'anon no puede modificar la configuración'
);

reset role;

-- ---------------------------------------------------------------------------
-- Precios mayores que cero (RF-34, D-07; migración 20261204120100)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$update public.products set price = 0 where slug = 'pgtap-sin-promo'$$,
  '23514', null, 'products rechaza un precio igual a cero'
);
select throws_ok(
  $$update public.products set promo_price = 0 where slug = 'pgtap-sin-promo'$$,
  '23514', null, 'products rechaza un precio promocional igual a cero'
);
select lives_ok(
  $$update public.products set promo_price = null where slug = 'pgtap-promo-menor'$$,
  'products acepta un precio promocional nulo'
);
select lives_ok(
  $$update public.products set price = 1500, promo_price = 0.01 where slug = 'pgtap-promo-igual'$$,
  'products acepta precios positivos (el mínimo es un centavo)'
);

select * from finish();

rollback;
