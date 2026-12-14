begin;

alter table public.legal_settings
  add column commercial_address text not null default '(ejemplo)'
    check (length(btrim(commercial_address)) between 1 and 200),
  add column gross_income_registration text not null default '(ejemplo)'
    check (length(btrim(gross_income_registration)) between 1 and 80),
  -- Una fecha nula se presenta como ejemplo hasta que la complete el comercio.
  add column activity_start date;

create function public.legal_update_issuer(p_actor uuid, p_version integer, p_data jsonb)
returns void language plpgsql security invoker set search_path='' as $$
declare
  inicio date;
begin
  if p_data->>'op' is distinct from 'identity' then raise exception 'operacion'; end if;
  -- Autoriza SETTINGS:EDIT, bloquea la fila, verifica versión y audita en la misma transacción.
  perform public.legal_update(p_actor,p_version,p_data);
  if p_data->>'activity_start' is distinct from '(ejemplo)' then
    inicio := (p_data->>'activity_start')::date;
    if inicio is null or inicio > (now() at time zone 'America/Argentina/Buenos_Aires')::date then
      raise exception 'inicio_invalido';
    end if;
  end if;
  update public.legal_settings set
    commercial_address = btrim(p_data->>'commercial_address'),
    gross_income_registration = btrim(p_data->>'gross_income_registration'),
    activity_start = inicio
  where id=1;
end;
$$;

revoke all on function public.legal_update_issuer(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.legal_update_issuer(uuid,integer,jsonb) to service_role;

commit;
