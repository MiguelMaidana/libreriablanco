begin;
select plan(10);

insert into public.customers(id, first_name, last_name, email, phone)
values (md5('mp-preview-customer')::uuid, 'Cliente', 'Prueba', 'mp-preview@example.com', '1111111111');

insert into public.orders(id, order_number, public_token, client_request_id, customer_id, status, payment_method,
  subtotal, total, contact_first_name, contact_last_name, contact_email, contact_phone)
select md5('mp-preview-order-' || n)::uuid, 'LB-9960' || n, md5('mp-preview-token-' || n)::uuid,
  md5('mp-preview-request-' || n)::uuid, md5('mp-preview-customer')::uuid,
  'NEW', 'MERCADO_PAGO', 100, 100, 'Cliente', 'Prueba', 'mp-preview-' || n || '@example.com', '1111111111'
from generate_series(1, 4) n;

insert into public.mp_payment_attempts(id, order_id, attempt_number, status, payment_id, created_at)
select md5('mp-preview-attempt-' || n)::uuid, md5('mp-preview-order-' || n)::uuid, 1,
  case when n = 4 then 'uncertain' else 'pending' end, case when n = 3 then '99603' end,
  now() - case when n = 2 then interval '29 minutes' else interval '30 minutes' end
from generate_series(1, 4) n;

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
select is((select status from public.mp_payment_attempts where id = md5('mp-preview-attempt-4')::uuid), 'uncertain',
  'Un intento incierto no vence');

do $$ begin
  perform public.mp_vencer_intento_sin_pago(md5('mp-preview-attempt-1')::uuid, now());
end $$;
select is((select count(*) from public.mp_pagos_abiertos_por_email('mp-preview-1@example.com')), 0::bigint,
  'A los 30 minutos el intento vencido deja de bloquear compras');
select ok((select can_retry and payment_status = 'failed'
  from public.mp_estado_publico(md5('mp-preview-token-1')::uuid)), 'El pedido queda reintentable');

select * from finish();
rollback;
