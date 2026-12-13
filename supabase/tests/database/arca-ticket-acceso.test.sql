begin;
select plan(13);

select ok((select relrowsecurity from pg_class where oid = 'public.arca_access_tickets'::regclass), 'la tabla privada tiene RLS activo');
select ok(not has_table_privilege('anon', 'public.arca_access_tickets', 'SELECT')
  and not has_table_privilege('authenticated', 'public.arca_access_tickets', 'SELECT'), 'anon y authenticated no pueden leer tickets');
select ok(not has_table_privilege('anon', 'public.arca_access_tickets', 'INSERT,UPDATE,DELETE')
  and not has_table_privilege('authenticated', 'public.arca_access_tickets', 'INSERT,UPDATE,DELETE'), 'anon y authenticated no pueden escribir tickets');
select ok(has_table_privilege('service_role', 'public.arca_access_tickets', 'SELECT,INSERT,UPDATE'), 'service_role puede operar la tabla desde el servidor');
select ok(has_function_privilege('service_role', 'public.arca_ticket_reservar(text,text,text,uuid,timestamptz)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.arca_ticket_reservar(text,text,text,uuid,timestamptz)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.arca_ticket_reservar(text,text,text,uuid,timestamptz)', 'EXECUTE'), 'la RPC de reserva solo se ejecuta desde service_role');
select ok(has_function_privilege('service_role', 'public.arca_ticket_guardar(text,text,text,uuid,bigint,text,text,timestamptz,timestamptz)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.arca_ticket_guardar(text,text,text,uuid,bigint,text,text,timestamptz,timestamptz)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.arca_ticket_guardar(text,text,text,uuid,bigint,text,text,timestamptz,timestamptz)', 'EXECUTE'), 'la RPC de guardado solo se ejecuta desde service_role');
select ok(has_function_privilege('service_role', 'public.arca_ticket_liberar(text,text,text,uuid,bigint)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.arca_ticket_liberar(text,text,text,uuid,bigint)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.arca_ticket_liberar(text,text,text,uuid,bigint)', 'EXECUTE'), 'la RPC de liberación solo se ejecuta desde service_role');

set local role service_role;
insert into public.arca_access_tickets (issuer_cuit, service, certificate_fingerprint)
values ('30123456789', 'wsfe', repeat('b', 64));
insert into public.arca_access_tickets (issuer_cuit, service, certificate_fingerprint)
values ('30123456789', 'wsfe', repeat('b', 64)) on conflict do nothing;
select is((select count(*) from public.arca_access_tickets where issuer_cuit = '30123456789'), 1::bigint,
  'la clave compuesta evita duplicados para CUIT, servicio y huella');
select is((public.arca_ticket_reservar('30123456789','wsfe',repeat('a',64),
  'aaaaaaaa-0000-0000-0000-000000000001','2026-12-09T12:00:00Z')).reservation_owner,
  'aaaaaaaa-0000-0000-0000-000000000001'::uuid, 'la primera instancia adquiere la reserva');
select is((public.arca_ticket_reservar('30123456789','wsfe',repeat('a',64),
  'aaaaaaaa-0000-0000-0000-000000000002','2026-12-09T12:00:01Z')).reservation_owner,
  'aaaaaaaa-0000-0000-0000-000000000001'::uuid, 'la segunda instancia observa el propietario vigente');
select is(public.arca_ticket_guardar('30123456789','wsfe',repeat('a',64),
  'aaaaaaaa-0000-0000-0000-000000000002',1,'token-ficticio','firma-ficticia',
  '2026-12-09T22:00:00Z','2026-12-09T12:00:02Z'), false, 'un propietario distinto no puede guardar');
select public.arca_ticket_liberar('30123456789','wsfe',repeat('a',64),'aaaaaaaa-0000-0000-0000-000000000002',1);
select is((select reservation_owner from public.arca_access_tickets where issuer_cuit = '30123456789' and certificate_fingerprint = repeat('a',64)),
  'aaaaaaaa-0000-0000-0000-000000000001'::uuid, 'un propietario distinto no puede liberar la reserva actual');
select is(public.arca_ticket_guardar('30123456789','wsfe',repeat('a',64),
  'aaaaaaaa-0000-0000-0000-000000000001',1,'token-ficticio','firma-ficticia',
  '2026-12-09T22:00:00Z','2026-12-09T12:00:02Z'), true, 'el propietario actual guarda el ticket');
reset role;

select * from finish();
rollback;
