-- Prueba pgTAP de QA de la feature carrito-checkout: restricciones de las tablas de compra, historial independiente del
-- catálogo y comportamiento de create_order que `pedidos.test.sql` no cubre. Autocontenida: datos propios dentro de la
-- transacción y rollback. Corre con `pnpm supabase:test`.
begin;

select plan(43);

-- ---------------------------------------------------------------------------
-- Datos propios de la prueba (como postgres)
-- ---------------------------------------------------------------------------
insert into public.categories (id, slug, name, is_active)
values ('00000000-0000-0000-0000-0000000000f0', 'pgtap-restr-cat', 'Categoría pgTAP restricciones', true);

insert into public.products (id, slug, name, sku, category_id, price, is_published, is_active, is_available)
values ('00000000-0000-0000-0000-0000000000f1', 'pgtap-restr-p1', 'Producto restricciones', 'SKU-R1',
        '00000000-0000-0000-0000-0000000000f0', 1000, true, true, true);

insert into public.product_variants (id, product_id, attribute_name, value, is_available, sort_order)
values ('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000f1', 'Tipo', 'Liso', true, 1);

-- Estado de la secuencia antes del primer pedido de esta prueba (este archivo corre antes que pedidos.test.sql).
create temp table seq_antes as select is_called from public.order_number_seq;

-- Pedido A: un ítem con variante (se usa para el historial y para las restricciones de order_items).
create temp table ped_a as
select * from public.create_order(
  '20000000-0000-0000-0000-000000000001',
  '{"first_name":"Rita","last_name":"Gil","email":"rita@pgtap.example","phone":"1155550010"}'::jsonb,
  null,
  '[{"product_id":"00000000-0000-0000-0000-0000000000f1","variant_id":"00000000-0000-0000-0000-0000000000f3","product_name":"Producto restricciones","sku":"SKU-R1","variant_attribute":"Tipo","variant_value":"Liso","unit_price":1000,"quantity":1}]'::jsonb,
  1000,
  1000
);

-- Pedido D: se borra para probar el borrado en cascada de sus ítems.
create temp table ped_d as
select * from public.create_order(
  '20000000-0000-0000-0000-000000000004',
  '{"first_name":"Dora","last_name":"Paz","email":"dora@pgtap.example","phone":"1155550011"}'::jsonb,
  null,
  '[{"product_id":"00000000-0000-0000-0000-0000000000f1","variant_id":null,"product_name":"Producto restricciones","sku":"SKU-R1","variant_attribute":null,"variant_value":null,"unit_price":1000,"quantity":2}]'::jsonb,
  2000,
  2000
);

-- Pedidos B1 y B2: mismo email; la segunda compra trae datos fiscales y no debe modificar al cliente (decisión 4B).
create temp table ped_b1 as
select * from public.create_order(
  '20000000-0000-0000-0000-000000000011',
  '{"first_name":"Bea","last_name":"Luna","email":"bea@pgtap.example","phone":"1155550020"}'::jsonb,
  null,
  '[{"product_id":"00000000-0000-0000-0000-0000000000f1","variant_id":null,"product_name":"Producto restricciones","sku":"SKU-R1","variant_attribute":null,"variant_value":null,"unit_price":1000,"quantity":1}]'::jsonb,
  1000,
  1000
);

create temp table ped_b2 as
select * from public.create_order(
  '20000000-0000-0000-0000-000000000012',
  '{"first_name":"Beatriz","last_name":"Luna","email":"bea@pgtap.example","phone":"1155550021"}'::jsonb,
  '{"document_type":"CUIT","document_number":"30123456789","tax_condition":"RESPONSABLE_INSCRIPTO","business_name":"Luna SA"}'::jsonb,
  '[{"product_id":"00000000-0000-0000-0000-0000000000f1","variant_id":null,"product_name":"Producto restricciones","sku":"SKU-R1","variant_attribute":null,"variant_value":null,"unit_price":1000,"quantity":3}]'::jsonb,
  3000,
  3000
);

