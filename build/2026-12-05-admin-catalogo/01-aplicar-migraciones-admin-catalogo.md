# 01 · Aplicar las migraciones de administración del catálogo

Feature: `admin-catalogo` · Orden: 4 · Lo ejecuta el responsable del ambiente.

Este paso aplica las 3 migraciones versionadas del repositorio. El SQL vive únicamente en `supabase/migrations/`:

1. `20261205120000_admin_catalogo_esquema.sql`
2. `20261205120100_admin_catalogo_funciones.sql`
3. `20261205120200_create_order_snapshots.sql`

## Antes de aplicar

1. Confirmar que el proyecto Supabase corresponde al ambiente esperado y que las migraciones anteriores (tienda-publica, carrito-checkout y admin-acceso) están aplicadas.
2. La migración de esquema crea dos índices únicos (SKU y nombre de categoría). Si el ambiente ya tiene duplicados, la migración falla sin dejar cambios (corre en una transacción). Verificar antes:

   ```sql
   -- SKU repetidos (sin distinguir mayúsculas ni espacios en los extremos): debe devolver 0 filas
   select lower(btrim(sku)) as sku, count(*)
   from public.products
   where sku is not null
   group by 1
   having count(*) > 1;

   -- Nombres de categoría repetidos: debe devolver 0 filas
   select lower(btrim(name)) as nombre, count(*)
   from public.categories
   group by 1
   having count(*) > 1;
   ```

   Si alguna devuelve filas, corregir esos datos desde el panel (o con el responsable del comercio) antes de continuar.
3. Ejecutar primero el dry-run desde la raíz del repositorio:

   ```powershell
   supabase db push --dry-run
   ```

   Debe listar exactamente las 3 migraciones de este paso.

## Aplicación

Aplicar con `supabase db push` a secas. **No usar `supabase db push --include-seed`**, no cargar el seed y no ejecutar `supabase db reset --linked`: el seed son datos de ejemplo solo para local.

## Resultado esperado

- `products` tiene `isbn`, `barcode`, `author`, `publisher` y `vat_rate` (los productos existentes quedan con `vat_rate = 21`); `order_items` tiene `vat_rate_snapshot`.
- Existen `product_costs`, `product_price_history`, `product_images` y `product_image_uploads`, las cuatro con RLS habilitado. Costo e historial de precios no tienen políticas ni privilegios para `anon` ni `authenticated`.
- Existen las funciones `admin_catalog_*`, ejecutables solo por `service_role`, y la vista `admin_products_view`.
- `create_order` conserva su firma y completa `unit_cost_snapshot` y `vat_rate_snapshot`.

## Validación

```sql
-- RLS en las 4 tablas nuevas (las 4 deben dar true)
select relname, relrowsecurity
from pg_class
where relname in ('product_costs', 'product_price_history', 'product_images', 'product_image_uploads');

-- Todos los productos existentes con IVA 21 (debe devolver 0 si no se cargó nada nuevo todavía)
select count(*) from public.products where vat_rate <> 21;

-- Costo e historial sin acceso público (no debe devolver filas)
select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('product_costs', 'product_price_history', 'product_image_uploads')
  and grantee in ('anon', 'authenticated');

-- Funciones admin_catalog_*: ninguna con EXECUTE para anon ni authenticated (no debe devolver filas)
select p.proname, r.rolname
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace and n.nspname = 'public'
cross join (values ('anon'), ('authenticated')) as r(rolname)
where p.proname like 'admin\_catalog\_%'
  and has_function_privilege(r.rolname, p.oid, 'execute');

-- Índices únicos (deben devolver 2 filas)
select indexname from pg_indexes
where schemaname = 'public' and indexname in ('products_sku_unico', 'categories_name_unico');
```

## Rollback

Solo en un ambiente sin datos reales (por ejemplo, un DEV recién creado): borrar las funciones `admin_catalog_*`, eliminar `admin_products_view` y restaurar `public.catalog_products` a su definición anterior a estas migraciones (incluida la opción `security_invoker`), borrar las tablas nuevas y las columnas agregadas (incluidas `vat_rate` y `vat_rate_snapshot`), los índices únicos, y restaurar `create_order` anterior y las restricciones previas de `audit_logs`. En un ambiente con datos reales no se hace rollback automático: se corrige con una migración nueva.
