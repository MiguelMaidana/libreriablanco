-- Prueba pgTAP de la compra como invitado (feature carrito-checkout). Autocontenida: inserta sus propios datos dentro
-- de la transacción y hace rollback. Corre con `pnpm supabase:test`.
-- Cubre CA-06, CA-08, CA-09 y CA-15 (la concurrencia real de CA-08 la cubre el e2e pedidos.spec.ts).
begin;

select plan(49);

-- ---------------------------------------------------------------------------
-- Estructura y seguridad (CA-15)
-- ---------------------------------------------------------------------------
select ok(
  (select bool_and(c.relrowsecurity)
   from pg_class c
   where c.oid in ('public.customers'::regclass, 'public.orders'::regclass,
                   'public.order_items'::regclass, 'public.withdrawal_requests'::regclass)),
  'RLS está habilitado en customers, orders, order_items y withdrawal_requests'
);

select is(
  (select count(*) from pg_policies
   where schemaname = 'public' and tablename in ('customers', 'orders', 'order_items', 'withdrawal_requests')),
  0::bigint,
  'las 4 tablas nuevas no tienen ninguna política (el público no tiene acceso de ningún tipo)'
);

select is(
  (select count(*)
   from (values ('customers'), ('orders'), ('order_items'), ('withdrawal_requests')) as t(nombre)
   cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) as p(privilegio)
   cross join (values ('anon'), ('authenticated')) as r(rol)
   where has_table_privilege(r.rol, 'public.' || t.nombre, p.privilegio)),
  0::bigint,
  'anon y authenticated no tienen ningún privilegio (SELECT incluido) sobre las 4 tablas nuevas'
);

select is(
  (select count(*)
   from (values ('USAGE'), ('SELECT'), ('UPDATE')) as p(privilegio)
   cross join (values ('anon'), ('authenticated')) as r(rol)
   where has_sequence_privilege(r.rol, 'public.order_number_seq', p.privilegio)),
  0::bigint,
  'anon y authenticated no tienen privilegios sobre la secuencia del número de pedido'
);

select ok(
  not has_function_privilege('anon', 'public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric)', 'EXECUTE'),
  'anon y authenticated no pueden ejecutar create_order'
);

select ok(
  has_function_privilege('service_role', 'public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric)', 'EXECUTE'),
  'service_role puede ejecutar create_order'
);

select ok(
  (select not prosecdef and proconfig is not null
   from pg_proc where oid = 'public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric)'::regprocedure),
  'create_order es security invoker y fija el search_path'
);

select is(
  (select count(*)
   from (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) as p(privilegio)
   cross join (values ('anon'), ('authenticated')) as r(rol)
   where has_table_privilege(r.rol, 'public.settings', p.privilegio)),
  0::bigint,
  'settings sigue sin escritura para anon y authenticated'
);

select ok(
  has_table_privilege('anon', 'public.settings', 'SELECT'),
  'settings sigue siendo legible para anon (las columnas nuevas también)'
);

-- ---------------------------------------------------------------------------
-- Secuencia y columnas nuevas de settings (CA-09, CA-12)
-- ---------------------------------------------------------------------------
select is(
  (select start_value from pg_sequences where schemaname = 'public' and sequencename = 'order_number_seq'),
  1001::bigint,
  'order_number_seq empieza en 1001 (el primer pedido es LB-1001)'
);

select is(
  (select whatsapp_proof_template from public.settings where id = 1),
  'Hola, hice el pedido {pedido} por {total}. Te envío el comprobante de la transferencia.',
  'la plantilla de comprobante tiene el valor por defecto'
);

select is(
  (select whatsapp_shipping_template from public.settings where id = 1),
  'Hola, quisiera consultar si pueden enviar mi compra.',
  'la plantilla de consulta de envío tiene el valor por defecto'
);

