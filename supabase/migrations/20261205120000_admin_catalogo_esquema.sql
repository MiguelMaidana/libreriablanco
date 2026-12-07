-- Feature admin-catalogo: esquema del catálogo administrable (migración nueva; las existentes no se editan).
-- (1) products: isbn, barcode, author, publisher y vat_rate (alícuota de IVA: 21, 10.5 o 0; los productos existentes quedan en 21).
--     order_items: vat_rate_snapshot (nulo en pedidos anteriores o sin producto).
-- (2) Tablas nuevas, todas con RLS:
--       product_costs, product_price_history  -> costo e historial de precios: SIN políticas y SIN privilegios para anon/authenticated
--                                                (products tiene grant select de tabla para anon: una columna "cost" ahí sería pública).
--       product_images                        -> galería; lectura pública mediante la RLS de products (misma técnica que product_variants).
--       product_image_uploads                 -> reservas de subida de fotos y cola de borrado; sin acceso público.
-- (3) Índices únicos de SKU (sin distinguir mayúsculas ni espacios) y de nombre de categoría.
-- (4) audit_logs: se amplían los CHECK de acciones y entidades.
-- (5) catalog_products se reemplaza CONSERVANDO security_invoker = true (omitirlo haría saltar la RLS) y suma autor, editorial,
--     ISBN y alícuota al final; no expone costo ni código de barras. admin_products_view es la lista del panel (solo service_role).
-- Todo en una sola transacción: si algo falla (por ejemplo SKU repetidos en un ambiente con datos) no queda nada a medias.

begin;

-- ---------------------------------------------------------------------------
-- (1) Columnas nuevas
-- ---------------------------------------------------------------------------
alter table public.products
  add column isbn text,
  add column barcode text,
  add column author text,
  add column publisher text,
  add column vat_rate numeric(4, 2) not null default 21;

alter table public.products
  add constraint products_isbn_formato check (isbn is null or isbn ~ '^([0-9]{9}[0-9X]|[0-9]{13})$'),
  add constraint products_barcode_formato check (barcode is null or barcode ~ '^[A-Za-z0-9]{1,32}$'),
  add constraint products_author_largo check (author is null or char_length(author) between 1 and 120),
  add constraint products_publisher_largo check (publisher is null or char_length(publisher) between 1 and 120),
  add constraint products_vat_rate_valida check (vat_rate in (21, 10.5, 0));

comment on column public.products.vat_rate is 'Alícuota de IVA del producto: 21, 10.5 o 0 (exento). Solo se guarda el dato: no se factura ni se calculan impuestos.';

alter table public.order_items
  add column vat_rate_snapshot numeric(4, 2);

alter table public.order_items
  add constraint order_items_vat_rate_snapshot_valida check (vat_rate_snapshot is null or vat_rate_snapshot in (21, 10.5, 0));

comment on column public.order_items.vat_rate_snapshot is 'Alícuota de IVA del producto al crear el pedido. Nulo en pedidos anteriores o sin producto.';

-- ---------------------------------------------------------------------------
-- (2) Tablas nuevas
-- ---------------------------------------------------------------------------

-- Costo: sin fila = sin costo.
create table public.product_costs (
  product_id uuid primary key references public.products (id) on delete cascade,
  cost numeric(12, 2) not null check (cost > 0),
  updated_at timestamptz not null default now()
);

comment on table public.product_costs is 'Costo interno de cada producto. Sin políticas ni privilegios públicos: nunca llega a la tienda.';

create table public.product_price_history (
  id bigint generated always as identity primary key,
  product_id uuid not null references public.products (id) on delete cascade,
  field text not null check (field in ('PRICE', 'PROMO_PRICE', 'COST')),
  old_value numeric(12, 2),
  new_value numeric(12, 2),
  changed_by uuid references public.admin_profiles (id),
  changed_at timestamptz not null default now()
);

create index product_price_history_product_idx on public.product_price_history (product_id, changed_at desc);

comment on table public.product_price_history is 'Historial de cambios de precio, oferta y costo (quién, cuándo, antes y después). Sin acceso público.';

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  path text not null,
  alt_text text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint product_images_path_unico unique (path),
  constraint product_images_alt_largo check (alt_text is null or char_length(alt_text) between 1 and 160)
);

create index product_images_product_idx on public.product_images (product_id, sort_order);

comment on table public.product_images is 'Fotos de cada producto (hasta 5, ordenadas). products.image_path es una copia de la primera.';

-- Reservas de subida: el servidor emite una ruta productos/<uuid>.<ext> antes de que el navegador suba el archivo.
create table public.product_image_uploads (
  path text primary key,
  admin_user_id uuid not null references public.admin_profiles (id),
  session_id uuid,
  product_id uuid,
  status text not null default 'PENDING' check (status in ('PENDING', 'DELETE')),
  verified_at timestamptz,
  verified_size bigint,
  verified_etag text,
  requested_at timestamptz not null default now(),
  constraint product_image_uploads_path_forma check (
    path ~ '^productos/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
  )
);

create index product_image_uploads_actor_idx on public.product_image_uploads (admin_user_id, status);

comment on table public.product_image_uploads is 'Reservas de subida de fotos (PENDING) y archivos por borrar (DELETE). Sin acceso público.';

alter table public.product_costs enable row level security;
alter table public.product_price_history enable row level security;
alter table public.product_images enable row level security;
alter table public.product_image_uploads enable row level security;

-- La subconsulta pasa por la RLS de products: la foto de un producto oculto no se ve.
create policy product_images_lectura_publica on public.product_images
  for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_images.product_id));

