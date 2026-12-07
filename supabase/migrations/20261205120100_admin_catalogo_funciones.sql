-- Feature admin-catalogo: funciones admin_catalog_* (toda mutación del catálogo pasa por acá, transaccional y auditada).
-- Mismo patrón que las funciones admin_* de admin-acceso: security invoker, search_path vacío y las ejecuta solo service_role.
-- Si la auditoría falla, el cambio completo se revierte.
--
-- Diferencia deliberada con admin_require_actor: estas funciones NO toman el lock global de usuarios y roles. Releen en la
-- base el perfil del actor (activo, sin contraseña temporal, rol activo) con admin_catalog_actor_permissions y la
-- concurrencia se resuelve con bloqueos de fila (for update) e índices únicos. El orden de las categorías usa un lock propio y
-- acotado. Ventana aceptada: un cambio de rol concurrente puede coincidir, por milisegundos, con una acción que ya leyó los
-- permisos viejos.
--
-- Errores: el mensaje de la excepción ES el código (admin_* o catalogo_*); el detalle (por ejemplo la pérdida por unidad)
-- viaja en DETAIL.

begin;

-- ---------------------------------------------------------------------------
-- Ayudantes
-- ---------------------------------------------------------------------------

-- Permisos del actor ("MODULO:ACCION"), releídos de la base. Lanza si no puede operar.
create function public.admin_catalog_actor_permissions(p_actor uuid)
returns text[]
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_profile public.admin_profiles;
  v_role_active boolean;
begin
  select * into v_profile from public.admin_profiles where id = p_actor;
  if not found or not v_profile.is_active then
    raise exception 'admin_sin_permiso';
  end if;
  if v_profile.must_change_password then
    raise exception 'admin_cambio_pendiente';
  end if;
  select r.is_active into v_role_active from public.roles r where r.id = v_profile.role_id;
  if v_role_active is distinct from true then
    raise exception 'admin_sin_permiso';
  end if;
  return public.admin_permission_codes(v_profile.role_id);
end;
$$;

create function public.admin_catalog_need(p_perms text[], p_code text)
returns void
language plpgsql
immutable
security invoker
set search_path = ''
as $$
begin
  if p_code is null or not (p_code = any (coalesce(p_perms, '{}'::text[]))) then
    raise exception 'admin_sin_permiso';
  end if;
end;
$$;

-- Texto limpio: sin caracteres de control (en los multilínea se conservan los saltos de línea), recortado y con largo máximo.
-- Vacío da null (o error si es obligatorio).
create function public.admin_catalog_text(p_value text, p_max integer, p_required boolean default false, p_multiline boolean default false)
returns text
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  v text;
begin
  if p_multiline then
    v := btrim(regexp_replace(replace(coalesce(p_value, ''), E'\r', ''), '[\x01-\x09\x0B-\x1F\x7F]', '', 'g'));
  else
    v := btrim(regexp_replace(coalesce(p_value, ''), '[[:cntrl:]]', '', 'g'));
  end if;
  if v = '' then
    if p_required then
      raise exception 'catalogo_datos_invalidos';
    end if;
    return null;
  end if;
  if char_length(v) > p_max then
    raise exception 'catalogo_datos_invalidos';
  end if;
  return v;
end;
$$;

create function public.admin_catalog_uuid(p_value text)
returns uuid
language sql
immutable
security invoker
set search_path = ''
as $$
  select case
    when p_value ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then p_value::uuid
    else null
  end;
$$;

-- Importe de un objeto JSON: null si la clave falta o es null; mayor a 0, con hasta 2 decimales y razonable.
create function public.admin_catalog_money(p_data jsonb, p_key text, p_error text)
returns numeric
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  v numeric;
begin
  if not (p_data ? p_key) or jsonb_typeof(p_data -> p_key) = 'null' then
    return null;
  end if;
  if jsonb_typeof(p_data -> p_key) <> 'number' then
    raise exception '%', p_error;
  end if;
  v := (p_data ->> p_key)::numeric;
  if v <= 0 or v <> round(v, 2) or v > 99999999.99 then
    raise exception '%', p_error;
  end if;
  return v;
end;
$$;

-- Booleano de un objeto JSON: el valor por defecto si la clave falta; error si no es booleano.
create function public.admin_catalog_bool(p_data jsonb, p_key text, p_default boolean)
returns boolean
language plpgsql
immutable
security invoker
set search_path = ''
as $$
begin
  if not (p_data ? p_key) then
    return p_default;
  end if;
  if jsonb_typeof(p_data -> p_key) <> 'boolean' then
    raise exception 'catalogo_datos_invalidos';
  end if;
  return (p_data ->> p_key)::boolean;
end;
$$;

-- Alícuota de IVA (D-18): solo 21, 10.5 o 0.
create function public.admin_catalog_vat(p_data jsonb, p_default numeric)
returns numeric
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  v numeric;
begin
  if not (p_data ? 'vat_rate') then
    return p_default;
  end if;
  if jsonb_typeof(p_data -> 'vat_rate') <> 'number' then
    raise exception 'catalogo_iva_invalido';
  end if;
  v := (p_data ->> 'vat_rate')::numeric;
  if v not in (21, 10.5, 0) then
    raise exception 'catalogo_iva_invalido';
  end if;
  return v;
end;
$$;

-- ISBN sin guiones ni espacios: 10 caracteres (X final permitida) o 13 dígitos.
create function public.admin_catalog_isbn(p_value text)
returns text
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  v text := upper(regexp_replace(coalesce(p_value, ''), '[[:space:]-]', '', 'g'));
begin
  if v = '' then
    return null;
  end if;
  if v !~ '^([0-9]{9}[0-9X]|[0-9]{13})$' then
    raise exception 'catalogo_isbn_invalido';
  end if;
  return v;
end;
$$;

create function public.admin_catalog_photo_path_ok(p_path text)
returns boolean
language sql
immutable
security invoker
set search_path = ''
as $$
  select coalesce(
    p_path ~ '^productos/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$',
    false
  );
$$;

-- Etag sin comillas ni prefijo débil (W/).
create function public.admin_catalog_norm_etag(p_etag text)
returns text
language sql
immutable
security invoker
set search_path = ''
as $$
  select btrim(regexp_replace(btrim(coalesce(p_etag, '')), '^W/', ''), '"');
