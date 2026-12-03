-- DATOS DE EJEMPLO SOLO PARA DESARROLLO LOCAL (feature tienda-publica).
-- Los carga `supabase db reset` (db.seed.enabled en supabase/config.jsonc). `supabase db push` no ejecuta este archivo.
-- NUNCA ejecutar fuera de local: todos los datos son ficticios y están marcados como "ejemplo".
-- El contrato de estos datos se repite en tests/e2e/datos-ejemplo.ts.

-- ---------------------------------------------------------------------------
-- Configuración del comercio: la fila id = 1 ya existe por la migración, solo se completa.
-- ---------------------------------------------------------------------------
update public.settings
set
  address = 'Av. Murguiondo 1234, Lugano, CABA (ejemplo)',
  phone = '+54 11 5555-0123 (ejemplo)',
  email = 'contacto@libreriablanco.example',
  opening_hours = 'Lunes a viernes de 9 a 18 · Sábados de 9 a 13 (ejemplo)',
  facebook_url = 'https://facebook.example/libreria-blanco-ejemplo',
  instagram_url = 'https://instagram.example/libreria-blanco-ejemplo',
  whatsapp_number = '541155550123',
  -- Datos de transferencia de ejemplo (feature carrito-checkout): ficticios, el CBU/CVU es un número inventado.
  transfer_alias = 'libreria.blanco.ejemplo',
  transfer_cbu = '0000003100012345678901',
  transfer_holder = 'Librería Blanco S.R.L. (ejemplo)',
  transfer_bank = 'Banco Ejemplo (ejemplo)',
  transfer_instructions = 'Indicá tu nombre y el número de pedido en el concepto de la transferencia (ejemplo).',
  updated_at = now()
where id = 1;

-- ---------------------------------------------------------------------------
-- Categorías: 8 visibles y 1 inactiva
-- ---------------------------------------------------------------------------
insert into public.categories (slug, name, icon, sort_order, is_active, created_at) values
  ('cuadernos', 'Cuadernos', '📓', 1, true, '2026-09-01 10:00:00+00'),
  ('escritura', 'Escritura', '✏️', 2, true, '2026-09-01 10:01:00+00'),
  ('papeleria', 'Papelería', '📄', 3, true, '2026-09-01 10:02:00+00'),
  ('arte', 'Arte', '🎨', 4, true, '2026-09-01 10:03:00+00'),
  ('mochilas-y-cartucheras', 'Mochilas y Cartucheras', '🎒', 5, true, '2026-09-01 10:04:00+00'),
  ('agendas', 'Agendas', '📅', 6, true, '2026-09-01 10:05:00+00'),
  ('carpetas-y-repuestos', 'Carpetas y Repuestos', '📁', 7, true, '2026-09-01 10:06:00+00'),
  ('libros', 'Libros', '📚', 8, true, '2026-09-01 10:07:00+00'),
  ('categoria-inactiva-ejemplo', 'Categoría inactiva (ejemplo)', '🚫', 99, false, '2026-09-01 10:08:00+00');

-- ---------------------------------------------------------------------------
-- Los 17 productos del sitio de referencia (sin fotos)
-- ---------------------------------------------------------------------------
insert into public.products (
  slug, name, brand, description, sku, category_id, price, promo_price,
  is_published, is_active, is_available, is_featured, featured_order, is_new, created_at, updated_at
)
select
  v.slug, v.name, v.brand, v.description, v.sku, c.id, v.price, v.promo_price,
  true, true, v.is_available, v.is_featured, v.featured_order, v.is_new, v.created_at::timestamptz, v.created_at::timestamptz
