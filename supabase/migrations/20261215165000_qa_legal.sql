begin;

alter table public.complaints add column origin_hash text
  check (origin_hash is null or origin_hash ~ '^[0-9a-f]{64}$');
create index complaints_origin_expiry on public.complaints(created_at) where origin_hash is not null;

create function public.legal_check_intake() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  cutoff timestamptz;
begin
  -- Una sola sección crítica para todas las claves, incluida la deduplicación.
  perform pg_advisory_xact_lock(165000, 1);
  if exists(select from public.complaints where submission_id = new.submission_id) then
    return null;
  end if;
  cutoff := clock_timestamp() - interval '1 hour';
  if exists (
    select 1 from public.complaints c where c.created_at > cutoff
    having count(*) filter (where lower(btrim(c.email)) = lower(btrim(new.email))) >= 3
      or count(*) filter (where regexp_replace(c.phone,'[^0-9]','','g') = regexp_replace(new.phone,'[^0-9]','','g')) >= 3
      or count(*) filter (where lower(regexp_replace(c.document,'[ .-]','','g')) = lower(regexp_replace(new.document,'[ .-]','','g'))) >= 3
      or count(*) filter (where c.origin_hash is not distinct from new.origin_hash) >= 30
  ) then
    raise exception 'legal_intake_limit';
  end if;
  update public.complaints set origin_hash = null where created_at <= cutoff and origin_hash is not null;
  return new;
end;
$$;
revoke all on function public.legal_check_intake() from public,anon,authenticated;
create trigger legal_check_intake before insert on public.complaints
for each row execute function public.legal_check_intake();

-- Las filas históricas quedan sin copia. El payload que compara la conciliación permanece intacto.
alter table public.arca_invoices add column issuer_snapshot jsonb;
alter table public.arca_invoice_attempts add column issuer_snapshot jsonb;

create function public.legal_capture_issuer() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and tg_table_name = 'arca_invoice_attempts' then
    new.issuer_snapshot := old.issuer_snapshot;
  elsif tg_table_name = 'arca_invoice_attempts' then
    select issuer_snapshot into strict new.issuer_snapshot from public.arca_invoices where id = new.invoice_id;
  elsif tg_op = 'INSERT' or (new.status = 'reserved' and old.status <> 'reserved') then
    select jsonb_build_object('business_name', business_name, 'commercial_address', commercial_address,
      'gross_income_registration', gross_income_registration, 'activity_start', activity_start,
      'issuerCuit', new.issuer_cuit, 'issuerCondition', new.payload->>'issuerCondition')
      into strict new.issuer_snapshot from public.legal_settings where id = 1;
  else
    new.issuer_snapshot := old.issuer_snapshot;
  end if;
  return new;
end;
$$;
revoke all on function public.legal_capture_issuer() from public,anon,authenticated;
create trigger legal_invoice_snapshot before insert or update on public.arca_invoices
for each row execute function public.legal_capture_issuer();
create trigger legal_attempt_snapshot before insert or update of issuer_snapshot on public.arca_invoice_attempts
for each row execute function public.legal_capture_issuer();

commit;