select is(
  (select pickup_text from public.settings where id = 1),
  'Retirás en el local una vez confirmada la transferencia. Te avisamos por WhatsApp cuándo podés acercarte.',
  'el texto de retiro tiene el valor por defecto'
);

select throws_ok(
  $$update public.settings set transfer_cbu = '12345' where id = 1$$,
  '23514', null, 'settings rechaza un CBU que no tiene 22 dígitos'
);

select lives_ok(
  $$update public.settings set transfer_cbu = '0000003100012345678901' where id = 1$$,
  'settings acepta un CBU/CVU de 22 dígitos'
);

select throws_ok(
  $$update public.settings set pickup_text = '   ' where id = 1$$,
  '23514', null, 'settings rechaza un texto de retiro vacío'
);

-- ---------------------------------------------------------------------------
-- Datos propios de la prueba (como postgres)
-- ---------------------------------------------------------------------------
insert into public.categories (id, slug, name, is_active)
values ('00000000-0000-0000-0000-0000000000e0', 'pgtap-pedidos-cat', 'Categoría pgTAP pedidos', true);

insert into public.products (id, slug, name, sku, category_id, price, is_published, is_active, is_available) values
  ('00000000-0000-0000-0000-0000000000e1', 'pgtap-pedidos-p1', 'Producto uno', 'SKU-1', '00000000-0000-0000-0000-0000000000e0', 1000, true, true, true),
  ('00000000-0000-0000-0000-0000000000e2', 'pgtap-pedidos-p2', 'Producto dos', 'SKU-2', '00000000-0000-0000-0000-0000000000e0', 800.50, true, true, true);

insert into public.product_variants (id, product_id, attribute_name, value, is_available, sort_order)
values ('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000e2', 'Tipo', 'Rayado', true, 1);

-- Primera compra: un ítem sin variante (2 x 1000) y uno con variante (1 x 800,50) = 2800,50.
create temp table pedido_1 as
select * from public.create_order(
  '10000000-0000-0000-0000-000000000001',
  '{"first_name":"Ana","last_name":"Pérez","email":"ana@pgtap.example","phone":"1155550001"}'::jsonb,
  '{"document_type":"CUIT","document_number":"20123456789","tax_condition":"MONOTRIBUTISTA","business_name":"Ana SRL"}'::jsonb,
  '[{"product_id":"00000000-0000-0000-0000-0000000000e1","variant_id":null,"product_name":"Producto uno","sku":"SKU-1","variant_attribute":null,"variant_value":null,"unit_price":1000,"quantity":2},
    {"product_id":"00000000-0000-0000-0000-0000000000e2","variant_id":"00000000-0000-0000-0000-0000000000e3","product_name":"Producto dos","sku":"SKU-2","variant_attribute":"Tipo","variant_value":"Rayado","unit_price":800.50,"quantity":1}]'::jsonb,
  2800.50,
  2800.50
);

-- Reintento con la misma clave de solicitud (doble clic): no debe duplicar nada.
create temp table pedido_1_reintento as
select * from public.create_order(
  '10000000-0000-0000-0000-000000000001',
  '{"first_name":"Ana","last_name":"Pérez","email":"ana@pgtap.example","phone":"1155550001"}'::jsonb,
  null,
  '[{"product_id":"00000000-0000-0000-0000-0000000000e1","variant_id":null,"product_name":"Producto uno","sku":"SKU-1","variant_attribute":null,"variant_value":null,"unit_price":1000,"quantity":2}]'::jsonb,
  2000,
  2000
);

-- Segunda compra: mismo email, otro teléfono y sin datos fiscales.
create temp table pedido_2 as
select * from public.create_order(
  '10000000-0000-0000-0000-000000000002',
  '{"first_name":"Ana María","last_name":"Pérez","email":"ana@pgtap.example","phone":"1155559999"}'::jsonb,
  null,
  '[{"product_id":"00000000-0000-0000-0000-0000000000e1","variant_id":null,"product_name":"Producto uno","sku":"SKU-1","variant_attribute":null,"variant_value":null,"unit_price":1000,"quantity":1}]'::jsonb,
  1000,
  1000
);

