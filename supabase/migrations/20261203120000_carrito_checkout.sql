-- Feature carrito-checkout: compra como invitado (pago por transferencia + comprobante por WhatsApp).
-- (1) Columnas nuevas en settings: datos de transferencia y textos configurables (lectura pública, sin escritura pública).
-- (2) Secuencia del número de pedido (LB-1001, LB-1002, ...).
-- (3) Tablas customers, orders, order_items y withdrawal_requests.
-- (4) RLS habilitado SIN ninguna política: el público no tiene acceso de ningún tipo; solo escribe el servidor de Next
--     con la service role (lib/supabase/admin.ts).
-- (5) Función create_order: crea cliente, pedido e ítems en una sola transacción (security invoker, solo service_role).
-- No toca catalog_products ni las tablas del catálogo. Todo en una sola transacción.

begin;

-- ---------------------------------------------------------------------------
-- (1) settings: datos de transferencia (nulos por defecto) y textos con valor por defecto
-- ---------------------------------------------------------------------------
alter table public.settings
  add column transfer_alias text,
  add column transfer_cbu text,
  add column transfer_holder text,
  add column transfer_bank text,
  add column transfer_instructions text,
  add column whatsapp_proof_template text not null
    default 'Hola, hice el pedido {pedido} por {total}. Te envío el comprobante de la transferencia.',
  add column whatsapp_shipping_template text not null
    default 'Hola, quisiera consultar si pueden enviar mi compra.',
  add column pickup_text text not null
    default 'Retirás en el local una vez confirmada la transferencia. Te avisamos por WhatsApp cuándo podés acercarte.';

alter table public.settings
  add constraint settings_transfer_cbu_formato check (transfer_cbu ~ '^[0-9]{22}$'),
  add constraint settings_transfer_alias_largo check (char_length(transfer_alias) <= 60),
  add constraint settings_transfer_holder_largo check (char_length(transfer_holder) <= 120),
  add constraint settings_transfer_bank_largo check (char_length(transfer_bank) <= 120),
  add constraint settings_transfer_instructions_largo check (char_length(transfer_instructions) <= 500),
  add constraint settings_whatsapp_proof_template_valida
    check (char_length(btrim(whatsapp_proof_template)) > 0 and char_length(whatsapp_proof_template) <= 500),
  add constraint settings_whatsapp_shipping_template_valida
    check (char_length(btrim(whatsapp_shipping_template)) > 0 and char_length(whatsapp_shipping_template) <= 500),
  add constraint settings_pickup_text_valido
    check (char_length(btrim(pickup_text)) > 0 and char_length(pickup_text) <= 500);

comment on table public.settings is
  'Fila única con los datos públicos del comercio. Incluye los datos de transferencia (alias, CBU/CVU, titular, banco) y los textos de WhatsApp y retiro: son públicos por decisión del IA Maker (se muestran solo en /compra-exitosa). Los datos privados de clientes y pedidos viven en tablas sin acceso público.';
comment on column public.settings.transfer_cbu is 'CBU o CVU de 22 dígitos. Nulo si no está configurado.';
comment on column public.settings.whatsapp_proof_template is 'Plantilla del mensaje de comprobante. Marcadores: {pedido} y {total}.';
comment on column public.settings.whatsapp_shipping_template is 'Plantilla de la consulta de envío. En /compra-exitosa se agrega " (pedido {pedido})".';

-- ---------------------------------------------------------------------------
-- (2) Número de pedido correlativo: el primero es LB-1001
-- ---------------------------------------------------------------------------
create sequence public.order_number_seq start 1001;

-- ---------------------------------------------------------------------------
-- (3) Tablas
-- ---------------------------------------------------------------------------