-- Pedido C: otro email (otro cliente).
create temp table ped_c as
select * from public.create_order(
  '20000000-0000-0000-0000-000000000013',
  '{"first_name":"Carlos","last_name":"Rey","email":"carlos@pgtap.example","phone":"1155550030"}'::jsonb,
  null,
  '[{"product_id":"00000000-0000-0000-0000-0000000000f1","variant_id":null,"product_name":"Producto restricciones","sku":"SKU-R1","variant_attribute":null,"variant_value":null,"unit_price":1000,"quantity":1}]'::jsonb,
  1000,
  1000
);

-- ---------------------------------------------------------------------------
-- A. El historial no depende del catálogo (AGENTS.md: no borrar historial al editar productos)
-- ---------------------------------------------------------------------------
delete from public.products where id = '00000000-0000-0000-0000-0000000000f1';

select is(
  (select count(*) from public.order_items oi join public.orders o on o.id = oi.order_id
   where o.client_request_id = '20000000-0000-0000-0000-000000000001'),
  1::bigint,
  'borrar el producto no borra el ítem del pedido'
);

select is(
  (select oi.product_id is null from public.order_items oi join public.orders o on o.id = oi.order_id
   where o.client_request_id = '20000000-0000-0000-0000-000000000001'),
  true,
  'el ítem queda con product_id nulo (on delete set null)'
);

select is(
  (select oi.variant_id is null from public.order_items oi join public.orders o on o.id = oi.order_id
   where o.client_request_id = '20000000-0000-0000-0000-000000000001'),
  true,
  'el ítem queda con variant_id nulo cuando la variante se borra junto con el producto'
);

select results_eq(
  $$select oi.product_name_snapshot, oi.sku_snapshot, oi.variant_attribute_snapshot, oi.variant_value_snapshot, oi.unit_price
    from public.order_items oi join public.orders o on o.id = oi.order_id
    where o.client_request_id = '20000000-0000-0000-0000-000000000001'$$,
  $$values ('Producto restricciones'::text, 'SKU-R1'::text, 'Tipo'::text, 'Liso'::text, 1000::numeric)$$,
  'los snapshots de nombre, SKU, variante y precio sobreviven al borrado del producto'
);

-- ---------------------------------------------------------------------------
-- B. Borrado en cascada de ítems; el cliente no se borra con su pedido
-- ---------------------------------------------------------------------------
delete from public.orders where client_request_id = '20000000-0000-0000-0000-000000000004';

select is(
  (select count(*) from public.order_items oi
   where oi.order_id not in (select id from public.orders)),
  0::bigint,
  'borrar un pedido borra sus ítems (no quedan ítems huérfanos)'
);

select is(
  (select count(*) from public.customers where email = 'dora@pgtap.example'),
  1::bigint,
  'borrar un pedido no borra al cliente'
);

-- ---------------------------------------------------------------------------
-- C. Restricciones de orders
-- ---------------------------------------------------------------------------
insert into public.customers (id, first_name, last_name, email, phone)
values ('20000000-0000-0000-0000-0000000000c1', 'Pia', 'Soto', 'pia@pgtap.example', '1155550040');

select throws_ok(
  $$insert into public.orders (client_request_id, customer_id, status, subtotal, total, contact_first_name, contact_last_name, contact_email, contact_phone)
    values ('20000000-0000-0000-0000-000000000101', '20000000-0000-0000-0000-0000000000c1', 'ENVIADO', 10, 10, 'Pia', 'Soto', 'pia@pgtap.example', '1155550040')$$,
  '23514', null, 'orders rechaza un estado fuera de NEW, COMPLETED y CANCELLED'
);

select throws_ok(
  $$insert into public.orders (client_request_id, customer_id, payment_method, subtotal, total, contact_first_name, contact_last_name, contact_email, contact_phone)
    values ('20000000-0000-0000-0000-000000000102', '20000000-0000-0000-0000-0000000000c1', 'MERCADO_PAGO', 10, 10, 'Pia', 'Soto', 'pia@pgtap.example', '1155550040')$$,
  '23514', null, 'orders rechaza un método de pago distinto de BANK_TRANSFER (Mercado Pago es otra feature)'
);

