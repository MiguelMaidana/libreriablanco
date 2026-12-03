-- Feature tienda-publica: catálogo de la tienda pública.
-- Tablas: categories, products, product_variants y settings (fila única), todas con RLS y solo lectura pública.
-- Vista catalog_products (security_invoker) que resuelve búsqueda sin acentos, precio efectivo, oferta y disponibilidad.
-- Todo en una sola transacción: ninguna tabla queda sin RLS si algo falla.

begin;

-- Búsqueda sin acentos (viene con Postgres/Supabase; no es una dependencia del proyecto).
create extension if not exists unaccent with schema extensions;

-- ---------------------------------------------------------------------------
-- Categorías
-- ---------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  icon text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint categories_slug_formato check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

comment on column public.categories.icon is 'Emoji administrable; si es null la tienda usa un ícono genérico.';

-- ---------------------------------------------------------------------------
-- Productos (sin stock numérico, costo ni margen: la disponibilidad es Sí/No)
-- ---------------------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  brand text,
  description text,
  sku text,
  category_id uuid not null references public.categories (id),
  price numeric(12, 2) not null check (price >= 0),
  promo_price numeric(12, 2) check (promo_price >= 0),
  image_path text,
  is_published boolean not null default false,
  is_active boolean not null default true,
  is_available boolean not null default true,
  is_featured boolean not null default false,
  featured_order integer,
  is_new boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_slug_formato check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

create index products_category_id_idx on public.products (category_id);

comment on column public.products.image_path is 'Ruta del archivo dentro del bucket product-images (imagen principal).';

-- ---------------------------------------------------------------------------
-- Variantes: un atributo por producto (por ejemplo Tipo: Rayado / Cuadriculado / Liso)
-- ---------------------------------------------------------------------------
create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  attribute_name text not null,
  value text not null,
  is_available boolean not null default true,
  sort_order integer not null default 0,
  constraint product_variants_unica unique (product_id, attribute_name, value)
);

create index product_variants_product_id_idx on public.product_variants (product_id);

-- ---------------------------------------------------------------------------
-- Configuración del comercio: fila única (id = 1). Todo su contenido es público.
-- ---------------------------------------------------------------------------
create table public.settings (
  id smallint primary key default 1 check (id = 1),
  store_name text not null,
  branch_name text not null,
  address text,
  phone text,
  email text,
  opening_hours text,
  facebook_url text,
  instagram_url text,
  whatsapp_number text,
  hero_title text not null,
  hero_subtitle text not null,
  hero_button_text text not null,
  hero_button_href text not null,
  updated_at timestamptz not null default now(),
  constraint settings_whatsapp_formato check (whatsapp_number ~ '^[0-9]{8,15}$'),
  constraint settings_facebook_https check (facebook_url ~ '^https://'),
  constraint settings_instagram_https check (instagram_url ~ '^https://'),
  -- Solo rutas internas: rechaza "//host" (redirección externa).
  constraint settings_hero_href_interno check (hero_button_href ~ '^/([^/]|$)')
);

comment on table public.settings is 'Fila única con los datos públicos del comercio. Los datos privados (CBU/alias) irán en otra tabla.';

-- Fila inicial: nombre, sucursal y textos del hero. El contacto y el WhatsApp reales se cargan a mano en cada ambiente.
insert into public.settings (id, store_name, branch_name, hero_title, hero_subtitle, hero_button_text, hero_button_href)
values (
  1,
  'Librería Blanco',
  'Sucursal Murguiondo',
  'Librería Blanco',
  'Sucursal Murguiondo — Todo para el estudio, la oficina y el arte',
  'Ver productos →',
  '/tienda'
);

-- ---------------------------------------------------------------------------
-- RLS: habilitado en las 4 tablas; solo lectura pública; sin políticas de escritura.
-- ---------------------------------------------------------------------------
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.settings enable row level security;

create policy categories_lectura_publica on public.categories
  for select to anon, authenticated
  using (is_active);

create policy products_lectura_publica on public.products
  for select to anon, authenticated
  using (
    is_published
    and is_active
    and exists (select 1 from public.categories c where c.id = products.category_id and c.is_active)
  );

-- La subconsulta pasa por la RLS de products: una variante de un producto oculto no se ve.
create policy product_variants_lectura_publica on public.product_variants
  for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_variants.product_id));

create policy settings_lectura_publica on public.settings
  for select to anon, authenticated
  using (true);

-- auto_expose_new_tables otorga privilegios por defecto: se revocan y se deja solo SELECT.
revoke all on public.categories from anon, authenticated;
revoke all on public.products from anon, authenticated;
revoke all on public.product_variants from anon, authenticated;
revoke all on public.settings from anon, authenticated;

grant select on public.categories to anon, authenticated;
grant select on public.products to anon, authenticated;
grant select on public.product_variants to anon, authenticated;
grant select on public.settings to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Vista del catálogo: hereda la RLS de las tablas (security_invoker).
-- ---------------------------------------------------------------------------
create view public.catalog_products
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
  lower(extensions.unaccent(concat_ws(' ', p.name, p.brand, p.sku, c.name))) as search_text,
  lower(extensions.unaccent(p.name)) as name_sort
from public.products p
join public.categories c on c.id = p.category_id;

revoke all on public.catalog_products from anon, authenticated;
grant select on public.catalog_products to anon, authenticated;

commit;
