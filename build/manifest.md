# Manifiesto de build por ambiente

> Fuente única de lo que hay que aplicar en cada ambiente.
> Los agentes documentan; solo el responsable del ambiente marca lo ejecutado.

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