$$;

create function public.admin_catalog_slug_base(p_text text)
returns text
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v text := lower(extensions.unaccent(coalesce(p_text, '')));
begin
  v := btrim(regexp_replace(v, '[^a-z0-9]+', '-', 'g'), '-');
  v := btrim(left(v, 80), '-');
  if v = '' then
    return 'item';
  end if;
  return v;
end;
$$;

-- Slug libre (sufijo numérico si ya existe). p_kind: 'product' o 'category'.
create function public.admin_catalog_unique_slug(p_text text, p_kind text)
returns text
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_base text := public.admin_catalog_slug_base(p_text);
  v_candidate text := v_base;
  v_n integer := 1;
  v_exists boolean;
begin
  loop
    if p_kind = 'category' then
      select exists (select 1 from public.categories where slug = v_candidate) into v_exists;
    else
      select exists (select 1 from public.products where slug = v_candidate) into v_exists;
    end if;
    exit when not v_exists;
    v_n := v_n + 1;
    v_candidate := v_base || '-' || v_n::text;
  end loop;
  return v_candidate;
end;
$$;

-- Estado de un producto para la auditoría: nunca incluye el costo.
create function public.admin_catalog_product_json(p_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'name', p.name,
    'category_id', p.category_id,
    'description', p.description,
    'brand', p.brand,
    'sku', p.sku,
    'isbn', p.isbn,
    'barcode', p.barcode,
    'author', p.author,
    'publisher', p.publisher,
    'price', p.price,
    'promo_price', p.promo_price,
    'vat_rate', p.vat_rate,
    'is_published', p.is_published,
    'is_active', p.is_active,
    'is_available', p.is_available,
    'is_featured', p.is_featured,
    'featured_order', p.featured_order,
    'is_new', p.is_new,
    'variants', coalesce(
      (select jsonb_agg(jsonb_build_object('attribute', v.attribute_name, 'value', v.value, 'is_available', v.is_available) order by v.sort_order, v.value)
       from public.product_variants v where v.product_id = p.id),
      '[]'::jsonb
    ),
    'photos', coalesce(
      (select jsonb_agg(i.path order by i.sort_order) from public.product_images i where i.product_id = p.id),
      '[]'::jsonb
    )
  )
  from public.products p
  where p.id = p_id;
$$;

