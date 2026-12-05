-- Feature admin-acceso: acceso al panel /admin, roles con permisos por módulo, usuarios administrativos y auditoría.
-- (1) Tablas roles, permissions, role_permissions, admin_profiles y audit_logs. RLS habilitado SIN ninguna política y
--     SIN privilegios para anon ni authenticated: solo el servidor de Next, con la service role (lib/supabase/admin.ts),
--     lee y escribe. Un JWT válido de cualquier usuario (con perfil, sin perfil o deshabilitado) no ve nada por la API pública.
-- (2) Datos de referencia (no de ejemplo): los 28 permisos (7 módulos x 4 acciones) y el rol del sistema SUPER_ADMIN con
--     todos sus permisos. Ningún otro rol, ningún perfil, ningún usuario ni contraseña.
-- (3) Funciones admin_*: concentran en UNA transacción los permisos, la regla de escalamiento (subconjunto de permisos),
--     las reglas de superadministrador y la auditoría. Son security invoker, con search_path vacío y las ejecuta solo
--     service_role (mismo patrón que create_order). Si la auditoría falla, el cambio completo se revierte.
-- (4) Triggers de protección: el rol SUPER_ADMIN y sus permisos son inmutables; nunca queda el sistema sin un
--     superadministrador activo.
-- No toca las tablas existentes. Todo en una sola transacción.

begin;

-- ---------------------------------------------------------------------------
-- (1) Tablas
-- ---------------------------------------------------------------------------
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text,
  is_system boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint roles_code_unico unique (code),
  constraint roles_name_valido check (name = btrim(name) and char_length(name) between 1 and 60),
  constraint roles_sistema_coherente check (is_system = (code is not distinct from 'SUPER_ADMIN'))
);

-- RF-14: el nombre es único sin distinguir mayúsculas ni espacios de los extremos.
create unique index roles_name_unico on public.roles (lower(btrim(name)));

comment on table public.roles is 'Roles del panel. El único rol del sistema es SUPER_ADMIN (inmutable). Sin acceso público: solo service_role.';

create table public.permissions (
  id smallint generated always as identity primary key,
  module text not null,
  action text not null,
  constraint permissions_modulo_valido check (
    module in ('PRODUCTS', 'PRICES', 'CATEGORIES', 'ORDERS', 'CUSTOMERS', 'SETTINGS', 'USERS_ROLES')
  ),
  constraint permissions_accion_valida check (action in ('VIEW', 'CREATE', 'EDIT', 'DELETE')),
  constraint permissions_unico unique (module, action)
);

comment on table public.permissions is 'Catálogo de permisos: matriz de 7 módulos x 4 acciones (28 filas de referencia). Sin acceso público.';

create table public.role_permissions (
  role_id uuid not null references public.roles (id) on delete cascade,
  permission_id smallint not null references public.permissions (id),
  primary key (role_id, permission_id)
);

comment on table public.role_permissions is 'Permisos de cada rol. Sin acceso público.';

create table public.admin_profiles (
  id uuid primary key references auth.users (id),
  email text not null,
  full_name text not null,
  role_id uuid not null references public.roles (id),
  is_active boolean not null default true,
  must_change_password boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint admin_profiles_email_unico unique (email),
  constraint admin_profiles_email_normalizado check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  constraint admin_profiles_nombre_largo check (char_length(full_name) between 1 and 80)
);

create index admin_profiles_role_id_idx on public.admin_profiles (role_id);

comment on table public.admin_profiles is 'Perfil administrativo de una cuenta de Supabase Auth (un rol por usuario). Cliente != usuario: los compradores no están acá. Sin acceso público.';
comment on column public.admin_profiles.must_change_password is 'Verdadero mientras la contraseña vigente es temporal (asignada por otra persona): el panel solo deja cambiarla.';