-- ---------------------------------------------------------------------------
-- CA-06: create_order crea cliente, pedido e ítems
-- ---------------------------------------------------------------------------
select matches(
  (select order_number from pedido_1),
  '^LB-[0-9]+$',
  'el número de pedido tiene el formato LB-<n>'
);

select is((select ya_existia from pedido_1), false, 'la primera llamada crea el pedido (ya_existia = false)');
select is((select total from pedido_1), 2800.50::numeric, 'la función devuelve el total del pedido');

select is(
  (select count(*) from public.orders where client_request_id = '10000000-0000-0000-0000-000000000001'),
  1::bigint,
  'dos llamadas con la misma clave de solicitud dejan una sola fila en orders'
);

select is(
  (select count(*) from public.order_items oi join public.orders o on o.id = oi.order_id
   where o.client_request_id = '10000000-0000-0000-0000-000000000001'),
  2::bigint,
  'el reintento no duplica los ítems (un solo juego de 2 ítems)'
);

select is((select ya_existia from pedido_1_reintento), true, 'la segunda llamada con la misma clave devuelve ya_existia = true');

select is(
  (select order_number || '|' || public_token::text from pedido_1_reintento),
  (select order_number || '|' || public_token::text from pedido_1),
  'la segunda llamada con la misma clave devuelve el mismo order_number y public_token'
);

select results_eq(
  $$select status, payment_method, payment_confirmed_at is null, subtotal, total
    from public.orders where client_request_id = '10000000-0000-0000-0000-000000000001'$$,
  $$values ('NEW'::text, 'BANK_TRANSFER'::text, true, 2800.50::numeric, 2800.50::numeric)$$,
  'el pedido queda NEW, BANK_TRANSFER, sin pago confirmado y con subtotal = total'
);

select results_eq(
  $$select contact_first_name, contact_email, billing_document_type, billing_document_number, billing_tax_condition, billing_business_name
    from public.orders where client_request_id = '10000000-0000-0000-0000-000000000001'$$,
  $$values ('Ana'::text, 'ana@pgtap.example'::text, 'CUIT'::text, '20123456789'::text, 'MONOTRIBUTISTA'::text, 'Ana SRL'::text)$$,
  'el pedido guarda la copia de los datos de contacto y fiscales'
);

select results_eq(
  $$select oi.product_name_snapshot, oi.sku_snapshot, oi.variant_attribute_snapshot, oi.variant_value_snapshot,
           oi.unit_price, oi.quantity, oi.subtotal, oi.unit_cost_snapshot is null
    from public.order_items oi join public.orders o on o.id = oi.order_id
    where o.client_request_id = '10000000-0000-0000-0000-000000000001'
    order by oi.product_name_snapshot$$,
  $$values
    ('Producto dos'::text, 'SKU-2'::text, 'Tipo'::text, 'Rayado'::text, 800.50::numeric, 1, 800.50::numeric, true),
    ('Producto uno'::text, 'SKU-1'::text, null::text, null::text, 1000::numeric, 2, 2000::numeric, true)$$,
  'los ítems guardan snapshot de nombre, SKU, variante, precio, cantidad y subtotal; el costo queda nulo'
);

select results_eq(
  $$select first_name, phone, document_type, auth_user_id is null
    from public.customers where email = 'ana@pgtap.example'$$,
  $$values ('Ana'::text, '1155550001'::text, 'CUIT'::text, true)$$,
  'el cliente se crea con los datos de la primera compra y sin usuario de Auth'
);

-- ---------------------------------------------------------------------------
-- CA-08: cliente por email; CA-09: números distintos
-- ---------------------------------------------------------------------------
select is(
  (select count(*) from public.customers where email = 'ana@pgtap.example'),
  1::bigint,
  'dos pedidos con el mismo email dejan un solo cliente'
);

