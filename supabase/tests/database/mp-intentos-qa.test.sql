-- QA independiente: ejecutar solo en Supabase local. H-01 debe fallar en 913b760.
begin;
select plan(7);

insert into public.customers(id, first_name, last_name, email, phone)
values (md5('intentos-qa-customer')::uuid, 'Cliente', 'QA', 'intentos-qa@example.com', '1111111111');
insert into public.orders(id, order_number, public_token, client_request_id, customer_id, status, payment_method,
  subtotal, total, contact_first_name, contact_last_name, contact_email, contact_phone)
select md5('intentos-qa-order-' || n)::uuid, 'LB-9910' || n, md5('intentos-qa-token-' || n)::uuid,
  md5('intentos-qa-request-' || n)::uuid, md5('intentos-qa-customer')::uuid,
  'CANCELLED', 'MERCADO_PAGO', 100, 100, 'Cliente', 'QA', 'intentos-qa-' || n || '@example.com', '1111111111'
from generate_series(1, 3) n;
insert into public.mp_payment_attempts(id, order_id, attempt_number, status, created_at)
select md5('intentos-qa-attempt-' || n)::uuid, md5('intentos-qa-order-' || n)::uuid, 1,
  'uncertain', now() - interval '1 minute'
from generate_series(1, 3) n;

set local role service_role;
select lives_ok(format('select public.mp_registrar_pago_real(%L,%L,%L)',
  '991001', md5('intentos-qa-attempt-1')::uuid::text, 'approved'),
  'H-01: la migración conserva la recepción de pagos reales para revisión manual');

-- Lecturas repetidas de un cancelado sin payment_id no crean claves nulas.
do $$ begin
  perform public.mp_pagos_abiertos_por_email('intentos-qa-2@example.com');
  perform public.mp_pagos_abiertos_por_email('intentos-qa-2@example.com');
end $$;
select is((select count(*) from public.mp_payment_incidents where attempt_id = md5('intentos-qa-attempt-2')::uuid),
  0::bigint, 'Sin payment_id no se inserta una incidencia');

-- Simula un webhook procesado después de obtener el snapshot de conciliación.
select public.mp_registrar_pago('intentos-qa-pending', '991002', md5('intentos-qa-attempt-2')::uuid::text,
  'in_process', 100, 'ARS', null, null);
select public.mp_vencer_intento_sin_pago(md5('intentos-qa-attempt-2')::uuid, now());
select is((select status from public.mp_payment_attempts where id = md5('intentos-qa-attempt-2')::uuid),
  'pending', 'Un payment_id incorporado por webhook impide el cierre aun con updated_at coincidente');
do $$ begin
  perform public.mp_pagos_abiertos_por_email('intentos-qa-2@example.com');
  perform public.mp_pagos_abiertos_por_email('intentos-qa-2@example.com');
end $$;
select is((select count(*) from public.mp_payment_incidents where incident_key = 'cancelled_pending:991002'),
  1::bigint, 'Consultas repetidas deduplican cancelled_pending');

select public.mp_registrar_pago('intentos-qa-approved', '991002', md5('intentos-qa-attempt-2')::uuid::text,
  'approved', 100, 'ARS', null, null);
do $$ begin
  perform public.mp_pagos_abiertos_por_email('intentos-qa-2@example.com');
end $$;
select is((select count(*) from public.mp_payment_incidents where incident_key = 'late_approval:991002'),
  1::bigint, 'El lookup no duplica la aprobación tardía ya registrada por webhook');

select public.mp_vencer_intento_sin_pago(md5('intentos-qa-attempt-3')::uuid, now() - interval '1 second');
select is((select status from public.mp_payment_attempts where id = md5('intentos-qa-attempt-3')::uuid),
  'uncertain', 'También en cancelados se rechaza un snapshot desactualizado');
select public.mp_vencer_intento_sin_pago(md5('intentos-qa-attempt-3')::uuid, now());
select is((select status from public.mp_payment_attempts where id = md5('intentos-qa-attempt-3')::uuid),
  'failed', 'Cancelado reciente sin pago se libera con snapshot vigente');

select * from finish();
rollback;
