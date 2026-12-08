-- Prueba pgTAP de la feature admin-catalogo: create_order completa unit_cost_snapshot y vat_rate_snapshot
-- (migración 20261205120200). Autocontenida: hace rollback. Corre con `pnpm exec supabase test db`.
begin;

select plan(15);

insert into public.categories (id, slug, name, sort_order) values
  ('cccccccc-0000-0000-0000-0000000000f1', 'pgtap-snap-cat', 'PgTap Snapshots', 950);

insert into public.products (id, slug, name, category_id, price, is_published, vat_rate) values
  ('dddddddd-0000-0000-0000-0000000000f1', 'pgtap-snap-21', 'Con costo y 21', 'cccccccc-0000-0000-0000-0000000000f1', 1500, true, 21),
  ('dddddddd-0000-0000-0000-0000000000f2', 'pgtap-snap-105', 'Sin costo y 10,5', 'cccccccc-0000-0000-0000-0000000000f1', 200, true, 10.5),
  ('dddddddd-0000-0000-0000-0000000000f3', 'pgtap-snap-0', 'Exento', 'cccccccc-0000-0000-0000-0000000000f1', 300, true, 0);
insert into public.product_costs (product_id, cost) values ('dddddddd-0000-0000-0000-0000000000f1', 1000);

-- La firma no cambió y sigue ejecutable solo por service_role
select has_function(
  'public', 'create_order', array['uuid', 'jsonb', 'jsonb', 'jsonb', 'numeric', 'numeric'],
  'create_order conserva su firma (uuid, jsonb, jsonb, jsonb, numeric, numeric)'
);
select is(
  (select count(*) from pg_proc f join pg_namespace n on n.oid = f.pronamespace where n.nspname = 'public' and f.proname = 'create_order'),
  2::bigint, 'hay exactamente dos create_order: firmas aprobadas de transferencia y Mercado Pago'
);
select ok(
  has_function_privilege('service_role', 'public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric)', 'EXECUTE')
    and not has_function_privilege('public', 'public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric)', 'EXECUTE'),
  'create_order de transferencia la ejecuta solo service_role'
);
select ok(
  to_regprocedure('public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric, text)') is not null
    and has_function_privilege('service_role', 'public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric, text)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric, text)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric, text)', 'EXECUTE')
    and not has_function_privilege('public', 'public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric, text)', 'EXECUTE'),
  'la firma nueva de Mercado Pago existe y la ejecuta solo service_role'
);

select lives_ok(
  $$select * from public.create_order(
    'eeeeeeee-0000-0000-0000-0000000000b1',
    '{"first_name": "Ana", "last_name": "Prueba", "email": "pgtap-snap@example.com", "phone": "1155550000"}'::jsonb,
    null,
    '[{"product_id": "dddddddd-0000-0000-0000-0000000000f1", "product_name": "Con costo y 21", "sku": null, "unit_price": 1500, "quantity": 2},
      {"product_id": "dddddddd-0000-0000-0000-0000000000f2", "product_name": "Sin costo y 10,5", "unit_price": 200, "quantity": 1},
      {"product_id": "dddddddd-0000-0000-0000-0000000000f3", "product_name": "Exento", "unit_price": 300, "quantity": 1},
      {"product_id": null, "product_name": "Producto ya borrado", "unit_price": 100, "quantity": 1}]'::jsonb,
    3600, 3600)$$,
  'create_order crea el pedido con cuatro ítems'
);

select is(
  (select unit_cost_snapshot from public.order_items where product_name_snapshot = 'Con costo y 21'),
  1000.00::numeric, 'unit_cost_snapshot guarda el costo vigente del producto'
);
select is(
  (select unit_cost_snapshot from public.order_items where product_name_snapshot = 'Sin costo y 10,5'),
  null::numeric, 'unit_cost_snapshot es nulo si el producto no tiene costo'
);
select is(
  (select unit_cost_snapshot from public.order_items where product_name_snapshot = 'Producto ya borrado'),
  null::numeric, 'unit_cost_snapshot es nulo si el ítem no trae producto'
);
select is(
  (select array_agg(vat_rate_snapshot order by unit_price desc) from public.order_items
   where product_name_snapshot in ('Con costo y 21', 'Sin costo y 10,5', 'Exento')),
  array[21.00, 0.00, 10.50]::numeric[],
  'vat_rate_snapshot guarda la alícuota vigente (21, 10,5 y 0)'
);
select is(
  (select vat_rate_snapshot from public.order_items where product_name_snapshot = 'Producto ya borrado'),
  null::numeric, 'vat_rate_snapshot es nulo si el ítem no trae producto'
);

-- Los snapshots no cambian si luego se edita el producto
update public.products set vat_rate = 10.5 where id = 'dddddddd-0000-0000-0000-0000000000f1';
update public.product_costs set cost = 1200 where product_id = 'dddddddd-0000-0000-0000-0000000000f1';
select is(
  (select vat_rate_snapshot from public.order_items where product_name_snapshot = 'Con costo y 21'),
  21.00::numeric, 'vat_rate_snapshot no cambia si luego se edita la alícuota del producto'
);
select is(
  (select unit_cost_snapshot from public.order_items where product_name_snapshot = 'Con costo y 21'),
  1000.00::numeric, 'unit_cost_snapshot no cambia si luego se edita el costo'
);

-- Reintento idempotente: entrega el mismo pedido y no duplica ítems
select is(
  (select ya_existia from public.create_order(
    'eeeeeeee-0000-0000-0000-0000000000b1',
    '{"first_name": "Ana", "last_name": "Prueba", "email": "pgtap-snap@example.com", "phone": "1155550000"}'::jsonb,
    null,
    '[{"product_id": "dddddddd-0000-0000-0000-0000000000f1", "product_name": "Con costo y 21", "unit_price": 1500, "quantity": 2}]'::jsonb,
    3000, 3000)),
  true, 'el reintento idempotente sigue devolviendo el pedido existente'
);
select is(
  (select count(*) from public.order_items oi join public.orders o on o.id = oi.order_id
   where o.client_request_id = 'eeeeeeee-0000-0000-0000-0000000000b1'),
  4::bigint, 'el reintento no duplica los ítems'
);

-- Un pedido nuevo toma la alícuota y el costo actuales
select lives_ok(
  $$select * from public.create_order(
    'eeeeeeee-0000-0000-0000-0000000000b2',
    '{"first_name": "Ana", "last_name": "Prueba", "email": "pgtap-snap@example.com", "phone": "1155550000"}'::jsonb,
    null,
    '[{"product_id": "dddddddd-0000-0000-0000-0000000000f1", "product_name": "Con costo y 21 (nuevo)", "unit_price": 1500, "quantity": 1}]'::jsonb,
    1500, 1500)$$,
  'un pedido posterior se crea con los valores actuales'
);

select * from finish();
rollback;