create function public.admin_catalog_category_json(p_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object('name', c.name, 'icon', c.icon, 'slug', c.slug, 'sort_order', c.sort_order, 'is_active', c.is_active)
  from public.categories c
  where c.id = p_id;
$$;

create function public.admin_catalog_record_change(p_actor uuid, p_product uuid, p_field text, p_old numeric, p_new numeric)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_old is distinct from p_new then
    insert into public.product_price_history (product_id, field, old_value, new_value, changed_by)
    values (p_product, p_field, p_old, p_new, p_actor);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Variantes: se actualizan en el lugar (los ids no cambian) para no romper los variant_id que guarda el carrito.
-- ---------------------------------------------------------------------------
create function public.admin_catalog_apply_variants(p_product uuid, p_attribute text, p_variants jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_attr text;
  v_item record;
  v_seen text[] := '{}'::text[];
  v_ids uuid[] := '{}'::uuid[];
  v_id uuid;
  v_value text;
  v_key text;
begin
  if p_variants is null then
    return;
  end if;
  if jsonb_typeof(p_variants) <> 'array' or jsonb_array_length(p_variants) > 50 then
    raise exception 'catalogo_datos_invalidos';
  end if;
  if jsonb_array_length(p_variants) = 0 then
    delete from public.product_variants where product_id = p_product;
    return;
  end if;

  v_attr := public.admin_catalog_text(p_attribute, 60, true);

  -- Validación completa antes de tocar nada.
  for v_item in select e, n from jsonb_array_elements(p_variants) with ordinality as t(e, n) loop
    if jsonb_typeof(v_item.e) <> 'object' then
      raise exception 'catalogo_datos_invalidos';
    end if;
    v_value := public.admin_catalog_text(v_item.e ->> 'value', 60, true);
    v_key := lower(btrim(v_value));
    if v_key = any (v_seen) then
      raise exception 'catalogo_variante_repetida';
    end if;
    v_seen := v_seen || v_key;
    v_id := public.admin_catalog_uuid(v_item.e ->> 'id');
    if v_item.e ? 'id' and jsonb_typeof(v_item.e -> 'id') <> 'null' and v_id is null then
      raise exception 'catalogo_datos_invalidos';
    end if;
    if v_id is not null then
      if v_id = any (v_ids) or not exists (select 1 from public.product_variants x where x.id = v_id and x.product_id = p_product) then
        raise exception 'catalogo_datos_invalidos';
      end if;
      v_ids := v_ids || v_id;
    end if;
    perform public.admin_catalog_bool(v_item.e, 'is_available', true);
  end loop;

  delete from public.product_variants where product_id = p_product and not (id = any (v_ids));

  -- Los renombres cruzados (A -> B y B -> A) chocarían con la unicidad: primero valores temporales.
  update public.product_variants set value = '~' || id::text where id = any (v_ids);

  for v_item in select e, n from jsonb_array_elements(p_variants) with ordinality as t(e, n) loop
    v_value := public.admin_catalog_text(v_item.e ->> 'value', 60, true);
    v_id := public.admin_catalog_uuid(v_item.e ->> 'id');
    if v_id is not null then
      update public.product_variants
      set attribute_name = v_attr,
          value = v_value,
          is_available = public.admin_catalog_bool(v_item.e, 'is_available', true),
          sort_order = v_item.n::integer
      where id = v_id;
    else
      insert into public.product_variants (product_id, attribute_name, value, is_available, sort_order)
      values (p_product, v_attr, v_value, public.admin_catalog_bool(v_item.e, 'is_available', true), v_item.n::integer);
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Fotos del producto: lista ordenada [{ path, alt }], máximo 5. Cada ruta es una foto ya asociada a ese producto o una
-- reserva PENDING del mismo actor, verificada, cuyo objeto en storage.objects sigue coincidiendo con lo verificado.
-- ---------------------------------------------------------------------------
create function public.admin_catalog_apply_photos(p_actor uuid, p_product uuid, p_photos jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item record;
  v_paths text[] := '{}'::text[];
  v_path text;
  v_alt text;
  v_upload public.product_image_uploads;
  v_meta jsonb;
begin
  if p_photos is null then
    return;
  end if;
  if jsonb_typeof(p_photos) <> 'array' then
    raise exception 'catalogo_datos_invalidos';
  end if;
  if jsonb_array_length(p_photos) > 5 then
    raise exception 'catalogo_demasiadas_fotos';
  end if;

  for v_item in select e, n from jsonb_array_elements(p_photos) with ordinality as t(e, n) loop
    if jsonb_typeof(v_item.e) <> 'object' then
      raise exception 'catalogo_datos_invalidos';
    end if;
    v_path := v_item.e ->> 'path';
    -- Una foto ya asociada a este producto se acepta tal cual (puede venir de datos anteriores a esta feature); una nueva
    -- exige la forma productos/<uuid>.<ext>.
    if v_path is null
       or not (exists (select 1 from public.product_images i where i.product_id = p_product and i.path = v_path)
               or public.admin_catalog_photo_path_ok(v_path)) then
      raise exception 'catalogo_foto_invalida';
    end if;
    if v_path = any (v_paths) then
      raise exception 'catalogo_datos_invalidos';
    end if;
    v_paths := v_paths || v_path;
    perform public.admin_catalog_text(v_item.e ->> 'alt', 160, false);

    if not exists (select 1 from public.product_images i where i.product_id = p_product and i.path = v_path) then
      select * into v_upload
      from public.product_image_uploads u
      where u.path = v_path and u.status = 'PENDING' and u.admin_user_id = p_actor;
      if not found or v_upload.verified_at is null then
        raise exception 'catalogo_foto_no_subida';
      end if;
      select o.metadata into v_meta from storage.objects o where o.bucket_id = 'product-images' and o.name = v_path;
      if not found then
        raise exception 'catalogo_foto_no_subida';
      end if;
      if public.admin_catalog_norm_etag(v_meta ->> 'eTag') is distinct from public.admin_catalog_norm_etag(v_upload.verified_etag)
         or (v_meta ->> 'size')::bigint is distinct from v_upload.verified_size then
        raise exception 'catalogo_foto_modificada';
      end if;
    end if;
  end loop;

  -- Fotos quitadas: el archivo se borra después, desde la cola de borrado.
  insert into public.product_image_uploads (path, admin_user_id, product_id, status)
  select i.path, p_actor, p_product, 'DELETE'
  from public.product_images i
  where i.product_id = p_product
    and not (i.path = any (v_paths))
    and public.admin_catalog_photo_path_ok(i.path)
  on conflict (path) do update set status = 'DELETE';

  delete from public.product_images where product_id = p_product and not (path = any (v_paths));

  for v_item in select e, n from jsonb_array_elements(p_photos) with ordinality as t(e, n) loop
    v_path := v_item.e ->> 'path';
    v_alt := public.admin_catalog_text(v_item.e ->> 'alt', 160, false);
    insert into public.product_images (product_id, path, alt_text, sort_order)
    values (p_product, v_path, v_alt, v_item.n::integer)
    on conflict (path) do update set alt_text = excluded.alt_text, sort_order = excluded.sort_order;
  end loop;

  -- Las reservas usadas dejan de existir: la foto ya está asociada.
  delete from public.product_image_uploads where path = any (v_paths) and status = 'PENDING';

  update public.products p
  set image_path = (select i.path from public.product_images i where i.product_id = p_product order by i.sort_order limit 1),
      updated_at = now()
  where p.id = p_product;
end;
$$;

-- ---------------------------------------------------------------------------
-- Escritura de los datos de un producto (alta, edición y cambio de precios). Quien la llama ya verificó el permiso base
-- (alta: Productos y Precios -> Crear; edición: Productos -> Editar; precios: Precios -> Editar). Acá se exige además
-- Precios -> Editar cuando una edición cambia precio, oferta o costo.
-- Presencia de clave: una clave ausente no cambia el dato; presente con null lo quita (oferta, costo, textos opcionales).
-- ---------------------------------------------------------------------------
create function public.admin_catalog_write_product(
  p_actor uuid,
  p_perms text[],
  p_product_id uuid,
  p_data jsonb,
  p_confirm_loss boolean,
  p_mode text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_create boolean := p_mode = 'create';
  v_old public.products;
  v_old_cost numeric;
  v_id uuid;
  v_name text;
  v_category uuid;
  v_description text;
  v_brand text;
  v_sku text;
  v_isbn text;
  v_barcode text;
  v_author text;
  v_publisher text;
  v_vat numeric;
  v_price numeric;
  v_promo numeric;
  v_cost numeric;
  v_cost_present boolean;
  v_price_changes boolean;
  v_promo_changes boolean;
  v_cost_changes boolean;
  v_available boolean;
  v_published boolean;
  v_featured boolean;
  v_featured_order integer;
  v_new boolean;
  v_effective numeric;
  v_slug text;
  v_try integer;
  v_constraint text;
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'catalogo_datos_invalidos';
  end if;

  if not v_create then
    select * into v_old from public.products where id = p_product_id for update;
    if not found then
      raise exception 'admin_no_encontrado';
    end if;
    select pc.cost into v_old_cost from public.product_costs pc where pc.product_id = p_product_id;
  end if;

  -- Precio, oferta y costo
  if v_create or p_data ? 'price' then
    v_price := public.admin_catalog_money(p_data, 'price', 'catalogo_precio_invalido');
    if v_price is null then
      raise exception 'catalogo_precio_invalido';
    end if;
  else
    v_price := v_old.price;
  end if;
  if p_data ? 'promo_price' then
    v_promo := public.admin_catalog_money(p_data, 'promo_price', 'catalogo_oferta_invalida');
  else
    v_promo := v_old.promo_price;
  end if;
  v_cost_present := p_data ? 'cost';
  if v_cost_present then
    v_cost := public.admin_catalog_money(p_data, 'cost', 'catalogo_costo_invalido');
  else
    v_cost := v_old_cost;
  end if;

  v_price_changes := not v_create and (p_data ? 'price') and v_price <> v_old.price;
  v_promo_changes := not v_create and (p_data ? 'promo_price') and v_promo is distinct from v_old.promo_price;
  v_cost_changes := case when v_create then v_cost is not null else v_cost_present and v_cost is distinct from v_old_cost end;

  -- Cualquier clave cost presente exige Precios -> Editar (aunque coincida): el valor guardado no es un oráculo del costo.
  if not v_create and (v_price_changes or v_promo_changes or v_cost_present) then
    perform public.admin_catalog_need(p_perms, 'PRICES:EDIT');
  end if;

  if (v_create or v_price_changes or v_promo_changes) and v_promo is not null and v_promo >= v_price then
    if v_create or v_promo_changes then
      raise exception 'catalogo_oferta_invalida';
    end if;
    raise exception 'catalogo_precio_menor_oferta';
  end if;

  v_effective := case when v_promo is not null and v_promo < v_price then v_promo else v_price end;
  if (v_create or v_price_changes or v_promo_changes or v_cost_changes)
     and v_cost is not null and v_effective < v_cost and not coalesce(p_confirm_loss, false) then
    raise exception 'catalogo_precio_bajo_costo' using detail = (v_cost - v_effective)::text;
  end if;

  -- Resto de los campos
  if v_create or p_data ? 'name' then
    v_name := public.admin_catalog_text(p_data ->> 'name', 200, true);
  else
    v_name := v_old.name;
  end if;
  if v_create or p_data ? 'category_id' then
    v_category := public.admin_catalog_uuid(p_data ->> 'category_id');
    if v_category is null or not exists (select 1 from public.categories c where c.id = v_category and c.is_active) then
      raise exception 'catalogo_categoria_inactiva';
    end if;
  else
    v_category := v_old.category_id;
  end if;
  v_description := case when p_data ? 'description' then public.admin_catalog_text(p_data ->> 'description', 2000, false, true) else v_old.description end;
  v_brand := case when p_data ? 'brand' then public.admin_catalog_text(p_data ->> 'brand', 80) else v_old.brand end;
  v_sku := case when p_data ? 'sku' then public.admin_catalog_text(p_data ->> 'sku', 60) else v_old.sku end;
  v_isbn := case when p_data ? 'isbn' then public.admin_catalog_isbn(p_data ->> 'isbn') else v_old.isbn end;
  if p_data ? 'barcode' then
    v_barcode := public.admin_catalog_text(p_data ->> 'barcode', 32);
    if v_barcode is not null and v_barcode !~ '^[A-Za-z0-9]{1,32}$' then
      raise exception 'catalogo_datos_invalidos';
    end if;
  else
    v_barcode := v_old.barcode;
  end if;
  v_author := case when p_data ? 'author' then public.admin_catalog_text(p_data ->> 'author', 120) else v_old.author end;
  v_publisher := case when p_data ? 'publisher' then public.admin_catalog_text(p_data ->> 'publisher', 120) else v_old.publisher end;
  v_vat := public.admin_catalog_vat(p_data, case when v_create then 21 else v_old.vat_rate end);
  v_available := public.admin_catalog_bool(p_data, 'is_available', case when v_create then true else v_old.is_available end);
  v_published := public.admin_catalog_bool(p_data, 'is_published', case when v_create then false else v_old.is_published end);
  v_featured := public.admin_catalog_bool(p_data, 'is_featured', case when v_create then false else v_old.is_featured end);
  v_new := public.admin_catalog_bool(p_data, 'is_new', case when v_create then false else v_old.is_new end);
  if p_data ? 'featured_order' then
    if jsonb_typeof(p_data -> 'featured_order') = 'null' then
      v_featured_order := null;
    elsif jsonb_typeof(p_data -> 'featured_order') = 'number'
          and (p_data ->> 'featured_order')::numeric = trunc((p_data ->> 'featured_order')::numeric)
          and (p_data ->> 'featured_order')::numeric between 1 and 9999 then
      v_featured_order := (p_data ->> 'featured_order')::integer;
    else
      raise exception 'catalogo_datos_invalidos';
    end if;
  elsif v_create then
    v_featured_order := null;
  else
    v_featured_order := v_old.featured_order;
  end if;
  if not v_featured then
    v_featured_order := null;
  end if;

  if v_create then
    for v_try in 1..5 loop
      v_slug := public.admin_catalog_unique_slug(v_name, 'product');
      begin
        insert into public.products (
          slug, name, brand, description, sku, isbn, barcode, author, publisher, category_id, price, promo_price,
          vat_rate, is_published, is_available, is_featured, featured_order, is_new
        ) values (
          v_slug, v_name, v_brand, v_description, v_sku, v_isbn, v_barcode, v_author, v_publisher, v_category, v_price, v_promo,
          v_vat, v_published, v_available, v_featured, v_featured_order, v_new
        ) returning id into v_id;
        exit;
      exception when unique_violation then
        get stacked diagnostics v_constraint = constraint_name;
        if v_constraint = 'products_sku_unico' then
          raise exception 'catalogo_sku_duplicado';
        end if;
        if v_try >= 5 then
          raise;
        end if;
      end;
    end loop;

    if v_cost is not null then
      insert into public.product_costs (product_id, cost) values (v_id, v_cost);
    end if;
    perform public.admin_catalog_record_change(p_actor, v_id, 'PRICE', null, v_price);
    perform public.admin_catalog_record_change(p_actor, v_id, 'PROMO_PRICE', null, v_promo);
    perform public.admin_catalog_record_change(p_actor, v_id, 'COST', null, v_cost);
    return v_id;
  end if;

  begin
    update public.products
    set name = v_name,
        category_id = v_category,
        description = v_description,
        brand = v_brand,
        sku = v_sku,
        isbn = v_isbn,
        barcode = v_barcode,
        author = v_author,
        publisher = v_publisher,
        vat_rate = v_vat,
        price = v_price,
        promo_price = v_promo,
        is_published = v_published,
        is_available = v_available,
        is_featured = v_featured,
        featured_order = v_featured_order,
        is_new = v_new,
        updated_at = now()
    where id = p_product_id;
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'products_sku_unico' then
      raise exception 'catalogo_sku_duplicado';
    end if;
    raise;
  end;

  if v_cost_present then
    if v_cost is null then
      delete from public.product_costs where product_id = p_product_id;
    else
      insert into public.product_costs (product_id, cost) values (p_product_id, v_cost)
      on conflict (product_id) do update set cost = excluded.cost, updated_at = now();
    end if;
  end if;
  perform public.admin_catalog_record_change(p_actor, p_product_id, 'PRICE', v_old.price, v_price);
  perform public.admin_catalog_record_change(p_actor, p_product_id, 'PROMO_PRICE', v_old.promo_price, v_promo);
  perform public.admin_catalog_record_change(p_actor, p_product_id, 'COST', v_old_cost, v_cost);
  return p_product_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Productos
-- ---------------------------------------------------------------------------
create function public.admin_catalog_create_product(
  p_actor uuid,
  p_data jsonb,
  p_attribute text default null,
  p_variants jsonb default null,
  p_photos jsonb default null,
  p_confirm_loss boolean default false
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perms text[];
  v_id uuid;
begin
  v_perms := public.admin_catalog_actor_permissions(p_actor);
  perform public.admin_catalog_need(v_perms, 'PRODUCTS:CREATE');
  perform public.admin_catalog_need(v_perms, 'PRICES:CREATE');

  v_id := public.admin_catalog_write_product(p_actor, v_perms, null, p_data, p_confirm_loss, 'create');
  perform public.admin_catalog_apply_variants(v_id, p_attribute, p_variants);
  perform public.admin_catalog_apply_photos(p_actor, v_id, p_photos);
  perform public.admin_write_audit(p_actor, 'PRODUCT_CREATE', 'PRODUCT', v_id, null, public.admin_catalog_product_json(v_id));
  return v_id;
end;
$$;

create function public.admin_catalog_update_product(
  p_actor uuid,
  p_product_id uuid,
  p_data jsonb,
  p_attribute text default null,
  p_variants jsonb default null,
  p_photos jsonb default null,
  p_confirm_loss boolean default false
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perms text[];
  v_before jsonb;
begin
  v_perms := public.admin_catalog_actor_permissions(p_actor);
  perform public.admin_catalog_need(v_perms, 'PRODUCTS:EDIT');

  -- Se bloquea la fila antes de leer el "antes" de la auditoría (write_product la vuelve a bloquear sin costo).
  perform 1 from public.products where id = p_product_id for update;
  if not found then
    raise exception 'admin_no_encontrado';
  end if;
  v_before := public.admin_catalog_product_json(p_product_id);

  perform public.admin_catalog_write_product(p_actor, v_perms, p_product_id, p_data, p_confirm_loss, 'update');
  perform public.admin_catalog_apply_variants(p_product_id, p_attribute, p_variants);
  perform public.admin_catalog_apply_photos(p_actor, p_product_id, p_photos);
  perform public.admin_write_audit(p_actor, 'PRODUCT_UPDATE', 'PRODUCT', p_product_id, v_before, public.admin_catalog_product_json(p_product_id));
end;
$$;

-- Acciones rápidas de la lista: disponible, publicado, destacado y novedad. Devuelve si la categoría está activa (D-17).
create function public.admin_catalog_set_product_flags(p_actor uuid, p_product_id uuid, p_flags jsonb)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perms text[];
  v_old public.products;
  v_available boolean;
  v_published boolean;
  v_featured boolean;
  v_new boolean;
  v_changed text[] := '{}'::text[];
  v_before jsonb;
  v_action text;
  v_has_variants boolean;
begin
  v_perms := public.admin_catalog_actor_permissions(p_actor);
  perform public.admin_catalog_need(v_perms, 'PRODUCTS:EDIT');
  if p_flags is null or jsonb_typeof(p_flags) <> 'object' then
    raise exception 'catalogo_datos_invalidos';
  end if;

  select * into v_old from public.products where id = p_product_id for update;
  if not found then
    raise exception 'admin_no_encontrado';
  end if;

  v_available := public.admin_catalog_bool(p_flags, 'is_available', v_old.is_available);
  v_published := public.admin_catalog_bool(p_flags, 'is_published', v_old.is_published);
  v_featured := public.admin_catalog_bool(p_flags, 'is_featured', v_old.is_featured);
  v_new := public.admin_catalog_bool(p_flags, 'is_new', v_old.is_new);

  if v_available is distinct from v_old.is_available then
    select exists (select 1 from public.product_variants v where v.product_id = p_product_id) into v_has_variants;
    if v_has_variants then
      raise exception 'catalogo_tiene_variantes';
    end if;
    v_changed := array_append(v_changed, 'PRODUCT_AVAILABILITY_CHANGE');
  end if;
  if v_published is distinct from v_old.is_published then
    v_changed := array_append(v_changed, 'PRODUCT_PUBLISH_CHANGE');
  end if;
  if v_featured is distinct from v_old.is_featured then
    v_changed := array_append(v_changed, 'PRODUCT_FEATURED_CHANGE');
  end if;
  if v_new is distinct from v_old.is_new then
    v_changed := array_append(v_changed, 'PRODUCT_NEW_CHANGE');
  end if;

  if cardinality(v_changed) > 0 then
    v_before := public.admin_catalog_product_json(p_product_id);
    update public.products
    set is_available = v_available,
        is_published = v_published,
        is_featured = v_featured,
        featured_order = case when v_featured then v_old.featured_order else null end,
        is_new = v_new,
        updated_at = now()
    where id = p_product_id;
    v_action := case when cardinality(v_changed) = 1 then v_changed[1] else 'PRODUCT_UPDATE' end;
    perform public.admin_write_audit(p_actor, v_action, 'PRODUCT', p_product_id, v_before, public.admin_catalog_product_json(p_product_id));
  end if;

  return (select c.is_active from public.categories c where c.id = v_old.category_id);
end;
$$;

-- Cambio de precio y oferta desde el diálogo de la lista (Precios -> Editar).
create function public.admin_catalog_change_prices(p_actor uuid, p_product_id uuid, p_data jsonb, p_confirm_loss boolean default false)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perms text[];
  v_data jsonb := '{}'::jsonb;
  v_before jsonb;
begin
  v_perms := public.admin_catalog_actor_permissions(p_actor);
  perform public.admin_catalog_need(v_perms, 'PRICES:EDIT');
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'catalogo_datos_invalidos';
  end if;
  if p_data ? 'price' then
    v_data := v_data || jsonb_build_object('price', p_data -> 'price');
  end if;
  if p_data ? 'promo_price' then
    v_data := v_data || jsonb_build_object('promo_price', p_data -> 'promo_price');
  end if;

  perform 1 from public.products where id = p_product_id for update;
  if not found then
    raise exception 'admin_no_encontrado';
  end if;
  v_before := public.admin_catalog_product_json(p_product_id);
  perform public.admin_catalog_write_product(p_actor, v_perms, p_product_id, v_data, p_confirm_loss, 'prices');
  perform public.admin_write_audit(p_actor, 'PRODUCT_UPDATE', 'PRODUCT', p_product_id, v_before, public.admin_catalog_product_json(p_product_id));
end;
$$;

-- Deshabilitar y rehabilitar: la publicación no se toca, así que rehabilitar la restituye. Devuelve si la categoría está activa.
create function public.admin_catalog_set_product_active(p_actor uuid, p_product_id uuid, p_active boolean)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perms text[];
  v_old public.products;
  v_before jsonb;
begin
  v_perms := public.admin_catalog_actor_permissions(p_actor);
  perform public.admin_catalog_need(v_perms, 'PRODUCTS:DELETE');
  if p_active is null then
    raise exception 'catalogo_datos_invalidos';
  end if;

  select * into v_old from public.products where id = p_product_id for update;
  if not found then
    raise exception 'admin_no_encontrado';
  end if;

  if p_active is distinct from v_old.is_active then
    v_before := public.admin_catalog_product_json(p_product_id);
    update public.products set is_active = p_active, updated_at = now() where id = p_product_id;
    perform public.admin_write_audit(
      p_actor, case when p_active then 'PRODUCT_ENABLE' else 'PRODUCT_DISABLE' end,
      'PRODUCT', p_product_id, v_before, public.admin_catalog_product_json(p_product_id)
    );
  end if;
  return (select c.is_active from public.categories c where c.id = v_old.category_id);
end;
$$;

-- Eliminación definitiva: solo si el producto nunca estuvo en un pedido. El bloqueo de fila hace esperar a un create_order
-- simultáneo (su clave foránea necesita bloquear la misma fila).
create function public.admin_catalog_delete_product(p_actor uuid, p_product_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perms text[];
  v_before jsonb;
begin
  v_perms := public.admin_catalog_actor_permissions(p_actor);
  perform public.admin_catalog_need(v_perms, 'PRODUCTS:DELETE');

  perform 1 from public.products where id = p_product_id for update;
  if not found then
    raise exception 'admin_no_encontrado';
  end if;
  if exists (select 1 from public.order_items oi where oi.product_id = p_product_id) then
    raise exception 'catalogo_producto_con_pedidos';
  end if;

  v_before := public.admin_catalog_product_json(p_product_id);

  insert into public.product_image_uploads (path, admin_user_id, product_id, status)
  select i.path, p_actor, p_product_id, 'DELETE'
  from public.product_images i
  where i.product_id = p_product_id and public.admin_catalog_photo_path_ok(i.path)
  on conflict (path) do update set status = 'DELETE';

  delete from public.products where id = p_product_id;
  perform public.admin_write_audit(p_actor, 'PRODUCT_DELETE', 'PRODUCT', p_product_id, v_before, null);
end;
$$;

-- ---------------------------------------------------------------------------
-- Categorías
-- ---------------------------------------------------------------------------
create function public.admin_catalog_create_category(p_actor uuid, p_name text, p_icon text default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perms text[];
  v_name text;
  v_icon text;
  v_id uuid;
  v_slug text;
  v_try integer;
  v_constraint text;
begin
  v_perms := public.admin_catalog_actor_permissions(p_actor);
  perform public.admin_catalog_need(v_perms, 'CATEGORIES:CREATE');
  v_name := public.admin_catalog_text(p_name, 60, true);
  v_icon := public.admin_catalog_text(p_icon, 16);

  perform pg_advisory_xact_lock(2026120502);

  for v_try in 1..5 loop
    v_slug := public.admin_catalog_unique_slug(v_name, 'category');
    begin
      insert into public.categories (slug, name, icon, sort_order)
      values (v_slug, v_name, v_icon, coalesce((select max(c.sort_order) from public.categories c), 0) + 1)
      returning id into v_id;
      exit;
    exception when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint = 'categories_name_unico' then
        raise exception 'catalogo_categoria_duplicada';
      end if;
      if v_try >= 5 then
        raise;
      end if;
    end;
  end loop;

  perform public.admin_write_audit(p_actor, 'CATEGORY_CREATE', 'CATEGORY', v_id, null, public.admin_catalog_category_json(v_id));
  return v_id;
end;
$$;

create function public.admin_catalog_update_category(p_actor uuid, p_category_id uuid, p_name text, p_icon text default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perms text[];
  v_name text;
  v_icon text;
  v_before jsonb;
  v_constraint text;
begin
  v_perms := public.admin_catalog_actor_permissions(p_actor);
  perform public.admin_catalog_need(v_perms, 'CATEGORIES:EDIT');
  v_name := public.admin_catalog_text(p_name, 60, true);
  v_icon := public.admin_catalog_text(p_icon, 16);

  perform 1 from public.categories where id = p_category_id for update;
  if not found then
    raise exception 'admin_no_encontrado';
  end if;
  v_before := public.admin_catalog_category_json(p_category_id);

  begin
    update public.categories set name = v_name, icon = v_icon where id = p_category_id;
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'categories_name_unico' then
      raise exception 'catalogo_categoria_duplicada';
    end if;
    raise;
  end;

  perform public.admin_write_audit(p_actor, 'CATEGORY_UPDATE', 'CATEGORY', p_category_id, v_before, public.admin_catalog_category_json(p_category_id));
end;
$$;

-- Subir o bajar una posición (p_direction: 'UP' o 'DOWN'). Renumera de 1 a N bajo un lock propio y acotado.
create function public.admin_catalog_move_category(p_actor uuid, p_category_id uuid, p_direction text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perms text[];
  v_position integer;
  v_neighbor_id uuid;
  v_before jsonb;
begin
  v_perms := public.admin_catalog_actor_permissions(p_actor);
  perform public.admin_catalog_need(v_perms, 'CATEGORIES:EDIT');
  if p_direction not in ('UP', 'DOWN') then
    raise exception 'catalogo_datos_invalidos';
  end if;

  perform pg_advisory_xact_lock(2026120502);

  if not exists (select 1 from public.categories where id = p_category_id) then
    raise exception 'admin_no_encontrado';
  end if;

  update public.categories c
  set sort_order = o.rn
  from (select id, row_number() over (order by sort_order, name, id)::integer as rn from public.categories) o
  where c.id = o.id and c.sort_order <> o.rn;

  v_before := public.admin_catalog_category_json(p_category_id);
  select sort_order into v_position from public.categories where id = p_category_id;
  select id into v_neighbor_id
  from public.categories
  where sort_order = case when p_direction = 'UP' then v_position - 1 else v_position + 1 end;

  if v_neighbor_id is null then
    return;
  end if;

  update public.categories
  set sort_order = case when id = p_category_id then case when p_direction = 'UP' then v_position - 1 else v_position + 1 end else v_position end
  where id in (p_category_id, v_neighbor_id);

  perform public.admin_write_audit(p_actor, 'CATEGORY_REORDER', 'CATEGORY', p_category_id, v_before, public.admin_catalog_category_json(p_category_id));
end;
$$;

create function public.admin_catalog_set_category_active(p_actor uuid, p_category_id uuid, p_active boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perms text[];
  v_old public.categories;
  v_before jsonb;
begin
  v_perms := public.admin_catalog_actor_permissions(p_actor);
  perform public.admin_catalog_need(v_perms, 'CATEGORIES:DELETE');
  if p_active is null then
    raise exception 'catalogo_datos_invalidos';
  end if;

  select * into v_old from public.categories where id = p_category_id for update;
  if not found then
    raise exception 'admin_no_encontrado';
  end if;
  if p_active is distinct from v_old.is_active then
    v_before := public.admin_catalog_category_json(p_category_id);
    update public.categories set is_active = p_active where id = p_category_id;
    perform public.admin_write_audit(
      p_actor, case when p_active then 'CATEGORY_ENABLE' else 'CATEGORY_DISABLE' end,
      'CATEGORY', p_category_id, v_before, public.admin_catalog_category_json(p_category_id)
    );
  end if;
end;
$$;

create function public.admin_catalog_delete_category(p_actor uuid, p_category_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perms text[];
  v_before jsonb;
begin
  v_perms := public.admin_catalog_actor_permissions(p_actor);
  perform public.admin_catalog_need(v_perms, 'CATEGORIES:DELETE');

  perform 1 from public.categories where id = p_category_id for update;
  if not found then
    raise exception 'admin_no_encontrado';
  end if;
  if exists (select 1 from public.products p where p.category_id = p_category_id) then
    raise exception 'catalogo_categoria_con_productos';
  end if;

  v_before := public.admin_catalog_category_json(p_category_id);
  delete from public.categories where id = p_category_id;
  perform public.admin_write_audit(p_actor, 'CATEGORY_DELETE', 'CATEGORY', p_category_id, v_before, null);
end;
$$;

-- ---------------------------------------------------------------------------
-- Reservas de subida de fotos
-- ---------------------------------------------------------------------------
create function public.admin_catalog_need_photo_permission(p_perms text[])
returns void
language plpgsql
immutable
security invoker
set search_path = ''
as $$
begin
  if not ('PRODUCTS:CREATE' = any (p_perms) or 'PRODUCTS:EDIT' = any (p_perms)) then
    raise exception 'admin_sin_permiso';
  end if;
end;
$$;

-- Emite la ruta productos/<uuid>.<ext> (la genera la base). Máximo 5 reservas pendientes por sesión de edición y 10 por persona.
create function public.admin_catalog_issue_upload(p_actor uuid, p_session uuid, p_product_id uuid, p_ext text)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perms text[];
  v_path text;
begin
  v_perms := public.admin_catalog_actor_permissions(p_actor);
  perform public.admin_catalog_need_photo_permission(v_perms);
  if p_session is null or p_ext is null or p_ext not in ('jpg', 'png', 'webp') then
    raise exception 'catalogo_datos_invalidos';
  end if;

  if (select count(*) from public.product_image_uploads u where u.admin_user_id = p_actor and u.status = 'PENDING') >= 10 then
    raise exception 'catalogo_demasiadas_subidas';
  end if;
  if (select count(*) from public.product_image_uploads u
      where u.admin_user_id = p_actor and u.status = 'PENDING' and u.session_id = p_session) >= 5 then
    raise exception 'catalogo_demasiadas_fotos';
  end if;

  v_path := 'productos/' || gen_random_uuid()::text || '.' || p_ext;
  insert into public.product_image_uploads (path, admin_user_id, session_id, product_id, status)
  values (v_path, p_actor, p_session, p_product_id, 'PENDING');
  return v_path;
end;
$$;

-- Resuelve la reserva PENDING del mismo actor y devuelve el path canónico. Una reserva ajena o inexistente es "no encontrada".
create function public.admin_catalog_resolve_upload(p_actor uuid, p_path text)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perms text[];
  v_upload public.product_image_uploads;
begin
  v_perms := public.admin_catalog_actor_permissions(p_actor);
  perform public.admin_catalog_need_photo_permission(v_perms);
  if not public.admin_catalog_photo_path_ok(p_path) then
    raise exception 'catalogo_foto_invalida';
  end if;
  select * into v_upload
  from public.product_image_uploads u
  where u.path = p_path and u.admin_user_id = p_actor and u.status = 'PENDING';
  if not found then
    raise exception 'admin_no_encontrado';
  end if;
  return v_upload.path;
end;
$$;

-- Confirma una subida: el etag y el tamaño informados tienen que coincidir con los de storage.objects; los guarda en la reserva.
create function public.admin_catalog_confirm_upload(p_actor uuid, p_path text, p_etag text, p_size bigint)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_path text;
  v_meta jsonb;
begin
  v_path := public.admin_catalog_resolve_upload(p_actor, p_path);

  select o.metadata into v_meta from storage.objects o where o.bucket_id = 'product-images' and o.name = v_path;
  if not found then
    raise exception 'catalogo_foto_no_subida';
  end if;
  if p_etag is null or p_size is null
     or public.admin_catalog_norm_etag(v_meta ->> 'eTag') is distinct from public.admin_catalog_norm_etag(p_etag)
     or (v_meta ->> 'size')::bigint is distinct from p_size then
    raise exception 'catalogo_foto_modificada';
  end if;

  update public.product_image_uploads
  set verified_at = now(),
      verified_size = p_size,
      verified_etag = public.admin_catalog_norm_etag(p_etag)
  where path = v_path;
end;
$$;

-- Descarta una reserva propia: pasa a DELETE y devuelve el path canónico para que el servidor borre el archivo.
create function public.admin_catalog_discard_upload(p_actor uuid, p_path text)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_path text;
begin
  v_path := public.admin_catalog_resolve_upload(p_actor, p_path);
  update public.product_image_uploads set status = 'DELETE' where path = v_path;
  return v_path;
end;
$$;

-- Reservas PENDING vencidas (más de 3 horas; la URL firmada vale 2) pasan a DELETE. Devuelve cuántas.
create function public.admin_catalog_sweep_uploads(p_older_than interval default interval '3 hours')
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.product_image_uploads
  set status = 'DELETE'
  where status = 'PENDING' and requested_at < now() - p_older_than;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Borra de la cola las filas DELETE cuyo archivo ya se borró en Storage.
create function public.admin_catalog_purge_uploads(p_paths text[])
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.product_image_uploads where status = 'DELETE' and path = any (coalesce(p_paths, '{}'::text[]));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Planilla: aplica un lote (hasta 50 filas). Cada fila corre en su propia subtransacción: un error no revierte las demás.
-- Fila: { line, sku, data } con las claves de la fila por presencia (celda vacía = clave ausente; "sin oferta" = promo_price
-- null); la categoría llega por nombre en data.category. Deja una fila de auditoría PRODUCT_IMPORT por lote.
-- ---------------------------------------------------------------------------
create function public.admin_catalog_import_apply(p_actor uuid, p_import_id uuid, p_rows jsonb, p_confirm_loss boolean default true)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_perms text[];
  v_row record;
  v_sku text;
  v_data jsonb;
  v_category_name text;
  v_category uuid;
  v_product public.products;
  v_id uuid;
  v_before jsonb;
  v_created integer := 0;
  v_updated integer := 0;
  v_errors jsonb := '[]'::jsonb;
  v_message text;
  v_detail text;
begin
  v_perms := public.admin_catalog_actor_permissions(p_actor);
  if p_import_id is null or p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 50 then
    raise exception 'catalogo_planilla_invalida';
  end if;
  if not ('PRODUCTS:CREATE' = any (v_perms) or 'PRODUCTS:EDIT' = any (v_perms)) then
    raise exception 'admin_sin_permiso';
  end if;

  for v_row in select e, n from jsonb_array_elements(p_rows) with ordinality as t(e, n) loop
    begin
      if jsonb_typeof(v_row.e) <> 'object' or jsonb_typeof(v_row.e -> 'data') <> 'object' then
        raise exception 'catalogo_planilla_invalida';
      end if;
      v_sku := public.admin_catalog_text(v_row.e ->> 'sku', 60, true);
      v_data := v_row.e -> 'data';

      if v_data ? 'category' then
        v_category_name := lower(btrim(coalesce(v_data ->> 'category', '')));
        select c.id into v_category from public.categories c where c.is_active and lower(btrim(c.name)) = v_category_name;
        if v_category is null then
          raise exception 'catalogo_categoria_inactiva';
        end if;
        v_data := (v_data - 'category') || jsonb_build_object('category_id', v_category);
      end if;
      v_data := v_data - 'sku';

      select * into v_product from public.products p where lower(btrim(p.sku)) = lower(v_sku) for update;
      if found then
        perform public.admin_catalog_need(v_perms, 'PRODUCTS:EDIT');
        v_before := public.admin_catalog_product_json(v_product.id);
        perform public.admin_catalog_write_product(p_actor, v_perms, v_product.id, v_data, p_confirm_loss, 'update');
        perform public.admin_write_audit(p_actor, 'PRODUCT_UPDATE', 'PRODUCT', v_product.id, v_before, public.admin_catalog_product_json(v_product.id));
        v_updated := v_updated + 1;
      else
        perform public.admin_catalog_need(v_perms, 'PRODUCTS:CREATE');
        perform public.admin_catalog_need(v_perms, 'PRICES:CREATE');
        v_id := public.admin_catalog_write_product(p_actor, v_perms, null, v_data || jsonb_build_object('sku', v_sku), p_confirm_loss, 'create');
        perform public.admin_write_audit(p_actor, 'PRODUCT_CREATE', 'PRODUCT', v_id, null, public.admin_catalog_product_json(v_id));
        v_created := v_created + 1;
      end if;
    exception when others then
      get stacked diagnostics v_message = message_text, v_detail = pg_exception_detail;
      v_errors := v_errors || jsonb_build_object(
        'line', v_row.e -> 'line',
        'code', case when v_message ~ '^(admin|catalogo)_' then v_message else 'desconocido' end,
        'detail', v_detail
      );
    end;
  end loop;

  perform public.admin_write_audit(
    p_actor, 'PRODUCT_IMPORT', 'PRODUCT_IMPORT', p_import_id, null,
    jsonb_build_object('created', v_created, 'updated', v_updated, 'errors', jsonb_array_length(v_errors))
  );
  return jsonb_build_object('created', v_created, 'updated', v_updated, 'errors', v_errors);
end;
$$;

-- ---------------------------------------------------------------------------
-- Privilegios: todas las funciones admin_catalog_* solo las ejecuta service_role
-- ---------------------------------------------------------------------------
do $$
declare
  v_function record;
begin
  for v_function in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'admin\_catalog\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', v_function.signature);
    execute format('grant execute on function %s to service_role', v_function.signature);
  end loop;
end;
$$;

commit;