from (values
  ('cuaderno-rivadavia-a4', 'Cuaderno Rivadavia A4', 'Rivadavia', 'Producto de ejemplo. Cuaderno tapa dura de 80 hojas.', 'EJ-CUA-001', 'cuadernos', 8500, null, true, true, 1, true, '2026-11-01 12:00:00+00'),
  ('cuaderno-exito-n3', 'Cuaderno Éxito Nº3', 'Éxito', 'Producto de ejemplo. Cuaderno de 48 hojas.', 'EJ-CUA-002', 'cuadernos', 6200, 5200, true, false, null, false, '2026-09-05 12:00:00+00'),
  ('cuaderno-ledesma-espiral-a4', 'Cuaderno Ledesma espiral A4', 'Ledesma', 'Producto de ejemplo. Cuaderno con espiral de 120 hojas.', 'EJ-CUA-003', 'cuadernos', 9800, null, true, true, 3, false, '2026-09-06 12:00:00+00'),
  ('cuaderno-triunfante-universitario', 'Cuaderno Triunfante universitario', 'Triunfante', 'Producto de ejemplo. Cuaderno universitario de 100 hojas.', 'EJ-CUA-004', 'cuadernos', 13500, null, true, false, null, false, '2026-09-07 12:00:00+00'),
  ('lapicera-bic-cristal-x10', 'Lapicera BIC Cristal x10', 'BIC', 'Producto de ejemplo. Pack de 10 lapiceras azules.', 'EJ-ESC-001', 'escritura', 7500, 6200, true, true, 2, true, '2026-11-05 12:00:00+00'),
  ('resaltadores-stabilo-x6', 'Resaltadores Stabilo x6', 'Stabilo', 'Producto de ejemplo. Set de 6 resaltadores de colores.', 'EJ-ESC-002', 'escritura', 11500, null, true, false, null, true, '2026-11-10 12:00:00+00'),
  ('marcadores-filgo-x10', 'Marcadores Filgo x10', 'Filgo', 'Producto de ejemplo. Set de 10 marcadores.', 'EJ-ESC-003', 'escritura', 9500, 10500, true, false, null, false, '2026-09-08 12:00:00+00'),
  ('resma-ledesma-a4', 'Resma Ledesma A4', 'Ledesma', 'Producto de ejemplo. Resma de 500 hojas A4 de 75 g.', 'EJ-PAP-001', 'papeleria', 13500, 11900, true, false, null, false, '2026-09-09 12:00:00+00'),
  ('sobres-manila-x25', 'Sobres manila x25', null, 'Producto de ejemplo. Paquete de 25 sobres manila.', 'EJ-PAP-002', 'papeleria', 4800, null, false, false, null, false, '2026-09-10 12:00:00+00'),
  ('acuarelas-faber-castell', 'Acuarelas Faber-Castell', 'Faber-Castell', 'Producto de ejemplo. Caja de 12 acuarelas con pincel.', 'EJ-ART-001', 'arte', 15800, null, true, true, 4, true, '2026-11-15 12:00:00+00'),
  ('lapices-de-colores-faber-castell', 'Lápices de colores Faber-Castell', 'Faber-Castell', 'Producto de ejemplo. Caja de 24 lápices de colores.', 'EJ-ART-002', 'arte', 12400, null, true, false, null, false, '2026-09-11 12:00:00+00'),
  ('mochila-escolar-18', 'Mochila escolar 18"', 'Mooving', 'Producto de ejemplo. Mochila escolar de 18 pulgadas.', 'EJ-MOC-001', 'mochilas-y-cartucheras', 62000, 52900, true, false, null, false, '2026-09-12 12:00:00+00'),
  ('cartuchera-de-lona', 'Cartuchera de lona', 'Mooving', 'Producto de ejemplo. Cartuchera de lona con cierre.', 'EJ-MOC-002', 'mochilas-y-cartucheras', 9800, null, true, false, null, false, '2026-09-13 12:00:00+00'),
  ('agenda-a5', 'Agenda A5', null, 'Producto de ejemplo. Agenda anual tamaño A5.', 'EJ-AGE-001', 'agendas', 18500, null, true, false, null, true, '2026-11-20 12:00:00+00'),
  ('carpeta-n3', 'Carpeta Nº3', null, 'Producto de ejemplo. Carpeta Nº3 de cartón.', 'EJ-CAR-001', 'carpetas-y-repuestos', 7200, null, true, false, null, false, '2026-09-14 12:00:00+00'),
  ('repuesto-rivadavia-n3', 'Repuesto Rivadavia Nº3', 'Rivadavia', 'Producto de ejemplo. Repuesto de 96 hojas Nº3.', 'EJ-CAR-002', 'carpetas-y-repuestos', 5400, null, true, false, null, false, '2026-09-15 12:00:00+00'),
  ('el-principito', 'El Principito', 'Emecé', 'Producto de ejemplo. Edición de bolsillo.', 'EJ-LIB-001', 'libros', 14500, null, true, false, null, false, '2026-09-16 12:00:00+00')
) as v(slug, name, brand, description, sku, category_slug, price, promo_price, is_available, is_featured, featured_order, is_new, created_at)
join public.categories c on c.slug = v.category_slug;