-- auto_expose_new_tables otorga privilegios por defecto: se revocan y se deja lo mínimo.
revoke all on public.product_costs from anon, authenticated;
revoke all on public.product_price_history from anon, authenticated;
revoke all on public.product_images from anon, authenticated;
revoke all on public.product_image_uploads from anon, authenticated;

grant select on public.product_images to anon, authenticated;

grant select, insert, update, delete on public.product_costs to service_role;
grant select, insert, update, delete on public.product_price_history to service_role;
grant select, insert, update, delete on public.product_images to service_role;
grant select, insert, update, delete on public.product_image_uploads to service_role;

-- Relleno de la galería con la imagen principal que ya existe.
insert into public.product_images (product_id, path, sort_order)
select p.id, p.image_path, 0
from public.products p
where p.image_path is not null;

-- ---------------------------------------------------------------------------
-- (3) Índices únicos
-- ---------------------------------------------------------------------------
create unique index products_sku_unico on public.products (lower(btrim(sku))) where sku is not null;
create unique index categories_name_unico on public.categories (lower(btrim(name)));

-- ---------------------------------------------------------------------------
-- (4) audit_logs: acciones y entidades ampliadas (se conservan todos los valores actuales)
-- ---------------------------------------------------------------------------
alter table public.audit_logs drop constraint audit_logs_accion_valida;
alter table public.audit_logs add constraint audit_logs_accion_valida check (action in (
  'USER_CREATE', 'USER_UPDATE', 'USER_ROLE_CHANGE', 'USER_DISABLE', 'USER_ENABLE',
  'USER_TEMP_PASSWORD_SET', 'USER_PASSWORD_CHANGED', 'USER_AUTH_STEP_FAILED',
  'ROLE_CREATE', 'ROLE_UPDATE', 'ROLE_PERMISSIONS_CHANGE', 'ROLE_DISABLE', 'ROLE_ENABLE',
  'PRODUCT_CREATE', 'PRODUCT_UPDATE', 'PRODUCT_DISABLE', 'PRODUCT_ENABLE', 'PRODUCT_DELETE',
  'PRODUCT_PUBLISH_CHANGE', 'PRODUCT_AVAILABILITY_CHANGE', 'PRODUCT_FEATURED_CHANGE', 'PRODUCT_NEW_CHANGE',
  'CATEGORY_CREATE', 'CATEGORY_UPDATE', 'CATEGORY_REORDER', 'CATEGORY_DISABLE', 'CATEGORY_ENABLE', 'CATEGORY_DELETE',
  'PRODUCT_IMPORT'
));

alter table public.audit_logs drop constraint audit_logs_entidad_valida;
alter table public.audit_logs add constraint audit_logs_entidad_valida check (
  entity_type in ('ADMIN_USER', 'ROLE', 'PRODUCT', 'CATEGORY', 'PRODUCT_IMPORT')
);

-- ---------------------------------------------------------------------------
-- (5) Vistas
-- ---------------------------------------------------------------------------
-- Vista pública: las columnas nuevas van AL FINAL y la cláusula security_invoker se repite (sin ella, el reemplazo
-- restablecería las opciones y la vista ejecutaría con los privilegios del dueño, saltando la RLS).
create or replace view public.catalog_products
with (security_invoker = true) as
select
  p.id,
  p.slug,
  p.name,
  p.brand,
  p.description,
  p.sku,
  p.image_path,
  p.price,
  p.promo_price,
  p.category_id,
  c.slug as category_slug,
  c.name as category_name,
  c.icon as category_icon,
  p.is_new,
  p.is_featured,
  p.featured_order,
  p.created_at,
  case
    when p.promo_price is not null and p.promo_price < p.price then p.promo_price
    else p.price
  end as effective_price,
  (p.promo_price is not null and p.promo_price < p.price) as is_offer,
  case
    when exists (select 1 from public.product_variants v where v.product_id = p.id)
      then exists (select 1 from public.product_variants v where v.product_id = p.id and v.is_available)
    else p.is_available
  end as is_available,
  exists (select 1 from public.product_variants v where v.product_id = p.id) as has_variants,
  lower(extensions.unaccent(concat_ws(' ', p.name, p.brand, p.sku, c.name, p.author, p.publisher, p.isbn))) as search_text,
  lower(extensions.unaccent(p.name)) as name_sort,
  p.author,
  p.publisher,
  p.isbn,
  p.vat_rate
from public.products p
join public.categories c on c.id = p.category_id;

-- Lista del panel: incluye productos ocultos, deshabilitados y de categorías deshabilitadas; nunca el costo.
create view public.admin_products_view
with (security_invoker = true) as
select
  p.id,
  p.slug,
  p.name,
  p.brand,
  p.sku,
  p.category_id,
  c.name as category_name,
  c.is_active as category_is_active,
  p.price,
  p.promo_price,
  p.image_path,
  p.is_published,
  p.is_active,
  p.is_available,
  p.is_featured,
  p.featured_order,
  p.is_new,
  p.created_at,
  p.updated_at,
  case
    when exists (select 1 from public.product_variants v where v.product_id = p.id)
      then exists (select 1 from public.product_variants v where v.product_id = p.id and v.is_available)
    else p.is_available
  end as is_available_effective,
  exists (select 1 from public.product_variants v where v.product_id = p.id) as has_variants,
  lower(extensions.unaccent(concat_ws(' ', p.name, p.brand, p.sku, p.author, p.publisher, p.isbn, c.name))) as search_text,
  lower(extensions.unaccent(p.name)) as name_sort
from public.products p
join public.categories c on c.id = p.category_id;

revoke all on public.admin_products_view from public, anon, authenticated;
grant select on public.admin_products_view to service_role;

commit;