select throws_ok(
  $$insert into public.orders (client_request_id, customer_id, subtotal, total, contact_first_name, contact_last_name, contact_email, contact_phone)
    values ('20000000-0000-0000-0000-000000000103', '20000000-0000-0000-0000-0000000000c1', 10, 20, 'Pia', 'Soto', 'pia@pgtap.example', '1155550040')$$,
  '23514', null, 'orders rechaza un total distinto del subtotal (no hay envío ni descuentos)'
);

select throws_ok(
  $$insert into public.orders (client_request_id, customer_id, order_number, subtotal, total, contact_first_name, contact_last_name, contact_email, contact_phone)
    values ('20000000-0000-0000-0000-000000000104', '20000000-0000-0000-0000-0000000000c1', 'PED-1', 10, 10, 'Pia', 'Soto', 'pia@pgtap.example', '1155550040')$$,
  '23514', null, 'orders rechaza un número de pedido que no tiene el formato LB-<n>'
);

select throws_ok(
  $$insert into public.orders (client_request_id, customer_id, subtotal, total, contact_first_name, contact_last_name, contact_email, contact_phone)
    values ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-0000000000c1', 10, 10, 'Pia', 'Soto', 'pia@pgtap.example', '1155550040')$$,
  '23505', null, 'orders rechaza una clave de solicitud repetida (idempotencia garantizada por la base)'
);

select throws_ok(
  $$insert into public.orders (client_request_id, customer_id, subtotal, total, contact_first_name, contact_last_name, contact_email, contact_phone)
    values ('20000000-0000-0000-0000-000000000105', '20000000-0000-0000-0000-0000000000c1', 10, 10, 'Pia', 'Soto', 'PIA@pgtap.example', '1155550040')$$,
  '23514', null, 'orders rechaza un email de contacto sin normalizar'
);

-- ---------------------------------------------------------------------------
-- D. Restricciones de customers
-- ---------------------------------------------------------------------------
select throws_ok(
  $$insert into public.customers (first_name, last_name, email, phone) values ('Otra', 'Pia', 'pia@pgtap.example', '1155550041')$$,
  '23505', null, 'customers rechaza un email repetido'
);

select throws_ok(
  $$insert into public.customers (first_name, last_name, email, phone, tax_condition)
    values ('Ana', 'Ruiz', 'cond@pgtap.example', '1155550042', 'MONOTRIBUTO')$$,
  '23514', null, 'customers rechaza una condición fiscal fuera de la lista cerrada'
);

select throws_ok(
  $$insert into public.customers (first_name, last_name, email, phone, document_type, document_number)
    values ('Ana', 'Ruiz', 'cuit@pgtap.example', '1155550043', 'CUIT', '2012345678')$$,
  '23514', null, 'customers rechaza un CUIT de 10 dígitos'
);

-- Tipo y número de documento van juntos (RF-33, R8): "tipo sin número" y "número sin tipo" se rechazan en customers y
-- en orders. Antes el CHECK evaluaba a NULL y los aceptaba; la migración 20261204120100 lo reescribe con coalesce.
-- Los pares válidos y los dos nulos siguen aceptándose (los pedidos A y B2 de esta prueba los usan).
select throws_ok(
  $$insert into public.customers (first_name, last_name, email, phone, document_type)
    values ('Ana', 'Ruiz', 'sin-numero@pgtap.example', '1155550044', 'DNI')$$,
  '23514', null, 'customers rechaza un tipo de documento sin número'
);

select throws_ok(
  $$insert into public.customers (first_name, last_name, email, phone, document_number)
    values ('Ana', 'Ruiz', 'sin-tipo@pgtap.example', '1155550046', '12345678')$$,
  '23514', null, 'customers rechaza un número de documento sin tipo'
);

select throws_ok(
  $$insert into public.orders (client_request_id, customer_id, subtotal, total, contact_first_name, contact_last_name, contact_email, contact_phone, billing_document_type)
    values ('20000000-0000-0000-0000-000000000106', '20000000-0000-0000-0000-0000000000c1', 10, 10, 'Pia', 'Soto', 'pia@pgtap.example', '1155550040', 'CUIT')$$,
  '23514', null, 'orders rechaza un tipo de documento de facturación sin número'
);

