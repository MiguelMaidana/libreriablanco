# Manifiesto de build por ambiente

> Fuente única de lo que hay que aplicar en cada ambiente.
> Los agentes documentan; solo el responsable del ambiente marca lo ejecutado.

**Regla general (vale para todas las secciones): nunca `supabase db push --include-seed`**, ni en DEV, QA ni PROD: carga en el ambiente remoto los datos de ejemplo ficticios de `supabase/seed.sql`. Tampoco `supabase db reset --linked`. Las migraciones se aplican con `supabase db push` a secas.

## 2026-12-02 · tienda-publica

Propósito: crear el catálogo público (categorías, productos, variantes, configuración del comercio, vista del catálogo y bucket de imágenes) y dejar configurado el ambiente para que la tienda lea de Supabase.
Design: `tsoft-dev/tienda-publica/design.md`

Las migraciones SQL viven **solo** en `supabase/migrations/` (única copia); este manifiesto las referencia por nombre y orden.
**Nunca ejecutar `supabase/seed.sql` fuera de local** (son datos de ejemplo ficticios): no usar `supabase db reset --linked` ni cargar el seed a mano en DEV, QA o PROD.

| Orden | Artefacto | Tipo | Propósito | Depende de | Resultado esperado | Validación |
|-------|-----------|------|-----------|------------|--------------------|------------|
| 1 | `supabase/migrations/20261202120000_tienda_catalogo.sql` | SQL (migración) | Extensión `unaccent`; tablas `categories`, `products`, `product_variants` y `settings` con RLS y solo lectura pública; vista `catalog_products`; fila inicial de `settings` (`id = 1`) | — | 4 tablas con RLS habilitado, vista `catalog_products` y una fila en `settings` | `select relname, relrowsecurity from pg_class where relname in ('categories','products','product_variants','settings');` devuelve `true` en las 4; `select count(*) from public.settings;` devuelve 1 |
| 2 | `supabase/migrations/20261202120100_storage_product_images.sql` | SQL (migración) | Bucket público `product-images` (5 MB; jpeg, png, webp) | 1 | Bucket creado y público | `select id, public from storage.buckets where id = 'product-images';` devuelve `public = true` |
| 3 | `build/2026-12-02-tienda-publica/01-aplicar-migraciones.md` | Paso manual | Aplicar las 2 migraciones con `supabase db push` y validar `unaccent`, RLS, vista y bucket | 1, 2 | Migraciones registradas como aplicadas; validaciones del paso en verde | Ver el paso 01 |
| 4 | `build/2026-12-02-tienda-publica/02-cargar-configuracion-del-comercio.md` | Paso manual | Completar la fila única de `settings` (dirección, teléfono, email, horarios, redes, número de WhatsApp) | 3 | `/contacto` y el footer muestran los datos reales | Ver el paso 02 |
| 5 | `build/2026-12-02-tienda-publica/03-variables-de-entorno-vercel.md` | Paso manual | Cargar `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` en Preview y Production | 3 | La tienda lee de Supabase en el ambiente | Ver el paso 03 |

Rollback: solo en ambientes sin datos reales (por ejemplo, un DEV recién creado): `drop view public.catalog_products; drop table public.product_variants, public.products, public.categories, public.settings;` y `delete from storage.buckets where id = 'product-images';` (el bucket debe estar vacío). En un ambiente con datos reales no se hace rollback automático: se corrige con una migración nueva.

### Ejecución por ambiente (lo marca el responsable humano)
- [ ] DEV — fecha: ____ · responsable: ____
- [ ] QA — fecha: ____ · responsable: ____
- [ ] PROD — fecha: ____ · responsable: ____

## 2026-12-03 · carrito-checkout

Propósito: habilitar la compra como invitado (carrito, checkout, pedido, pago por transferencia con comprobante por WhatsApp) y el botón de arrepentimiento: tablas de clientes, pedidos, ítems y solicitudes (sin acceso público), número de pedido correlativo desde `LB-1001`, función `create_order`, datos de transferencia y textos configurables en `settings`, y la clave de servicio de Supabase en el servidor.
Design: `tsoft-dev/carrito-checkout/design.md`

Las migraciones SQL viven **solo** en `supabase/migrations/` (única copia); este manifiesto las referencia por nombre y orden. Depende de las 2 migraciones de `tienda-publica` ya aplicadas.

| Orden | Artefacto | Tipo | Propósito | Depende de | Resultado esperado | Validación |
|-------|-----------|------|-----------|------------|--------------------|------------|
| 1 | `supabase/migrations/20261203120000_carrito_checkout.sql` | SQL (migración) | Columnas de transferencia y textos en `settings`; secuencia `order_number_seq` (desde 1001); tablas `customers`, `orders`, `order_items`, `withdrawal_requests` con RLS y sin políticas; función `create_order` (`security invoker`, solo `service_role`) | Migraciones 1 y 2 de `tienda-publica` | 4 tablas nuevas con RLS, secuencia, función y 8 columnas nuevas en `settings` | `select relname, relrowsecurity from pg_class where relname in ('customers','orders','order_items','withdrawal_requests');` devuelve `true` en las 4 |
| 2 | `build/2026-12-03-carrito-checkout/01-aplicar-migracion-carrito-checkout.md` | Paso manual | Aplicar la migración con `supabase db push` (dry-run primero) y validar RLS, secuencia, función y columnas; prohíbe `db push --include-seed`, el seed y `db reset --linked` | 1 | Migración registrada como aplicada; validaciones del paso en verde | Ver el paso 01 |
| 3 | `build/2026-12-03-carrito-checkout/02-cargar-datos-de-transferencia-y-textos.md` | Paso manual | Cargar alias, CBU/CVU, titular, banco/billetera e instrucciones, y ajustar las plantillas de WhatsApp y el texto de retiro | 2 | `/compra-exitosa` muestra los datos de transferencia y los textos configurados | Ver el paso 02 |
| 4 | `build/2026-12-03-carrito-checkout/03-variable-service-role-vercel.md` | Paso manual | Cargar `SUPABASE_SERVICE_ROLE_KEY` (Preview y Production, solo servidor) y volver a desplegar | 2 | El servidor puede crear pedidos y guardar arrepentimientos | Compra de prueba en DEV o QA (ver el paso 03) |

Rollback: solo en ambientes sin datos reales (por ejemplo, un DEV recién creado): `drop function public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric); drop table public.order_items, public.orders, public.customers, public.withdrawal_requests; drop sequence public.order_number_seq;` y quitar de `public.settings` las columnas `transfer_alias`, `transfer_cbu`, `transfer_holder`, `transfer_bank`, `transfer_instructions`, `whatsapp_proof_template`, `whatsapp_shipping_template` y `pickup_text`; quitar `SUPABASE_SERVICE_ROLE_KEY` de Vercel. Con datos reales (pedidos, clientes) no se hace rollback automático: se corrige con una migración nueva.

### Ejecución por ambiente (lo marca el responsable humano)
- [ ] DEV — fecha: ____ · responsable: ____
- [ ] QA — fecha: ____ · responsable: ____
- [ ] PROD — fecha: ____ · responsable: ____