select is(
  (select phone from public.customers where email = 'ana@pgtap.example'),
  '1155550001',
  'la segunda compra no modifica los datos del cliente existente'
);

select results_eq(
  $$select contact_first_name, contact_phone, billing_document_type is null
    from public.orders where client_request_id = '10000000-0000-0000-0000-000000000002'$$,
  $$values ('Ana María'::text, '1155559999'::text, true)$$,
  'el segundo pedido guarda la copia de lo ingresado en esa compra'
);

select is(
  (select count(distinct customer_id) from public.orders
   where client_request_id in ('10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002')),
  1::bigint,
  'los dos pedidos se asocian al mismo cliente'
);

select isnt(
  (select order_number from pedido_1),
  (select order_number from pedido_2),
  'dos pedidos reciben números distintos'
);

-- ---------------------------------------------------------------------------
-- Rechazos de create_order
-- ---------------------------------------------------------------------------
select throws_ok(
  $$select * from public.create_order(
      '10000000-0000-0000-0000-000000000003',
      '{"first_name":"Luis","last_name":"Gómez","email":"luis@pgtap.example","phone":"1155550003"}'::jsonb,
      null,
      '[{"product_id":"00000000-0000-0000-0000-0000000000e1","variant_id":null,"product_name":"Producto uno","sku":"SKU-1","variant_attribute":null,"variant_value":null,"unit_price":1000,"quantity":1}]'::jsonb,
      1000,
      1500)$$,
  '23514', null, 'create_order rechaza un total incoherente con los ítems'
);

select is(
  (select count(*) from public.orders where client_request_id = '10000000-0000-0000-0000-000000000003')
  + (select count(*) from public.customers where email = 'luis@pgtap.example'),
  0::bigint,
  'un rechazo no deja pedido ni cliente (todo es atómico)'
);

select throws_ok(
  $$select * from public.create_order(
      '10000000-0000-0000-0000-000000000004',
      '{"first_name":"Luis","last_name":"Gómez","email":"luis@pgtap.example","phone":"1155550003"}'::jsonb,
      null,
      '[{"product_id":"00000000-0000-0000-0000-0000000000e1","variant_id":null,"product_name":"Producto uno","sku":"SKU-1","variant_attribute":null,"variant_value":null,"unit_price":1000,"quantity":100}]'::jsonb,
      100000,
      100000)$$,
  '23514', null, 'create_order rechaza una cantidad mayor que 99'
);

select throws_ok(
  $$select * from public.create_order(
      '10000000-0000-0000-0000-000000000005',
      '{"first_name":"Luis","last_name":"Gómez","email":"luis@pgtap.example","phone":"1155550003"}'::jsonb,
      null,
      '[{"product_id":"00000000-0000-0000-0000-0000000000e1","variant_id":null,"product_name":"Producto uno","sku":"SKU-1","variant_attribute":null,"variant_value":null,"unit_price":1000,"quantity":0}]'::jsonb,
      0,
      0)$$,
  '23514', null, 'create_order rechaza una cantidad igual a 0'
);

select throws_ok(
  $$select * from public.create_order(
      null,
      '{"first_name":"Luis","last_name":"Gómez","email":"luis@pgtap.example","phone":"1155550003"}'::jsonb,
      null,
      '[{"product_id":"00000000-0000-0000-0000-0000000000e1","variant_id":null,"product_name":"Producto uno","sku":"SKU-1","variant_attribute":null,"variant_value":null,"unit_price":1000,"quantity":1}]'::jsonb,
      1000,
      1000)$$,
  '22004', null, 'create_order rechaza un client_request_id nulo'
);

select throws_ok(
  $$select * from public.create_order(
      '10000000-0000-0000-0000-000000000006',
      '{"first_name":"Luis","last_name":"Gómez","email":"luis@pgtap.example","phone":"1155550003"}'::jsonb,
      null,
      '[]'::jsonb,
      0,
      0)$$,
  '22023', null, 'create_order rechaza una lista de ítems vacía'
);