select throws_ok(
  $$insert into public.orders (client_request_id, customer_id, subtotal, total, contact_first_name, contact_last_name, contact_email, contact_phone, billing_document_number)
    values ('20000000-0000-0000-0000-000000000107', '20000000-0000-0000-0000-0000000000c1', 10, 10, 'Pia', 'Soto', 'pia@pgtap.example', '1155550040', '30123456789')$$,
  '23514', null, 'orders rechaza un número de documento de facturación sin tipo'
);

select throws_ok(
  $$insert into public.customers (first_name, last_name, email, phone, business_name)
    values ('Ana', 'Ruiz', 'razon@pgtap.example', '1155550045', '')$$,
  '23514', null, 'customers rechaza una razón social vacía (el servidor manda null cuando no hay)'
);

-- ---------------------------------------------------------------------------
-- E. Restricciones de order_items (sobre el pedido A, que sigue existiendo)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$insert into public.order_items (order_id, product_name_snapshot, unit_price, quantity, subtotal)
    values ((select id from public.orders where client_request_id = '20000000-0000-0000-0000-000000000001'), 'X', 10, 100, 1000)$$,
  '23514', null, 'order_items rechaza una cantidad mayor que 99'
);

select throws_ok(
  $$insert into public.order_items (order_id, product_name_snapshot, unit_price, quantity, subtotal)
    values ((select id from public.orders where client_request_id = '20000000-0000-0000-0000-000000000001'), 'X', -10, 1, -10)$$,
  '23514', null, 'order_items rechaza un precio unitario negativo'
);

select throws_ok(
  $$insert into public.order_items (order_id, product_name_snapshot, unit_price, quantity, subtotal)
    values ((select id from public.orders where client_request_id = '20000000-0000-0000-0000-000000000001'), 'X', 10, 3, 31)$$,
  '23514', null, 'order_items rechaza un subtotal distinto de precio por cantidad'
);

select throws_ok(
  $$insert into public.order_items (order_id, product_name_snapshot, unit_price, quantity, subtotal)
    values ((select id from public.orders where client_request_id = '20000000-0000-0000-0000-000000000001'), '', 10, 1, 10)$$,
  '23514', null, 'order_items rechaza un nombre de producto vacío en el snapshot'
);

-- ---------------------------------------------------------------------------
-- F. Restricciones de withdrawal_requests
-- ---------------------------------------------------------------------------
select lives_ok(
  $$insert into public.withdrawal_requests (confirmation_code, order_number_entered, email, reason)
    values ('ARR-ABCDEFGH', 'LB-99999', 'nadie@pgtap.example', 'Me arrepentí')$$,
  'withdrawal_requests acepta una solicitud con un pedido inexistente (no se vincula con orders)'
);

select throws_ok(
  $$insert into public.withdrawal_requests (confirmation_code, order_number_entered, email)
    values ('ARR-ABCDEFGH', 'LB-1', 'otro@pgtap.example')$$,
  '23505', null, 'withdrawal_requests rechaza un código de constancia repetido (el servidor reintenta con otro)'
);

select throws_ok(
  $$insert into public.withdrawal_requests (confirmation_code, order_number_entered, email)
    values ('arr-abcdefgh', 'LB-1', 'otro@pgtap.example')$$,
  '23514', null, 'withdrawal_requests rechaza un código en minúsculas'
);

select throws_ok(
  $$insert into public.withdrawal_requests (confirmation_code, order_number_entered, email, reason)
    values ('ARR-JKMNPQRS', 'LB-1', 'otro@pgtap.example', repeat('x', 1001))$$,
  '23514', null, 'withdrawal_requests rechaza un motivo de más de 1000 caracteres'
);

select throws_ok(
  $$insert into public.withdrawal_requests (confirmation_code, order_number_entered, email)
    values ('ARR-TUVWXYZ2', repeat('L', 31), 'otro@pgtap.example')$$,
  '23514', null, 'withdrawal_requests rechaza un número de pedido de más de 30 caracteres'
);

-- ---------------------------------------------------------------------------
-- G. create_order: entradas inválidas, cliente existente y numeración
-- ---------------------------------------------------------------------------
select throws_ok(
  $$select * from public.create_order(
      '20000000-0000-0000-0000-000000000201',
      '{"first_name":"Luz","last_name":"Mar","email":"luz@pgtap.example","phone":"1155550050"}'::jsonb,
      '[1,2]'::jsonb,
      '[{"product_id":null,"variant_id":null,"product_name":"X","sku":null,"variant_attribute":null,"variant_value":null,"unit_price":10,"quantity":1}]'::jsonb,
      10, 10)$$,
  '22023', null, 'create_order rechaza datos fiscales que no son un objeto'
);

