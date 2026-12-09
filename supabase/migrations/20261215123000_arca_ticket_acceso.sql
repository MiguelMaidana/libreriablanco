begin;

create table public.arca_access_tickets (
  issuer_cuit text not null check (issuer_cuit ~ '^[0-9]{11}$'),
  service text not null check (service = 'wsfe'),
  certificate_fingerprint text not null check (certificate_fingerprint ~ '^[0-9a-f]{64}$'),
  token text,
  sign text,
  expires_at timestamptz,
  obtained_at timestamptz,
  reservation_owner uuid,
  reservation_version bigint not null default 0,
  reservation_expires_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (issuer_cuit, service, certificate_fingerprint),
  check ((token is null and sign is null and expires_at is null and obtained_at is null)
    or (token is not null and sign is not null and expires_at is not null and obtained_at is not null)),
  check ((reservation_owner is null) = (reservation_expires_at is null))
);

alter table public.arca_access_tickets enable row level security;
revoke all on public.arca_access_tickets from public, anon, authenticated;
grant select, insert, update on public.arca_access_tickets to service_role;

create function public.arca_ticket_reservar(
  p_issuer_cuit text, p_service text, p_fingerprint text, p_owner uuid, p_now timestamptz
) returns public.arca_access_tickets
language plpgsql security definer set search_path = '' as $$
declare
  v_ticket public.arca_access_tickets;
begin
  if p_issuer_cuit !~ '^[0-9]{11}$' or p_service <> 'wsfe' or p_fingerprint !~ '^[0-9a-f]{64}$' then
    raise exception 'arca_ticket_clave_invalida';
  end if;
  insert into public.arca_access_tickets (issuer_cuit, service, certificate_fingerprint)
  values (p_issuer_cuit, p_service, p_fingerprint)
  on conflict (issuer_cuit, service, certificate_fingerprint) do nothing;
  select * into v_ticket from public.arca_access_tickets
  where issuer_cuit = p_issuer_cuit and service = p_service and certificate_fingerprint = p_fingerprint
  for update;
  if v_ticket.reservation_owner is null or v_ticket.reservation_expires_at <= p_now then
    update public.arca_access_tickets set reservation_owner = p_owner,
      reservation_version = reservation_version + 1,
      reservation_expires_at = p_now + interval '30 seconds', updated_at = p_now
    where issuer_cuit = p_issuer_cuit and service = p_service and certificate_fingerprint = p_fingerprint
    returning * into v_ticket;
  end if;
  return v_ticket;
end;
$$;

create function public.arca_ticket_guardar(
  p_issuer_cuit text, p_service text, p_fingerprint text, p_owner uuid, p_version bigint,
  p_token text, p_sign text, p_expires_at timestamptz, p_obtained_at timestamptz
) returns boolean language sql security definer set search_path = '' as $$
  with actualizado as (
    update public.arca_access_tickets set token = p_token, sign = p_sign,
    expires_at = p_expires_at, obtained_at = p_obtained_at, updated_at = p_obtained_at,
    reservation_owner = null, reservation_expires_at = null
    where issuer_cuit = p_issuer_cuit and service = p_service and certificate_fingerprint = p_fingerprint
      and reservation_owner = p_owner and reservation_version = p_version
    returning 1
  )
  select exists (select 1 from actualizado);
$$;

create function public.arca_ticket_liberar(
  p_issuer_cuit text, p_service text, p_fingerprint text, p_owner uuid, p_version bigint
) returns void language sql security definer set search_path = '' as $$
  update public.arca_access_tickets set reservation_owner = null, reservation_expires_at = null, updated_at = now()
  where issuer_cuit = p_issuer_cuit and service = p_service and certificate_fingerprint = p_fingerprint
    and reservation_owner = p_owner and reservation_version = p_version;
$$;

revoke all on function public.arca_ticket_reservar(text, text, text, uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.arca_ticket_guardar(text, text, text, uuid, bigint, text, text, timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.arca_ticket_liberar(text, text, text, uuid, bigint) from public, anon, authenticated;
grant execute on function public.arca_ticket_reservar(text, text, text, uuid, timestamptz) to service_role;
grant execute on function public.arca_ticket_guardar(text, text, text, uuid, bigint, text, text, timestamptz, timestamptz) to service_role;
grant execute on function public.arca_ticket_liberar(text, text, text, uuid, bigint) to service_role;

commit;