select throws_ok(
  $$select * from public.create_order(
      '10000000-0000-0000-0000-000000000007',
      '{"first_name":"Luis","last_name":"Gómez","email":"LUIS@PGTAP.EXAMPLE","phone":"1155550003"}'::jsonb,
      null,
      '[{"product_id":"00000000-0000-0000-0000-0000000000e1","variant_id":null,"product_name":"Producto uno","sku":"SKU-1","variant_attribute":null,"variant_value":null,"unit_price":1000,"quantity":1}]'::jsonb,
      1000,
      1000)$$,
  '23514', null, 'la base rechaza un email sin normalizar (el servidor lo normaliza antes)'
);

-- ---------------------------------------------------------------------------
-- Restricciones de las tablas
-- ---------------------------------------------------------------------------
select throws_ok(
  $$insert into public.customers (first_name, last_name, email, phone, document_type, document_number)
    values ('Ana', 'Pérez', 'dni@pgtap.example', '1155550000', 'DNI', '123456')$$,
  '23514', null, 'customers rechaza un DNI de 6 dígitos'
);

select throws_ok(
  $$insert into public.withdrawal_requests (confirmation_code, order_number_entered, email)
    values ('ARR-0OIL1111', 'LB-1', 'a@pgtap.example')$$,
  '23514', null, 'withdrawal_requests rechaza un código con caracteres ambiguos'
);

-- ---------------------------------------------------------------------------
-- CA-15: anon y authenticated no leen ni escriben; service_role sí puede comprar
-- ---------------------------------------------------------------------------
set local role anon;

select throws_ok($$select count(*) from public.customers$$, '42501', null, 'anon no puede leer customers');
select throws_ok($$select count(*) from public.orders$$, '42501', null, 'anon no puede leer orders');
select throws_ok($$select count(*) from public.order_items$$, '42501', null, 'anon no puede leer order_items');
select throws_ok($$select count(*) from public.withdrawal_requests$$, '42501', null, 'anon no puede leer withdrawal_requests');
select throws_ok(
  $$insert into public.withdrawal_requests (confirmation_code, order_number_entered, email)
    values ('ARR-ABCDEFGH', 'LB-1', 'a@pgtap.example')$$,
  '42501', null, 'anon no puede insertar solicitudes de arrepentimiento'
);
select throws_ok(
  $$select * from public.create_order(
      '10000000-0000-0000-0000-000000000008',
      '{"first_name":"Luis","last_name":"Gómez","email":"luis@pgtap.example","phone":"1155550003"}'::jsonb,
      null,
      '[{"product_id":"00000000-0000-0000-0000-0000000000e1","variant_id":null,"product_name":"Producto uno","sku":"SKU-1","variant_attribute":null,"variant_value":null,"unit_price":1000,"quantity":1}]'::jsonb,
      1000,
      1000)$$,
  '42501', null, 'anon no puede ejecutar create_order'
);

reset role;
set local role authenticated;

select throws_ok($$select count(*) from public.orders$$, '42501', null, 'authenticated no puede leer orders');

reset role;
set local role service_role;

select lives_ok(
  $$select * from public.create_order(
      '10000000-0000-0000-0000-000000000009',
      '{"first_name":"Luis","last_name":"Gómez","email":"luis@pgtap.example","phone":"1155550003"}'::jsonb,
      null,
      '[{"product_id":"00000000-0000-0000-0000-0000000000e1","variant_id":null,"product_name":"Producto uno","sku":"SKU-1","variant_attribute":null,"variant_value":null,"unit_price":1000,"quantity":1}]'::jsonb,
      1000,
      1000)$$,
  'service_role puede ejecutar create_order (usa la secuencia y escribe las tablas)'
);

reset role;

select * from finish();

rollback;
