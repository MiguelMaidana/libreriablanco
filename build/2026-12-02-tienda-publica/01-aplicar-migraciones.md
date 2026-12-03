# 01 · Aplicar las migraciones del catálogo

Feature: `tienda-publica` · Orden: 3 (depende de las migraciones 1 y 2 del manifiesto) · Lo ejecuta el responsable del ambiente.

## Antes de empezar

- Tener la CLI de Supabase del proyecto (`pnpm exec supabase`) y el proyecto del ambiente vinculado (`supabase link`) con una persona que tenga acceso. Las credenciales se piden en la terminal o van en variables de entorno: nunca en el chat ni en archivos del repo.
- Confirmar que se está apuntando al ambiente correcto (DEV, QA o PROD) antes de continuar.

## Pasos

1. Revisar qué se va a aplicar: `pnpm exec supabase db push --dry-run`. Deben figurar, en este orden:
   1. `20261202120000_tienda_catalogo.sql`
   2. `20261202120100_storage_product_images.sql`
2. Aplicar: `pnpm exec supabase db push`.
3. **No** correr `supabase/seed.sql` ni `supabase db reset --linked`: el seed son datos de ejemplo ficticios y solo se carga en local (`pnpm supabase:reset`). **Nunca** `supabase db push --include-seed`: esa opción carga el seed en el ambiente remoto. `supabase db push` (sin esa opción) no ejecuta el seed.

## Resultado esperado

Las 2 migraciones quedan registradas como aplicadas; existen las tablas `categories`, `products`, `product_variants` y `settings` (con una fila en `settings`), la vista `catalog_products` y el bucket `product-images`.

## Validación

Con el SQL Editor del ambiente (solo lectura):

- Extensión: `select extname from pg_extension where extname = 'unaccent';` devuelve 1 fila.
- RLS: `select relname, relrowsecurity from pg_class where relname in ('categories','products','product_variants','settings');` devuelve `true` en las 4 filas.
- Vista: `select count(*) from public.catalog_products;` responde sin error (0 si todavía no hay catálogo).
- Configuración: `select count(*) from public.settings;` devuelve 1.
- Bucket: `select id, public from storage.buckets where id = 'product-images';` devuelve `public = true`.

## Rollback

Solo en un ambiente sin datos reales: ver la fila "Rollback" de `build/manifest.md`. Con datos reales se corrige con una migración nueva.
