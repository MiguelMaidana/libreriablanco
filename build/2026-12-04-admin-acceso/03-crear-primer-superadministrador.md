# 03 · Crear el primer superadministrador

Feature: `admin-acceso` · Orden: 3 · Lo ejecuta el responsable del ambiente.

Crear la cuenta inicial desde Supabase después de aplicar las migraciones y apagar el registro público. La contraseña la elige el responsable directamente en el panel de Supabase y no se copia a código, SQL guardado ni documentación.

## Pasos

1. En Authentication → Users, agregar un usuario con el email administrativo y una contraseña elegida en ese momento. Confirmar el email.
2. En SQL Editor del mismo proyecto, ejecutar el bloque siguiente después de reemplazar los marcadores por los datos de esa cuenta:

   ```sql
   insert into public.admin_profiles (id, email, full_name, role_id, is_active, must_change_password)
   select u.id, lower(btrim(u.email)), '<nombre>', r.id, true, false
   from auth.users u
   cross join public.roles r
   where lower(btrim(u.email)) = lower(btrim('<email>'))
     and r.code = 'SUPER_ADMIN';
   ```

   El bloque debe insertar una fila. Si inserta cero, comprobar que la cuenta de Auth y el rol `SUPER_ADMIN` existan antes de reintentar.
3. Abrir `/admin/login` del sitio del mismo ambiente e ingresar con esa cuenta.

## Resultado esperado

El usuario tiene un perfil administrativo activo asociado a `SUPER_ADMIN` y puede iniciar sesión en `/admin`.

## Validación

```sql
select p.email, p.is_active, r.code
from public.admin_profiles p
join public.roles r on r.id = p.role_id
where p.email = lower(btrim('<email>'));
```

Confirmar una fila activa con rol `SUPER_ADMIN` e iniciar sesión desde el sitio.

## Rollback

Para quitar la cuenta inicial en un ambiente sin datos reales, eliminar primero su perfil de `admin_profiles` y luego la cuenta de Authentication. La protección del último superadministrador es intencional; no borrar la cuenta de producción como procedimiento de rollback.
