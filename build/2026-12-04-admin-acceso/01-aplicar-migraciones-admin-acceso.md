# 01 · Aplicar migraciones del acceso administrativo

Feature: `admin-acceso` · Orden: 1 · Lo ejecuta el responsable del ambiente.

Este paso aplica las migraciones versionadas del repositorio. El SQL vive únicamente en `supabase/migrations/`.

## Antes de aplicar

1. Confirmar que el proyecto Supabase corresponde al ambiente esperado y que las tres migraciones anteriores están aplicadas.
2. Ejecutar primero el dry-run desde la raíz del repositorio:

   ```powershell
   supabase db push --dry-run
   ```

3. Antes de aplicar la migración de restricciones de precios, comprobar que no haya productos con precio cero o negativo:

   ```sql
   select count(*) from public.products where price <= 0 or promo_price <= 0;
   ```

   El resultado debe ser `0`. Si no lo es, corregir los precios antes de continuar.

## Aplicación

Aplicar las migraciones con `supabase db push`. No usar `supabase db push --include-seed`, no cargar el seed y no ejecutar `supabase db reset --linked`.

## Resultado esperado

Existen las tablas `roles`, `permissions`, `role_permissions`, `admin_profiles` y `audit_logs`, las cinco con RLS habilitado y sin políticas. El catálogo tiene 28 permisos y un único rol inicial `SUPER_ADMIN`; ninguna cuenta administrativa fue creada por la migración.

## Validación

```sql
select relname, relrowsecurity
from pg_class
where relname in ('roles', 'permissions', 'role_permissions', 'admin_profiles', 'audit_logs');

select count(*) from public.permissions;
select code from public.roles;
```

Verificar además que las funciones `admin_*` no tengan `EXECUTE` para `anon` ni `authenticated`.

## Rollback

Solo en un ambiente sin datos reales se pueden revertir las migraciones según el historial de Supabase. En ambientes con datos reales, corregir con una migración nueva.
