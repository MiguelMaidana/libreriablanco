begin;
select plan(14);

-- Datos ficticios. Ejecutar exclusivamente en Supabase local.
select is((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('arca_ticket_reservar','arca_ticket_guardar','arca_ticket_liberar')
    and p.prosecdef and p.proconfig @> array['search_path=""']), 3::bigint,
  'las tres RPC son security definer con search_path vacío');

set local role anon;
select throws_ok('select token from public.arca_access_tickets', '42501',
  'permission denied for table arca_access_tickets', 'anon no puede leer tickets');
select throws_ok($$insert into public.arca_access_tickets (issuer_cuit,service,certificate_fingerprint)
  values ('30999999991','wsfe',repeat('c',64))$$, '42501',
  'permission denied for table arca_access_tickets', 'anon no puede insertar tickets');
reset role;
set local role authenticated;
select throws_ok('select token from public.arca_access_tickets', '42501',
  'permission denied for table arca_access_tickets', 'authenticated no puede leer tickets');
select throws_ok('update public.arca_access_tickets set token = null', '42501',
  'permission denied for table arca_access_tickets', 'authenticated no puede actualizar tickets');
reset role;

set local role service_role;
select is((public.arca_ticket_reservar('30999999991','wsfe',repeat('c',64),
  'bbbbbbbb-0000-0000-0000-000000000001','2026-12-09T12:00:00Z')).reservation_version,
  1::bigint, 'primera reserva con versión 1');
select is((public.arca_ticket_reservar('30999999991','wsfe',repeat('c',64),
  'bbbbbbbb-0000-0000-0000-000000000002','2026-12-09T12:00:29Z')).reservation_owner,
  'bbbbbbbb-0000-0000-0000-000000000001'::uuid, 'antes de vencer conserva al propietario');
select is((public.arca_ticket_reservar('30999999991','wsfe',repeat('c',64),
  'bbbbbbbb-0000-0000-0000-000000000002','2026-12-09T12:00:30Z')).reservation_version,
  2::bigint, 'reserva vencida se recupera e incrementa la versión');
select is(public.arca_ticket_guardar('30999999991','wsfe',repeat('c',64),
  'bbbbbbbb-0000-0000-0000-000000000001',1,'token-ficticio-viejo','firma-ficticia',
  '2026-12-09T22:00:00Z','2026-12-09T12:00:31Z'), false, 'propietario obsoleto no guarda');
select public.arca_ticket_liberar('30999999991','wsfe',repeat('c',64),
  'bbbbbbbb-0000-0000-0000-000000000001',1);
select is((select reservation_owner from public.arca_access_tickets
  where issuer_cuit = '30999999991' and certificate_fingerprint = repeat('c',64)),
  'bbbbbbbb-0000-0000-0000-000000000002'::uuid, 'propietario obsoleto no libera la reserva nueva');
select is(public.arca_ticket_guardar('30999999991','wsfe',repeat('c',64),
  'bbbbbbbb-0000-0000-0000-000000000002',1,'token-ficticio-viejo','firma-ficticia',
  '2026-12-09T22:00:00Z','2026-12-09T12:00:31Z'), false, 'mismo propietario con versión vieja no guarda');
select is(public.arca_ticket_guardar('30999999991','wsfe',repeat('c',64),
  'bbbbbbbb-0000-0000-0000-000000000002',2,'token-ficticio-nuevo','firma-ficticia',
  '2026-12-09T22:00:00Z','2026-12-09T12:00:31Z'), true, 'propietario y versión actuales guardan');
select is((public.arca_ticket_reservar('30999999992','wsfe',repeat('c',64),
  'bbbbbbbb-0000-0000-0000-000000000001','2026-12-09T12:00:32Z')).token,
  null::text, 'otro CUIT no hereda el ticket');
select is((public.arca_ticket_reservar('30999999991','wsfe',repeat('d',64),
  'bbbbbbbb-0000-0000-0000-000000000001','2026-12-09T12:00:32Z')).token,
  null::text, 'otro certificado no hereda el ticket');
reset role;
select * from finish();
rollback;