-- Cliente != usuario: los compradores no tienen login (auth_user_id nulo). El email se guarda normalizado y es único.
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  first_name text not null,
  last_name text not null,
  email text not null,
  phone text not null,
  document_type text,
  document_number text,
  tax_condition text,
  business_name text,
  auth_user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customers_email_unico unique (email),
  constraint customers_email_normalizado check (email = lower(btrim(email))),
  constraint customers_email_largo check (char_length(email) between 3 and 254),
  constraint customers_first_name_largo check (char_length(first_name) between 1 and 60),
  constraint customers_last_name_largo check (char_length(last_name) between 1 and 60),
  constraint customers_phone_largo check (char_length(phone) between 1 and 30),
  constraint customers_documento_valido check (
    (document_type is null and document_number is null)
    or (document_type = 'DNI' and document_number ~ '^[0-9]{7,8}$')
    or (document_type = 'CUIT' and document_number ~ '^[0-9]{11}$')
  ),
  constraint customers_tax_condition_valida check (
    tax_condition is null
    or tax_condition in ('CONSUMIDOR_FINAL', 'MONOTRIBUTISTA', 'RESPONSABLE_INSCRIPTO', 'EXENTO')
  ),
  constraint customers_business_name_largo check (char_length(business_name) between 1 and 120)
);

comment on table public.customers is 'Compradores invitados. Sin acceso público: solo escribe el servidor (service role). Un cliente existente nunca se modifica desde una compra.';

-- Pedido: guarda una copia de los datos ingresados en esa compra (contact_* y billing_*), porque el cliente no se actualiza.
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null default ('LB-' || nextval('public.order_number_seq')::text),
  -- Enlace no adivinable de /compra-exitosa (122 bits de azar).
  public_token uuid not null default gen_random_uuid(),
  -- Clave de idempotencia que genera el navegador: doble clic y reintentos no crean dos pedidos.
  client_request_id uuid not null,
  customer_id uuid not null references public.customers (id),
  status text not null default 'NEW',
  subtotal numeric(12, 2) not null,
  total numeric(12, 2) not null,
  payment_method text not null default 'BANK_TRANSFER',
  payment_confirmed_at timestamptz,
  contact_first_name text not null,
  contact_last_name text not null,
  contact_email text not null,
  contact_phone text not null,
  billing_document_type text,
  billing_document_number text,
  billing_tax_condition text,
  billing_business_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_order_number_unico unique (order_number),
  constraint orders_public_token_unico unique (public_token),
  constraint orders_client_request_id_unico unique (client_request_id),
  constraint orders_order_number_formato check (order_number ~ '^LB-[0-9]+$'),
  constraint orders_status_valido check (status in ('NEW', 'COMPLETED', 'CANCELLED')),
  constraint orders_payment_method_valido check (payment_method = 'BANK_TRANSFER'),
  constraint orders_subtotal_positivo check (subtotal >= 0),
  constraint orders_total_igual_subtotal check (total = subtotal),
  constraint orders_contact_first_name_largo check (char_length(contact_first_name) between 1 and 60),
  constraint orders_contact_last_name_largo check (char_length(contact_last_name) between 1 and 60),
  constraint orders_contact_email_valido check (
    contact_email = lower(btrim(contact_email)) and char_length(contact_email) between 3 and 254
  ),
  constraint orders_contact_phone_largo check (char_length(contact_phone) between 1 and 30),
  constraint orders_billing_documento_valido check (
    (billing_document_type is null and billing_document_number is null)
    or (billing_document_type = 'DNI' and billing_document_number ~ '^[0-9]{7,8}$')
    or (billing_document_type = 'CUIT' and billing_document_number ~ '^[0-9]{11}$')
  ),
  constraint orders_billing_tax_condition_valida check (
    billing_tax_condition is null
    or billing_tax_condition in ('CONSUMIDOR_FINAL', 'MONOTRIBUTISTA', 'RESPONSABLE_INSCRIPTO', 'EXENTO')
  ),
  constraint orders_billing_business_name_largo check (char_length(billing_business_name) between 1 and 120)
);

create index orders_customer_id_idx on public.orders (customer_id);

