begin;

create table public.mail_notification_settings (
  id smallint primary key default 1 check (id = 1),
  notification_email text,
  customer_email_enabled boolean not null default false,
  sender_email text not null default 'onboarding@resend.dev',
  version integer not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  constraint mail_notification_email_valido check (
    notification_email is null or (
      notification_email = lower(btrim(notification_email))
      and char_length(notification_email) between 3 and 254
      and notification_email ~ '^[A-Za-z0-9!#$%&''*+/=?^_`{|}~-]+(\.[A-Za-z0-9!#$%&''*+/=?^_`{|}~-]+)*@[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*(\.[A-Za-z]{2,}|\.xn--[A-Za-z0-9-]+)$'
    )
  ),
  constraint mail_sender_email_valido check (
    sender_email = lower(btrim(sender_email))
    and char_length(sender_email) between 3 and 254
    and sender_email ~ '^[A-Za-z0-9!#$%&''*+/=?^_`{|}~-]+(\.[A-Za-z0-9!#$%&''*+/=?^_`{|}~-]+)*@[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*(\.[A-Za-z]{2,}|\.xn--[A-Za-z0-9-]+)$'
  )
);

insert into public.mail_notification_settings (id) values (1);
alter table public.mail_notification_settings enable row level security;
revoke all on public.mail_notification_settings from public, anon, authenticated;
grant select, insert, update, delete on public.mail_notification_settings to service_role;

create function public.admin_mail_settings_update(p_actor uuid, p_version integer, p_data jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_settings public.mail_notification_settings;
  v_notification_email text;
  v_sender_email text;
  v_customer_enabled boolean;
begin
  perform public.admin_require_actor(p_actor, 'SETTINGS', 'EDIT');
  select * into v_settings from public.mail_notification_settings where id = 1 for update;
  if not found then raise exception 'admin_no_encontrado'; end if;
  if v_settings.version <> p_version then raise exception 'admin_conflicto'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object'
    or (p_data - array['notificationEmail','customerEmailEnabled','senderEmail']) <> '{}'::jsonb
    or not (p_data ? 'notificationEmail')
    or not (p_data ? 'customerEmailEnabled')
    or not (p_data ? 'senderEmail') then
    raise exception 'admin_datos_invalidos';
  end if;

  v_notification_email := nullif(lower(btrim(p_data->>'notificationEmail')), '');
  v_sender_email := lower(btrim(coalesce(p_data->>'senderEmail', '')));
  if jsonb_typeof(p_data->'notificationEmail') not in ('string','null')
    or (v_notification_email is not null and (char_length(v_notification_email) not between 3 and 254
      or v_notification_email !~ '^[A-Za-z0-9!#$%&''*+/=?^_`{|}~-]+(\.[A-Za-z0-9!#$%&''*+/=?^_`{|}~-]+)*@[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*(\.[A-Za-z]{2,}|\.xn--[A-Za-z0-9-]+)$'))
    or jsonb_typeof(p_data->'customerEmailEnabled') <> 'boolean'
    or jsonb_typeof(p_data->'senderEmail') <> 'string'
    or char_length(v_sender_email) not between 3 and 254
    or v_sender_email !~ '^[A-Za-z0-9!#$%&''*+/=?^_`{|}~-]+(\.[A-Za-z0-9!#$%&''*+/=?^_`{|}~-]+)*@[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*(\.[A-Za-z]{2,}|\.xn--[A-Za-z0-9-]+)$' then
    raise exception 'admin_datos_invalidos';
  end if;
  v_customer_enabled := (p_data->>'customerEmailEnabled')::boolean;

  update public.mail_notification_settings set notification_email = v_notification_email,
    customer_email_enabled = v_customer_enabled, sender_email = v_sender_email,
    version = version + 1, updated_at = now() where id = 1;
  perform public.admin_write_audit(p_actor, 'SETTINGS_UPDATE', 'SETTINGS', null,
    jsonb_build_object('section','notificaciones-mail','fields',jsonb_build_array('notification_email','customer_email_enabled','sender_email')),
    jsonb_build_object('section','notificaciones-mail','fields',jsonb_build_array('notification_email','customer_email_enabled','sender_email')));
  return p_version + 1;
end;
$$;

revoke all on function public.admin_mail_settings_update(uuid,integer,jsonb) from public, anon, authenticated;
grant execute on function public.admin_mail_settings_update(uuid,integer,jsonb) to service_role;

commit;