select throws_ok(
  $$select * from public.create_order(
      '20000000-0000-0000-0000-000000000202',
      null,
      null,
      '[{"product_id":null,"variant_id":null,"product_name":"X","sku":null,"variant_attribute":null,"variant_value":null,"unit_price":10,"quantity":1}]'::jsonb,
      10, 10)$$,
  '22023', null, 'create_order rechaza datos de contacto nulos'
);

select throws_ok(
  $$select * from public.create_order(
      '20000000-0000-0000-0000-000000000203',
      '[]'::jsonb,
      null,
      '[{"product_id":null,"variant_id":null,"product_name":"X","sku":null,"variant_attribute":null,"variant_value":null,"unit_price":10,"quantity":1}]'::jsonb,
      10, 10)$$,
  '22023', null, 'create_order rechaza datos de contacto que no son un objeto'
);

select throws_ok(
  $$select * from public.create_order(
      '20000000-0000-0000-0000-000000000204',
      '{"first_name":"Luz","last_name":"Mar","email":"luz@pgtap.example","phone":"1155550050"}'::jsonb,
      null,
      '{"product_id":null}'::jsonb,
      10, 10)$$,
  '22023', null, 'create_order rechaza ítems que no son una lista'
);

select is(
  (select document_type from public.customers where email = 'bea@pgtap.example'),
  null,
  'una segunda compra con datos fiscales no modifica al cliente existente (decisión 4B)'
);

select results_eq(
  $$select billing_document_type, billing_document_number, billing_tax_condition, billing_business_name, contact_first_name, contact_phone
    from public.orders where client_request_id = '20000000-0000-0000-0000-000000000012'$$,
  $$values ('CUIT'::text, '30123456789'::text, 'RESPONSABLE_INSCRIPTO'::text, 'Luna SA'::text, 'Beatriz'::text, '1155550021'::text)$$,
  'el pedido de la segunda compra guarda la copia de lo ingresado, incluidos los datos fiscales'
);

select ok(
  (select substr(order_number, 4)::bigint from ped_b2) > (select substr(order_number, 4)::bigint from ped_b1),
  'los números de pedido crecen con cada compra'
);

-- CA-09: en una base recién reiniciada (secuencia sin usar) el primer pedido es LB-1001. Si la secuencia ya se usó
-- (cualquier corrida posterior, e2e incluidos) la condición no aplica y la prueba pasa.
select ok(
  (select is_called from seq_antes) or (select order_number from ped_a) = 'LB-1001',
  'con la secuencia sin usar, el primer pedido es LB-1001'
);

select is(
  (select count(*) from public.customers where email in ('bea@pgtap.example', 'carlos@pgtap.example')),
  2::bigint,
  'dos emails distintos generan dos clientes'
);

-- ---------------------------------------------------------------------------
-- H. Restricciones de las columnas nuevas de settings
-- ---------------------------------------------------------------------------
select throws_ok(
  $$update public.settings set transfer_alias = repeat('a', 61) where id = 1$$,
  '23514', null, 'settings rechaza un alias de más de 60 caracteres'
);

select throws_ok(
  $$update public.settings set transfer_holder = repeat('t', 121) where id = 1$$,
  '23514', null, 'settings rechaza un titular de más de 120 caracteres'
);

select throws_ok(
  $$update public.settings set transfer_instructions = repeat('i', 501) where id = 1$$,
  '23514', null, 'settings rechaza instrucciones de más de 500 caracteres'
);

select throws_ok(
  $$update public.settings set whatsapp_proof_template = '  ' where id = 1$$,
  '23514', null, 'settings rechaza una plantilla de comprobante vacía'
);

select throws_ok(
  $$update public.settings set whatsapp_shipping_template = '' where id = 1$$,
  '23514', null, 'settings rechaza una plantilla de consulta de envío vacía'
);

select * from finish();

rollback;
