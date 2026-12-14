begin;
select plan(19);

insert into public.customers(id, first_name, last_name, email, phone)
values (md5('mp-preview-customer')::uuid, 'Cliente', 'Prueba', 'mp-preview@example.com', '1111111111');

insert into public.orders(id, order_number, public_token, client_request_id, customer_id, status, payment_method,
  subtotal, total, contact_first_name, contact_last_name, contact_email, contact_phone)
select md5('mp-preview-order-' || n)::uuid, 'LB-9960' || n, md5('mp-preview-token-' || n)::uuid,
  md5('mp-preview-request-' || n)::uuid, md5('mp-preview-customer')::uuid,
  'NEW', 'MERCADO_PAGO', 100, 100, 'Cliente', 'Prueba', 'mp-preview-' || n || '@example.com', '1111111111'
from generate_series(1, 9) n;

update public.orders set status = 'CANCELLED'
where order_number in ('LB-99605', 'LB-99606', 'LB-99607');

insert into public.mp_payment_attempts(id, order_id, attempt_number, status, payment_id, created_at)
select md5('mp-preview-attempt-' || n)::uuid, md5('mp-preview-order-' || n)::uuid, 1,
  case when n >= 4 then 'uncertain' else 'pending' end, case when n = 3 then '99603' end,
  now() - case when n in (2,5,6,7,8) then interval '29 minutes' else interval '30 minutes' end
from generate_series(1, 9) n;

select ok(not has_function_privilege('anon', 'public.mp_pagos_abiertos_por_email(text)', 'execute'),
  'El lookup no se expone al rol anónimo');
select ok(not has_function_privilege('authenticated', 'public.mp_vencer_intento_sin_pago(uuid,timestamptz)', 'execute'),
  'El vencimiento se reserva al servidor');

set local role service_role;
select is((select public_token from public.mp_pagos_abiertos_por_email(' MP-PREVIEW-1@example.com ')),
  md5('mp-preview-token-1')::uuid, 'El email normalizado devuelve exclusivamente el pedido correspondiente');
select is((select count(*) from public.mp_pagos_abiertos_por_email('otro@example.com')), 0::bigint,
  'Un email distinto no devuelve pedidos');

do $$
begin
  perform public.mp_vencer_intento_sin_pago(md5('mp-preview-attempt-1')::uuid, now() - interval '1 second');
  perform public.mp_vencer_intento_sin_pago(md5('mp-preview-attempt-2')::uuid, now());
  perform public.mp_vencer_intento_sin_pago(md5('mp-preview-attempt-3')::uuid, now());
  perform public.mp_vencer_intento_sin_pago(md5('mp-preview-attempt-4')::uuid, now());
end $$;
select is((select status from public.mp_payment_attempts where id = md5('mp-preview-attempt-1')::uuid), 'pending',
  'Un snapshot desactualizado no libera el intento');
select is((select status from public.mp_payment_attempts where id = md5('mp-preview-attempt-2')::uuid), 'pending',
  'Un intento de menos de 30 minutos no vence');
select is((select status from public.mp_payment_attempts where id = md5('mp-preview-attempt-3')::uuid), 'pending',
  'Un intento con pago asociado no vence');
select is((select status from public.mp_payment_attempts where id = md5('mp-preview-attempt-4')::uuid), 'failed',
  'Un intento incierto vence a los 30 minutos tras una búsqueda vacía');

select ok((select cancelled from public.mp_pagos_abiertos_por_email('mp-preview-5@example.com')),
  'El servidor recibe el cancelado para conciliarlo antes de liberarlo');
do $$ begin
  perform public.mp_vencer_intento_sin_pago(md5('mp-preview-attempt-5')::uuid, now());
  perform public.mp_registrar_pago('preview-6', '99606', md5('mp-preview-attempt-6')::uuid::text, 'approved', 100, 'ARS', null, null);
  perform public.mp_registrar_pago('preview-7', '99607', md5('mp-preview-attempt-7')::uuid::text, 'in_process', 100, 'ARS', null, null);
  perform public.mp_vencer_intento_sin_pago(md5('mp-preview-attempt-8')::uuid, now());
  perform public.mp_pagos_abiertos_por_email('mp-preview-7@example.com');
end $$;
select is((select count(*) from public.mp_pagos_abiertos_por_email('mp-preview-5@example.com')), 0::bigint,
  'Cancelado sin pago se libera antes de los 30 minutos');
select is((select status from public.mp_pagos_abiertos_por_email('mp-preview-6@example.com')), 'approved',
  'La consulta privada conserva la aprobación para conciliar');
select is((select status from public.mp_pagos_abiertos_por_email('mp-preview-7@example.com')), 'pending',
  'La consulta privada conserva el pago en proceso para conciliar');
select ok(not public.mp_cliente_tiene_pago_abierto('mp-preview-6@example.com'), 'Cancelado aprobado no bloquea');
select lives_ok($$
  insert into public.orders(id, order_number, public_token, client_request_id, customer_id, status, payment_method,
    subtotal, total, contact_first_name, contact_last_name, contact_email, contact_phone)
  select gen_random_uuid(), 'LB-99610', gen_random_uuid(), gen_random_uuid(), customer_id, 'NEW', 'MERCADO_PAGO',
    subtotal, total, contact_first_name, contact_last_name, contact_email, contact_phone
  from public.orders where order_number='LB-99607'
$$, 'Cancelado en proceso no bloquea otra compra');
select is((select count(*) from public.mp_payment_incidents
  where incident_key in ('late_approval:99606', 'cancelled_pending:99607')), 2::bigint,
  'Ambos pagos generan incidencias sin duplicarlas');
select is((select status from public.mp_pagos_abiertos_por_email('mp-preview-8@example.com')), 'uncertain',
  'Incierto reciente sigue bloqueando');
select is((select status from public.mp_pagos_abiertos_por_email('mp-preview-9@example.com')), 'uncertain',
  'Sin confirmación del servidor la consulta por email no vence el intento');

do $$ begin
  perform public.mp_vencer_intento_sin_pago(md5('mp-preview-attempt-1')::uuid, now());
end $$;
select is((select count(*) from public.mp_pagos_abiertos_por_email('mp-preview-1@example.com')), 0::bigint,
  'A los 30 minutos el intento vencido deja de bloquear compras');
select ok((select can_retry and payment_status = 'failed'
  from public.mp_estado_publico(md5('mp-preview-token-1')::uuid)), 'El pedido queda reintentable');

select * from finish();
rollback;