comment on table public.orders is 'Pedidos de la tienda. Sin acceso público: solo escribe el servidor (service role) mediante create_order.';

-- Ítems del pedido: los snapshots son la fuente del historial (las FK al catálogo se anulan si el producto se borra).
-- unit_cost_snapshot existe y no se completa: el costo del producto lo agrega la feature de admin.
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  variant_id uuid references public.product_variants (id) on delete set null,
  product_name_snapshot text not null,
  sku_snapshot text,
  variant_attribute_snapshot text,
  variant_value_snapshot text,
  unit_cost_snapshot numeric(12, 2),
  unit_price numeric(12, 2) not null,
  quantity integer not null,
  subtotal numeric(12, 2) not null,
  constraint order_items_cantidad_valida check (quantity between 1 and 99),
  constraint order_items_precio_valido check (unit_price >= 0),
  constraint order_items_subtotal_coherente check (subtotal = unit_price * quantity),
  constraint order_items_nombre_largo check (char_length(product_name_snapshot) between 1 and 200)
);

create index order_items_order_id_idx on public.order_items (order_id);

comment on table public.order_items is 'Ítems de cada pedido con snapshot de nombre, SKU, variante y precio. Sin acceso público.';

-- Solicitudes del botón de arrepentimiento. No se vinculan con orders: la librería las revisa a mano.
create table public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  confirmation_code text not null,
  order_number_entered text not null,
  email text not null,
  reason text,
  created_at timestamptz not null default now(),
  constraint withdrawal_requests_codigo_unico unique (confirmation_code),
  constraint withdrawal_requests_codigo_formato check (confirmation_code ~ '^ARR-[A-Z2-9]{8}$'),
  constraint withdrawal_requests_pedido_largo check (char_length(order_number_entered) between 1 and 30),
  constraint withdrawal_requests_email_largo check (char_length(email) between 3 and 254),
  constraint withdrawal_requests_motivo_largo check (char_length(reason) <= 1000)
);

comment on table public.withdrawal_requests is 'Solicitudes de arrepentimiento con código de constancia. Sin acceso público.';

-- ---------------------------------------------------------------------------
-- (4) RLS habilitado sin políticas; sin privilegios para anon/authenticated; solo service_role
-- ---------------------------------------------------------------------------
alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.withdrawal_requests enable row level security;

-- auto_expose_new_tables otorga privilegios por defecto: se revocan todos.
revoke all on public.customers from anon, authenticated;
revoke all on public.orders from anon, authenticated;
revoke all on public.order_items from anon, authenticated;
revoke all on public.withdrawal_requests from anon, authenticated;
revoke all on sequence public.order_number_seq from public, anon, authenticated;

grant select, insert, update, delete on public.customers to service_role;
grant select, insert, update, delete on public.orders to service_role;
grant select, insert, update, delete on public.order_items to service_role;
grant select, insert, update, delete on public.withdrawal_requests to service_role;
grant usage on sequence public.order_number_seq to service_role;

-- ---------------------------------------------------------------------------
-- (5) create_order: cliente + pedido + ítems en una sola transacción
-- ---------------------------------------------------------------------------
-- Los precios, nombres y SKU ya vienen calculados por el servidor de Next (que los leyó del catálogo): la función no
-- calcula precios; garantiza atomicidad, unicidad (cliente por email, pedido por clave de solicitud) y coherencia
-- (la suma de los ítems debe coincidir con el subtotal y el total).
create function public.create_order(
  p_client_request_id uuid,
  p_contact jsonb,
  p_billing jsonb,
  p_items jsonb,
  p_subtotal numeric,
  p_total numeric
)
returns table (order_number text, public_token uuid, total numeric, ya_existia boolean)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_customer_id uuid;
  v_order public.orders%rowtype;
  v_suma numeric;
  v_items integer;