create table public.audit_logs (
  id bigint generated always as identity primary key,
  admin_user_id uuid not null references public.admin_profiles (id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now(),
  constraint audit_logs_accion_valida check (action in (
    'USER_CREATE', 'USER_UPDATE', 'USER_ROLE_CHANGE', 'USER_DISABLE', 'USER_ENABLE',
    'USER_TEMP_PASSWORD_SET', 'USER_PASSWORD_CHANGED', 'USER_AUTH_STEP_FAILED',
    'ROLE_CREATE', 'ROLE_UPDATE', 'ROLE_PERMISSIONS_CHANGE', 'ROLE_DISABLE', 'ROLE_ENABLE'
  )),
  constraint audit_logs_entidad_valida check (entity_type in ('ADMIN_USER', 'ROLE'))
);

create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

comment on table public.audit_logs is 'Auditoría de la gestión de usuarios y roles (quién, cuándo, qué y el antes y el después). Nunca guarda contraseñas. Sin acceso público.';

-- RLS habilitado sin políticas; sin privilegios para anon/authenticated; solo service_role.
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.admin_profiles enable row level security;
alter table public.audit_logs enable row level security;

-- auto_expose_new_tables otorga privilegios por defecto: se revocan todos.
revoke all on public.roles from anon, authenticated;
revoke all on public.permissions from anon, authenticated;
revoke all on public.role_permissions from anon, authenticated;
revoke all on public.admin_profiles from anon, authenticated;
revoke all on public.audit_logs from anon, authenticated;

grant select, insert, update, delete on public.roles to service_role;
grant select, insert, update, delete on public.permissions to service_role;
grant select, insert, update, delete on public.role_permissions to service_role;
grant select, insert, update, delete on public.admin_profiles to service_role;
grant select, insert, update, delete on public.audit_logs to service_role;

-- ---------------------------------------------------------------------------
-- (2) Datos de referencia: 28 permisos y el rol del sistema con todos ellos
-- ---------------------------------------------------------------------------
insert into public.permissions (module, action)
select m.module, a.action
from (values ('PRODUCTS'), ('PRICES'), ('CATEGORIES'), ('ORDERS'), ('CUSTOMERS'), ('SETTINGS'), ('USERS_ROLES')) as m(module)
cross join (values ('VIEW'), ('CREATE'), ('EDIT'), ('DELETE')) as a(action);

insert into public.roles (name, code, is_system) values ('Superadministrador', 'SUPER_ADMIN', true);

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p where r.code = 'SUPER_ADMIN';

-- ---------------------------------------------------------------------------
-- (3) Funciones auxiliares
-- ---------------------------------------------------------------------------

-- Códigos de permiso de un rol ("MODULO:ACCION"), ordenados.
create function public.admin_permission_codes(p_role uuid)
returns text[]
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(array_agg(p.module || ':' || p.action order by p.module, p.action), '{}'::text[])
  from public.role_permissions rp
  join public.permissions p on p.id = rp.permission_id
  where rp.role_id = p_role;
$$;

create function public.admin_is_super_role(p_role uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (select 1 from public.roles r where r.id = p_role and r.code = 'SUPER_ADMIN');
$$;

-- ¿Todos los códigos son permisos del rol dado? (subconjunto sobre la matriz completa; la lista vacía lo es de cualquiera)
create function public.admin_codes_within(p_codes text[], p_actor_role uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select not exists (
    select 1
    from unnest(p_codes) as c(code)
    where c.code is null
       or c.code not in (
         select p.module || ':' || p.action
         from public.role_permissions rp
         join public.permissions p on p.id = rp.permission_id
         where rp.role_id = p_actor_role
       )
  );
$$;

-- ¿Los permisos del rol p_role son un subconjunto de los del rol p_actor_role? (rol vacío o igual: sí)
create function public.admin_role_within(p_role uuid, p_actor_role uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select public.admin_codes_within(public.admin_permission_codes(p_role), p_actor_role);
$$;

-- Valida y normaliza una lista de permisos: solo códigos del catálogo y, si hay Crear, Editar o Eliminar en un módulo,
-- también Ver en ese módulo (RF-14, doble defensa con la interfaz). Devuelve la lista sin repetidos y ordenada.
create function public.admin_normalize_codes(p_codes text[])
returns text[]
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if p_codes is null then
    raise exception 'admin_permisos_invalidos';
  end if;
  if exists (
    select 1
    from unnest(p_codes) as c(code)
    where c.code is null
       or not exists (select 1 from public.permissions p where p.module || ':' || p.action = c.code)
  ) then
    raise exception 'admin_permisos_invalidos';
  end if;
  if exists (
    select 1
    from unnest(p_codes) as c(code)
    where split_part(c.code, ':', 2) in ('CREATE', 'EDIT', 'DELETE')
      and not ((split_part(c.code, ':', 1) || ':VIEW') = any (p_codes))
  ) then
    raise exception 'admin_permisos_invalidos';
  end if;
  return array(select distinct c.code from unnest(p_codes) as c(code) order by c.code);
end;
$$;

create function public.admin_role_json(p_role uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'name', r.name,
    'is_active', r.is_active,
    'permissions', to_jsonb(public.admin_permission_codes(r.id))
  )
  from public.roles r
  where r.id = p_role;
$$;

-- Estado de un usuario para la auditoría: nunca incluye contraseñas ni datos de contraseña (solo la bandera de temporal).
create function public.admin_user_json(p_user uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'full_name', u.full_name,
    'email', u.email,
    'role_id', u.role_id,
    'role_name', r.name,
    'is_active', u.is_active,
    'must_change_password', u.must_change_password
  )
  from public.admin_profiles u
  join public.roles r on r.id = u.role_id
  where u.id = p_user;
$$;

create function public.admin_write_audit(
  p_admin_user uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_before jsonb,
  p_after jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.audit_logs (admin_user_id, action, entity_type, entity_id, before, after)
  values (p_admin_user, p_action, p_entity_type, p_entity_id, p_before, p_after);
end;
$$;

-- Primer paso de toda función de gestión: serializa la gestión con un lock de transacción (dos actores concurrentes
-- nunca evalúan permisos viejos y se resuelve la carrera del último superadministrador) y relee en la base el perfil
-- del actor: activo, sin contraseña temporal pendiente, rol activo y con el permiso pedido.
create function public.admin_require_actor(p_actor uuid, p_module text default null, p_action text default null)
returns public.admin_profiles
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_profile public.admin_profiles;
  v_role_active boolean;
begin
  perform pg_advisory_xact_lock(2026120401);

  select * into v_profile from public.admin_profiles where id = p_actor;
  if not found or not v_profile.is_active then
    raise exception 'admin_sin_permiso';
  end if;
  if v_profile.must_change_password then
    raise exception 'admin_cambio_pendiente';
  end if;

  select r.is_active into v_role_active from public.roles r where r.id = v_profile.role_id;
  if v_role_active is distinct from true then
    raise exception 'admin_sin_permiso';
  end if;

  if p_module is not null and not exists (
    select 1
    from public.role_permissions rp
    join public.permissions p on p.id = rp.permission_id
    where rp.role_id = v_profile.role_id and p.module = p_module and p.action = p_action
  ) then
    raise exception 'admin_sin_permiso';
  end if;

  return v_profile;
end;
$$;

-- Comprobaciones de R11 al asignar un rol a un usuario (alta, edición, rehabilitación).
create function public.admin_check_assignable_role(p_role uuid, p_actor_role uuid)
returns void
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_role public.roles;
begin
  select * into v_role from public.roles where id = p_role;
  if not found then
    raise exception 'admin_no_encontrado';
  end if;
  if not v_role.is_active then
    raise exception 'admin_rol_inactivo';
  end if;
  if not public.admin_is_super_role(p_actor_role) then
    -- El rol del sistema se evalúa ANTES del subconjunto: un rol con las 28 casillas no es superadministrador.
    if v_role.code = 'SUPER_ADMIN' then
      raise exception 'admin_solo_superadmin';
    end if;
    if not public.admin_role_within(p_role, p_actor_role) then
      raise exception 'admin_rol_excede';
    end if;
  end if;
end;
$$;

-- Comprobaciones de R11 al actuar sobre un usuario existente (según su rol actual).
create function public.admin_check_user_actionable(p_user_role uuid, p_actor_role uuid)
returns void
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if not public.admin_is_super_role(p_actor_role) then
    if public.admin_is_super_role(p_user_role) then
      raise exception 'admin_solo_superadmin';
    end if;
    if not public.admin_role_within(p_user_role, p_actor_role) then
      raise exception 'admin_usuario_excede';
    end if;
  end if;
end;
$$;

create function public.admin_validate_role_name(p_name text)
returns text
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
begin
  if char_length(v_name) < 1 or char_length(v_name) > 60 or v_name ~ '[[:cntrl:]]' then
    raise exception 'admin_nombre_invalido';
  end if;
  return v_name;
end;
$$;

create function public.admin_validate_full_name(p_name text)
returns text
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
begin
  if char_length(v_name) < 1 or char_length(v_name) > 80 or v_name ~ '[[:cntrl:]]' then
    raise exception 'admin_nombre_invalido';
  end if;
  return v_name;
end;
$$;

create function public.admin_set_role_permissions(p_role uuid, p_codes text[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.role_permissions where role_id = p_role;
  insert into public.role_permissions (role_id, permission_id)
  select p_role, p.id
  from public.permissions p
  where p.module || ':' || p.action = any (p_codes);
end;
$$;

-- ---------------------------------------------------------------------------
-- (3b) Funciones de gestión de roles
-- ---------------------------------------------------------------------------
create function public.admin_create_role(p_actor uuid, p_name text, p_permissions text[])
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor public.admin_profiles;
  v_codes text[];
  v_name text;
  v_id uuid;
begin
  v_actor := public.admin_require_actor(p_actor, 'USERS_ROLES', 'CREATE');
  v_name := public.admin_validate_role_name(p_name);
  v_codes := public.admin_normalize_codes(p_permissions);

  if not public.admin_is_super_role(v_actor.role_id) and not public.admin_codes_within(v_codes, v_actor.role_id) then
    raise exception 'admin_rol_excede';
  end if;

  insert into public.roles (name) values (v_name) returning id into v_id;
  perform public.admin_set_role_permissions(v_id, v_codes);
  perform public.admin_write_audit(p_actor, 'ROLE_CREATE', 'ROLE', v_id, null, public.admin_role_json(v_id));
  return v_id;
end;
$$;

create function public.admin_update_role(p_actor uuid, p_role_id uuid, p_name text, p_permissions text[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor public.admin_profiles;
  v_super boolean;
  v_role public.roles;
  v_codes text[];
  v_name text;
  v_before jsonb;
  v_after jsonb;
begin
  v_actor := public.admin_require_actor(p_actor, 'USERS_ROLES', 'EDIT');
  v_super := public.admin_is_super_role(v_actor.role_id);

  select * into v_role from public.roles where id = p_role_id for update;
  if not found then
    raise exception 'admin_no_encontrado';
  end if;
  if v_role.code = 'SUPER_ADMIN' then
    raise exception 'admin_rol_sistema';
  end if;
  if p_role_id = v_actor.role_id then
    raise exception 'admin_propio';
  end if;
  if not v_super and not public.admin_role_within(p_role_id, v_actor.role_id) then
    raise exception 'admin_rol_excede';
  end if;

  v_name := public.admin_validate_role_name(p_name);
  v_codes := public.admin_normalize_codes(p_permissions);
  if not v_super and not public.admin_codes_within(v_codes, v_actor.role_id) then
    raise exception 'admin_rol_excede';
  end if;

  v_before := public.admin_role_json(p_role_id);
  update public.roles set name = v_name, updated_at = now() where id = p_role_id;
  perform public.admin_set_role_permissions(p_role_id, v_codes);
  v_after := public.admin_role_json(p_role_id);

  perform public.admin_write_audit(
    p_actor,
    case when v_before -> 'permissions' is distinct from v_after -> 'permissions' then 'ROLE_PERMISSIONS_CHANGE' else 'ROLE_UPDATE' end,
    'ROLE', p_role_id, v_before, v_after
  );
end;
$$;

create function public.admin_set_role_active(p_actor uuid, p_role_id uuid, p_active boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor public.admin_profiles;
  v_role public.roles;
  v_before jsonb;
begin
  v_actor := public.admin_require_actor(p_actor, 'USERS_ROLES', 'DELETE');

  select * into v_role from public.roles where id = p_role_id for update;
  if not found then
    raise exception 'admin_no_encontrado';
  end if;
  if v_role.code = 'SUPER_ADMIN' then
    raise exception 'admin_rol_sistema';
  end if;
  if p_role_id = v_actor.role_id then
    raise exception 'admin_propio';
  end if;
  if not public.admin_is_super_role(v_actor.role_id) and not public.admin_role_within(p_role_id, v_actor.role_id) then
    raise exception 'admin_rol_excede';
  end if;
  if p_active is null or p_active = v_role.is_active then
    return;
  end if;
  if not p_active and exists (select 1 from public.admin_profiles u where u.role_id = p_role_id and u.is_active) then
    raise exception 'admin_rol_con_usuarios';
  end if;

  v_before := public.admin_role_json(p_role_id);
  update public.roles set is_active = p_active, updated_at = now() where id = p_role_id;
  perform public.admin_write_audit(
    p_actor, case when p_active then 'ROLE_ENABLE' else 'ROLE_DISABLE' end,
    'ROLE', p_role_id, v_before, public.admin_role_json(p_role_id)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- (3c) Funciones de gestión de usuarios (el alta en Auth la hace el servidor antes de admin_create_user)
-- ---------------------------------------------------------------------------
create function public.admin_create_user(p_actor uuid, p_user_id uuid, p_email text, p_full_name text, p_role_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor public.admin_profiles;
  v_name text;
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  v_actor := public.admin_require_actor(p_actor, 'USERS_ROLES', 'CREATE');
  v_name := public.admin_validate_full_name(p_full_name);
  if char_length(v_email) < 3 or char_length(v_email) > 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$' then
    raise exception 'admin_email_invalido';
  end if;
  perform public.admin_check_assignable_role(p_role_id, v_actor.role_id);

  -- El perfil nace con la contraseña temporal pendiente de cambio (la define quien da de alta).
  insert into public.admin_profiles (id, email, full_name, role_id, must_change_password)
  values (p_user_id, v_email, v_name, p_role_id, true);

  perform public.admin_write_audit(p_actor, 'USER_CREATE', 'ADMIN_USER', p_user_id, null, public.admin_user_json(p_user_id));
end;
$$;

create function public.admin_update_user(p_actor uuid, p_user_id uuid, p_full_name text, p_role_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor public.admin_profiles;
  v_user public.admin_profiles;
  v_name text;
  v_new_role uuid;
  v_before jsonb;
begin
  v_actor := public.admin_require_actor(p_actor, 'USERS_ROLES', 'EDIT');

  select * into v_user from public.admin_profiles where id = p_user_id for update;
  if not found then
    raise exception 'admin_no_encontrado';
  end if;
  perform public.admin_check_user_actionable(v_user.role_id, v_actor.role_id);

  v_name := public.admin_validate_full_name(p_full_name);
  v_new_role := coalesce(p_role_id, v_user.role_id);
  if v_new_role <> v_user.role_id then
    if p_user_id = p_actor then
      raise exception 'admin_propio';
    end if;
    perform public.admin_check_assignable_role(v_new_role, v_actor.role_id);
  end if;

  v_before := public.admin_user_json(p_user_id);
  update public.admin_profiles set full_name = v_name, role_id = v_new_role, updated_at = now() where id = p_user_id;
  perform public.admin_write_audit(
    p_actor,
    case when v_new_role <> v_user.role_id then 'USER_ROLE_CHANGE' else 'USER_UPDATE' end,
    'ADMIN_USER', p_user_id, v_before, public.admin_user_json(p_user_id)
  );
end;
$$;

create function public.admin_set_user_active(p_actor uuid, p_user_id uuid, p_active boolean, p_role_id uuid default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor public.admin_profiles;
  v_user public.admin_profiles;
  v_target_role uuid;
  v_before jsonb;
begin
  v_actor := public.admin_require_actor(p_actor, 'USERS_ROLES', 'DELETE');

  select * into v_user from public.admin_profiles where id = p_user_id for update;
  if not found then
    raise exception 'admin_no_encontrado';
  end if;
  if p_user_id = p_actor and p_active is not true then
    raise exception 'admin_propio';
  end if;
  perform public.admin_check_user_actionable(v_user.role_id, v_actor.role_id);

  if p_active is null or p_active = v_user.is_active then
    return;
  end if;

  v_before := public.admin_user_json(p_user_id);
  if not p_active then
    -- El trigger admin_profiles_ultimo_superadmin rechaza dejar al sistema sin superadministrador activo.
    update public.admin_profiles set is_active = false, updated_at = now() where id = p_user_id;
    perform public.admin_write_audit(p_actor, 'USER_DISABLE', 'ADMIN_USER', p_user_id, v_before, public.admin_user_json(p_user_id));
    return;
  end if;

  -- Rehabilitar: el rol final tiene que estar activo y ser asignable por el actor.
  v_target_role := coalesce(p_role_id, v_user.role_id);
  if v_target_role <> v_user.role_id then
    perform public.admin_check_assignable_role(v_target_role, v_actor.role_id);
  elsif not exists (select 1 from public.roles r where r.id = v_target_role and r.is_active) then
    raise exception 'admin_rol_inactivo';
  end if;

  update public.admin_profiles
  set is_active = true, role_id = v_target_role, updated_at = now()
  where id = p_user_id;
  perform public.admin_write_audit(p_actor, 'USER_ENABLE', 'ADMIN_USER', p_user_id, v_before, public.admin_user_json(p_user_id));
end;
$$;

-- Paso 1 de la contraseña temporal: marca "debe cambiar" y audita ANTES de que el servidor toque la contraseña en Auth.
-- Devuelve la marca anterior para poder revertirla si Auth falla.
create function public.admin_begin_temp_password(p_actor uuid, p_user_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor public.admin_profiles;
  v_user public.admin_profiles;
  v_before jsonb;
begin
  v_actor := public.admin_require_actor(p_actor, 'USERS_ROLES', 'EDIT');

  select * into v_user from public.admin_profiles where id = p_user_id for update;
  if not found then
    raise exception 'admin_no_encontrado';
  end if;
  if p_user_id = p_actor then
    raise exception 'admin_propio';
  end if;
  perform public.admin_check_user_actionable(v_user.role_id, v_actor.role_id);

  v_before := public.admin_user_json(p_user_id);
  update public.admin_profiles set must_change_password = true, updated_at = now() where id = p_user_id;
  perform public.admin_write_audit(p_actor, 'USER_TEMP_PASSWORD_SET', 'ADMIN_USER', p_user_id, v_before, public.admin_user_json(p_user_id));
  return v_user.must_change_password;
end;
$$;

-- Compensación: Auth falló después de marcar "debe cambiar". Restaura la marca anterior y deja constancia.
create function public.admin_revert_password_flag(p_actor uuid, p_user_id uuid, p_previous boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_before jsonb;
begin
  perform pg_advisory_xact_lock(2026120401);
  if not exists (select 1 from public.admin_profiles where id = p_actor) then
    raise exception 'admin_sin_permiso';
  end if;
  if not exists (select 1 from public.admin_profiles where id = p_user_id) then
    raise exception 'admin_no_encontrado';
  end if;

  v_before := public.admin_user_json(p_user_id);
  update public.admin_profiles set must_change_password = coalesce(p_previous, false), updated_at = now() where id = p_user_id;
  perform public.admin_write_audit(p_actor, 'USER_AUTH_STEP_FAILED', 'ADMIN_USER', p_user_id, v_before, public.admin_user_json(p_user_id));
end;
$$;

-- Cambio obligatorio: el usuario sobre sí mismo, solo con la marca activa. El servidor la llama DESPUÉS de que Auth
-- confirmó la contraseña nueva. Apaga la marca y audita en una sola transacción.
create function public.admin_complete_password_change(p_user uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user public.admin_profiles;
  v_before jsonb;
begin
  select * into v_user from public.admin_profiles where id = p_user for update;
  if not found or not v_user.is_active then
    raise exception 'admin_sin_permiso';
  end if;
  if not v_user.must_change_password then
    raise exception 'admin_sin_cambio_pendiente';
  end if;

  v_before := public.admin_user_json(p_user);
  update public.admin_profiles set must_change_password = false, updated_at = now() where id = p_user;
  perform public.admin_write_audit(p_user, 'USER_PASSWORD_CHANGED', 'ADMIN_USER', p_user, v_before, public.admin_user_json(p_user));
end;
$$;

-- ---------------------------------------------------------------------------
-- (4) Triggers de protección
-- ---------------------------------------------------------------------------

-- RF-26 / RN-02: nunca queda el sistema sin al menos un superadministrador activo (deshabilitar o quitar el rol al último).
create function public.admin_trg_ultimo_superadmin()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(2026120401);
  if old.is_active
     and public.admin_is_super_role(old.role_id)
     and (not new.is_active or new.role_id <> old.role_id)
     and not exists (
       select 1
       from public.admin_profiles p
       join public.roles r on r.id = p.role_id
       where p.is_active and r.code = 'SUPER_ADMIN'
     ) then
    raise exception 'admin_ultimo_superadmin';
  end if;
  return null;
end;
$$;

create trigger admin_profiles_ultimo_superadmin
after update on public.admin_profiles
for each row execute function public.admin_trg_ultimo_superadmin();

-- RN-09: el rol del sistema y sus permisos no se modifican ni se borran.
create function public.admin_trg_rol_sistema()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_table_name = 'roles' then
    if old.code = 'SUPER_ADMIN' then
      raise exception 'admin_rol_sistema';
    end if;
  elsif tg_op = 'INSERT' then
    if public.admin_is_super_role(new.role_id) then
      raise exception 'admin_rol_sistema';
    end if;
  elsif public.admin_is_super_role(old.role_id) or (tg_op = 'UPDATE' and public.admin_is_super_role(new.role_id)) then
    raise exception 'admin_rol_sistema';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger roles_proteger_sistema
before update or delete on public.roles
for each row execute function public.admin_trg_rol_sistema();

create trigger role_permissions_proteger_sistema
before insert or update or delete on public.role_permissions
for each row execute function public.admin_trg_rol_sistema();

-- ---------------------------------------------------------------------------
-- Privilegios de las funciones: solo service_role
-- ---------------------------------------------------------------------------
revoke all on function public.admin_permission_codes(uuid) from public, anon, authenticated;
revoke all on function public.admin_is_super_role(uuid) from public, anon, authenticated;
revoke all on function public.admin_codes_within(text[], uuid) from public, anon, authenticated;
revoke all on function public.admin_role_within(uuid, uuid) from public, anon, authenticated;
revoke all on function public.admin_normalize_codes(text[]) from public, anon, authenticated;
revoke all on function public.admin_role_json(uuid) from public, anon, authenticated;
revoke all on function public.admin_user_json(uuid) from public, anon, authenticated;
revoke all on function public.admin_write_audit(uuid, text, text, uuid, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.admin_require_actor(uuid, text, text) from public, anon, authenticated;
revoke all on function public.admin_check_assignable_role(uuid, uuid) from public, anon, authenticated;
revoke all on function public.admin_check_user_actionable(uuid, uuid) from public, anon, authenticated;
revoke all on function public.admin_validate_role_name(text) from public, anon, authenticated;
revoke all on function public.admin_validate_full_name(text) from public, anon, authenticated;
revoke all on function public.admin_set_role_permissions(uuid, text[]) from public, anon, authenticated;
revoke all on function public.admin_create_role(uuid, text, text[]) from public, anon, authenticated;
revoke all on function public.admin_update_role(uuid, uuid, text, text[]) from public, anon, authenticated;
revoke all on function public.admin_set_role_active(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.admin_create_user(uuid, uuid, text, text, uuid) from public, anon, authenticated;
revoke all on function public.admin_update_user(uuid, uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.admin_set_user_active(uuid, uuid, boolean, uuid) from public, anon, authenticated;
revoke all on function public.admin_begin_temp_password(uuid, uuid) from public, anon, authenticated;
revoke all on function public.admin_revert_password_flag(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.admin_complete_password_change(uuid) from public, anon, authenticated;
revoke all on function public.admin_trg_ultimo_superadmin() from public, anon, authenticated;
revoke all on function public.admin_trg_rol_sistema() from public, anon, authenticated;

grant execute on function public.admin_permission_codes(uuid) to service_role;
grant execute on function public.admin_is_super_role(uuid) to service_role;
grant execute on function public.admin_codes_within(text[], uuid) to service_role;
grant execute on function public.admin_role_within(uuid, uuid) to service_role;
grant execute on function public.admin_normalize_codes(text[]) to service_role;
grant execute on function public.admin_role_json(uuid) to service_role;
grant execute on function public.admin_user_json(uuid) to service_role;
grant execute on function public.admin_write_audit(uuid, text, text, uuid, jsonb, jsonb) to service_role;
grant execute on function public.admin_require_actor(uuid, text, text) to service_role;
grant execute on function public.admin_check_assignable_role(uuid, uuid) to service_role;
grant execute on function public.admin_check_user_actionable(uuid, uuid) to service_role;
grant execute on function public.admin_validate_role_name(text) to service_role;
grant execute on function public.admin_validate_full_name(text) to service_role;
grant execute on function public.admin_set_role_permissions(uuid, text[]) to service_role;
grant execute on function public.admin_create_role(uuid, text, text[]) to service_role;
grant execute on function public.admin_update_role(uuid, uuid, text, text[]) to service_role;
grant execute on function public.admin_set_role_active(uuid, uuid, boolean) to service_role;
grant execute on function public.admin_create_user(uuid, uuid, text, text, uuid) to service_role;
grant execute on function public.admin_update_user(uuid, uuid, text, uuid) to service_role;
grant execute on function public.admin_set_user_active(uuid, uuid, boolean, uuid) to service_role;
grant execute on function public.admin_begin_temp_password(uuid, uuid) to service_role;
grant execute on function public.admin_revert_password_flag(uuid, uuid, boolean) to service_role;
grant execute on function public.admin_complete_password_change(uuid) to service_role;
grant execute on function public.admin_trg_ultimo_superadmin() to service_role;
grant execute on function public.admin_trg_rol_sistema() to service_role;

commit;
