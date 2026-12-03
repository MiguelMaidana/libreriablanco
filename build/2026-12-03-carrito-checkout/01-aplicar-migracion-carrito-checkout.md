# 01 · Aplicar la migración de carrito y checkout

Feature: `carrito-checkout` · Orden: 2 (depende de la migración 1 de esta feature, que a su vez depende de las 2 migraciones de `tienda-publica` ya aplicadas) · Lo ejecuta el responsable del ambiente.

## Antes de empezar

- Las dos migraciones de `tienda-publica` ya están aplicadas en el ambiente (paso `build/2026-12-02-tienda-publica/01-aplicar-migraciones.md`).
- Tener la CLI de Supabase del proyecto (`pnpm exec supabase`) y el proyecto del ambiente vinculado (`supabase link`) con una persona que tenga acceso. Las credenciales se piden en la terminal o van en variables de entorno: nunca en el chat ni en archivos del repo.
- Confirmar que se está apuntando al ambiente correcto (DEV, QA o PROD) antes de continuar.

## Pasos

1. Revisar qué se va a aplicar: `pnpm exec supabase db push --dry-run`. Debe figurar, solo esta migración nueva:
   1. `20261203120000_carrito_checkout.sql`
2. Aplicar: `pnpm exec supabase db push`.
3. **Prohibido** en cualquier ambiente remoto:
   - `supabase db push --include-seed`: carga los datos de ejemplo ficticios en el ambiente.
   - Ejecutar `supabase/seed.sql` a mano.
   - `supabase db reset --linked`: borra y recrea la base remota.

   El seed solo se carga en local (`pnpm supabase:reset`). `supabase db push` sin esa opción no ejecuta el seed.

## Resultado esperado

La migración queda registrada como aplicada. Existen las tablas `customers`, `orders`, `order_items` y `withdrawal_requests` (todas con RLS y sin políticas), la secuencia `order_number_seq` (el primer pedido es `LB-1001`), la función `create_order` y las 8 columnas nuevas de `settings` (datos de transferencia y textos de WhatsApp y retiro).

## Validación

Con el SQL Editor del ambiente (solo lectura):

- RLS: `select relname, relrowsecurity from pg_class where relname in ('customers','orders','order_items','withdrawal_requests');` devuelve `true` en las 4 filas.
- Sin políticas: `select tablename from pg_policies where tablename in ('customers','orders','order_items','withdrawal_requests');` no devuelve filas.
- Secuencia: `select start_value from pg_sequences where sequencename = 'order_number_seq';` devuelve `1001`.
- Función: `select proname, prosecdef from pg_proc where proname = 'create_order';` devuelve 1 fila con `prosecdef = false` (`security invoker`).
- Privilegios de la función: `select has_function_privilege('anon', 'public.create_order(uuid,jsonb,jsonb,jsonb,numeric,numeric)', 'execute');` devuelve `false`.
- Columnas nuevas: `select column_name from information_schema.columns where table_schema = 'public' and table_name = 'settings' and column_name in ('transfer_alias','transfer_cbu','transfer_holder','transfer_bank','transfer_instructions','whatsapp_proof_template','whatsapp_shipping_template','pickup_text');` devuelve 8 filas.

## Rollback

Solo en un ambiente sin datos reales: ver la fila "Rollback" de la sección `carrito-checkout` de `build/manifest.md`. Con datos reales (pedidos, clientes) no se hace rollback automático: se corrige con una migración nueva.