begin
  if p_client_request_id is null then
    raise exception 'create_order: client_request_id es obligatorio' using errcode = '22004';
  end if;
  if p_contact is null or jsonb_typeof(p_contact) <> 'object' then
    raise exception 'create_order: p_contact debe ser un objeto' using errcode = '22023';
  end if;
  if p_billing is not null and jsonb_typeof(p_billing) <> 'object' then
    raise exception 'create_order: p_billing debe ser un objeto' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'create_order: p_items debe ser una lista con al menos un ítem' using errcode = '22023';
  end if;

  -- Reintento (doble clic, red caída): se devuelve el pedido ya creado sin tocar nada más.
  select o.* into v_order from public.orders o where o.client_request_id = p_client_request_id;
  if found then
    return query select v_order.order_number, v_order.public_token, v_order.total, true;
    return;
  end if;

  -- Cliente por email normalizado: si existe no se modifica; si dos compras simultáneas traen el mismo email nuevo,
  -- la segunda espera a la primera, no inserta y lee el cliente creado.
  insert into public.customers (
    first_name, last_name, email, phone, document_type, document_number, tax_condition, business_name
  ) values (
    p_contact ->> 'first_name',
    p_contact ->> 'last_name',
    p_contact ->> 'email',
    p_contact ->> 'phone',
    p_billing ->> 'document_type',
    p_billing ->> 'document_number',
    p_billing ->> 'tax_condition',
    p_billing ->> 'business_name'
  )
  on conflict (email) do nothing;

  select c.id into v_customer_id from public.customers c where c.email = p_contact ->> 'email';
  if v_customer_id is null then
    raise exception 'create_order: no se pudo resolver el cliente' using errcode = '23502';
  end if;

  insert into public.orders (
    client_request_id, customer_id, subtotal, total,
    contact_first_name, contact_last_name, contact_email, contact_phone,
    billing_document_type, billing_document_number, billing_tax_condition, billing_business_name
  ) values (
    p_client_request_id, v_customer_id, p_subtotal, p_total,
    p_contact ->> 'first_name', p_contact ->> 'last_name', p_contact ->> 'email', p_contact ->> 'phone',
    p_billing ->> 'document_type', p_billing ->> 'document_number', p_billing ->> 'tax_condition', p_billing ->> 'business_name'
  )
  on conflict (client_request_id) do nothing
  returning * into v_order;

  if not found then
    -- Otra solicitud con la misma clave ganó la carrera: se devuelve su pedido.
    select o.* into v_order from public.orders o where o.client_request_id = p_client_request_id;
    return query select v_order.order_number, v_order.public_token, v_order.total, true;
    return;
  end if;

  insert into public.order_items (
    order_id, product_id, variant_id, product_name_snapshot, sku_snapshot,
    variant_attribute_snapshot, variant_value_snapshot, unit_price, quantity, subtotal
  )
  select
    v_order.id,
    (i ->> 'product_id')::uuid,
    (i ->> 'variant_id')::uuid,
    i ->> 'product_name',
    i ->> 'sku',
    i ->> 'variant_attribute',
    i ->> 'variant_value',
    (i ->> 'unit_price')::numeric,
    (i ->> 'quantity')::integer,
    (i ->> 'unit_price')::numeric * (i ->> 'quantity')::integer
  from jsonb_array_elements(p_items) as i;

  select coalesce(sum(oi.subtotal), 0), count(*) into v_suma, v_items
  from public.order_items oi where oi.order_id = v_order.id;

  if v_items <> jsonb_array_length(p_items) or v_suma <> p_subtotal or v_suma <> p_total then
    raise exception 'create_order: la suma de los ítems no coincide con el subtotal y el total' using errcode = '23514';
  end if;

  return query select v_order.order_number, v_order.public_token, v_order.total, false;
end;
$$;

comment on function public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric) is
  'Crea cliente, pedido e ítems en una sola transacción. Idempotente por p_client_request_id. Solo service_role.';

revoke all on function public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric) from public, anon, authenticated;
grant execute on function public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric) to service_role;

commit;