-- ---------------------------------------------------------------------------
-- Variantes (un atributo por producto)
-- ---------------------------------------------------------------------------
insert into public.product_variants (product_id, attribute_name, value, is_available, sort_order)
select p.id, v.attribute_name, v.value, v.is_available, v.sort_order
from (values
  ('cuaderno-rivadavia-a4', 'Tipo', 'Rayado', true, 1),
  ('cuaderno-rivadavia-a4', 'Tipo', 'Cuadriculado', true, 2),
  ('cuaderno-rivadavia-a4', 'Tipo', 'Liso', false, 3),
  ('cuaderno-exito-n3', 'Tipo', 'Rayado', false, 1),
  ('cuaderno-exito-n3', 'Tipo', 'Cuadriculado', true, 2),
  ('cuaderno-triunfante-universitario', 'Tipo', 'Rayado', false, 1),
  ('cuaderno-triunfante-universitario', 'Tipo', 'Cuadriculado', false, 2),
  ('cartuchera-de-lona', 'Color', 'Rojo', true, 1),
  ('cartuchera-de-lona', 'Color', 'Azul', true, 2)
) as v(product_slug, attribute_name, value, is_available, sort_order)
join public.products p on p.slug = v.product_slug;

-- ---------------------------------------------------------------------------
-- 12 productos de relleno (papelería) para ejercitar la paginación: 17 + 12 = 29 visibles
-- ---------------------------------------------------------------------------
insert into public.products (
  slug, name, description, sku, category_id, price, is_published, is_active, is_available, created_at, updated_at
)
select
  'producto-de-ejemplo-' || lpad(n::text, 2, '0'),
  'Producto de ejemplo ' || lpad(n::text, 2, '0'),
  'Producto de ejemplo. Artículo de relleno para probar la paginación.',
  'EJ-REL-' || lpad(n::text, 3, '0'),
  c.id,
  3000 + n * 250,
  true, true, true,
  '2026-08-01 12:00:00+00'::timestamptz + (n || ' hours')::interval,
  '2026-08-01 12:00:00+00'::timestamptz + (n || ' hours')::interval
from generate_series(1, 12) as n
join public.categories c on c.slug = 'papeleria';

-- ---------------------------------------------------------------------------
-- Productos que el público NO debe ver (RN-07, CA-07, CA-11)
-- ---------------------------------------------------------------------------
insert into public.products (
  slug, name, description, sku, category_id, price, is_published, is_active, is_available, created_at, updated_at
)
select v.slug, v.name, 'Producto de ejemplo. No visible para el público.', v.sku, c.id, 5000, v.is_published, v.is_active, true,
  '2026-08-01 08:00:00+00', '2026-08-01 08:00:00+00'
from (values
  ('producto-no-publicado-ejemplo', 'Producto no publicado (ejemplo)', 'EJ-OCU-001', 'cuadernos', false, true),
  ('producto-inactivo-ejemplo', 'Producto inactivo (ejemplo)', 'EJ-OCU-002', 'cuadernos', true, false),
  ('producto-categoria-inactiva-ejemplo', 'Producto de categoría inactiva (ejemplo)', 'EJ-OCU-003', 'categoria-inactiva-ejemplo', true, true)
) as v(slug, name, sku, category_slug, is_published, is_active)
join public.categories c on c.slug = v.category_slug;
