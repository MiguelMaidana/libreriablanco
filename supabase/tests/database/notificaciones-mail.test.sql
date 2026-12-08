begin;
select plan(11);

insert into auth.users (id, aud, role, email) values
  ('aaaaaaaa-0000-0000-0000-0000000000e1','authenticated','authenticated','notificaciones-mail@pgtap.example');
insert into public.admin_profiles (id,email,full_name,role_id)
select 'aaaaaaaa-0000-0000-0000-0000000000e1','notificaciones-mail@pgtap.example','Admin notificaciones',id
from public.roles where code='SUPER_ADMIN';
insert into auth.users (id, aud, role, email) values
  ('aaaaaaaa-0000-0000-0000-0000000000e2','authenticated','authenticated','notificaciones-mail-view@pgtap.example');
insert into public.roles (id,name) values ('bbbbbbbb-0000-0000-0000-0000000000e1','Settings solo lectura');
insert into public.role_permissions (role_id,permission_id)
select 'bbbbbbbb-0000-0000-0000-0000000000e1',id from public.permissions where module='SETTINGS' and action='VIEW';
insert into public.admin_profiles (id,email,full_name,role_id)
values ('aaaaaaaa-0000-0000-0000-0000000000e2','notificaciones-mail-view@pgtap.example','Admin lectura','bbbbbbbb-0000-0000-0000-0000000000e1');

select ok((select relrowsecurity from pg_class where oid='public.mail_notification_settings'::regclass), 'tabla privada tiene RLS habilitado');
select ok(not has_table_privilege('anon','public.mail_notification_settings','SELECT') and not has_table_privilege('authenticated','public.mail_notification_settings','SELECT'), 'roles públicos no tienen SELECT');
select ok(has_table_privilege('service_role','public.mail_notification_settings','SELECT') and has_table_privilege('service_role','public.mail_notification_settings','UPDATE'), 'service_role opera la tabla privada');
select is((select customer_email_enabled from public.mail_notification_settings where id=1), false, 'el envío al cliente empieza apagado');
select is((select sender_email from public.mail_notification_settings where id=1), 'onboarding@resend.dev', 'el remitente de prueba es el valor inicial aprobado');

set local role service_role;
select is(public.admin_mail_settings_update('aaaaaaaa-0000-0000-0000-0000000000e1',1,
  '{"notificationEmail":"avisos@pgtap.example","customerEmailEnabled":false,"senderEmail":"onboarding@resend.dev"}'::jsonb),2,
  'actor con SETTINGS:EDIT guarda la sección privada con versión optimista');
select is((select notification_email from public.mail_notification_settings where id=1),'avisos@pgtap.example','casilla privada queda persistida');
select throws_ok($$select public.admin_mail_settings_update('aaaaaaaa-0000-0000-0000-0000000000e1',2,
  '{"notificationEmail":"rota","customerEmailEnabled":false,"senderEmail":"onboarding@resend.dev"}'::jsonb)$$,
  'P0001','admin_datos_invalidos','la RPC valida emails aunque se evite la validación de aplicación');
select throws_ok($$select public.admin_mail_settings_update('aaaaaaaa-0000-0000-0000-0000000000e2',2,
  '{"notificationEmail":null,"customerEmailEnabled":false,"senderEmail":"onboarding@resend.dev"}'::jsonb)$$,
  'P0001','admin_sin_permiso','SETTINGS:VIEW no permite editar la configuración privada');
reset role;
select ok(has_function_privilege('service_role','public.admin_mail_settings_update(uuid,integer,jsonb)','EXECUTE') and
  not has_function_privilege('authenticated','public.admin_mail_settings_update(uuid,integer,jsonb)','EXECUTE') and
  not has_function_privilege('anon','public.admin_mail_settings_update(uuid,integer,jsonb)','EXECUTE'), 'RPC de escritura solo ejecutable por service_role');
select ok(not exists(select 1 from public.audit_logs where action='SETTINGS_UPDATE' and after::text like '%avisos@pgtap.example%'), 'auditoría de configuración no persiste la dirección privada');

select * from finish();
rollback;
