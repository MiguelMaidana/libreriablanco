-- Feature admin-catalogo: create_order completa dos snapshots de cada ítem del pedido.
--   unit_cost_snapshot  -> costo vigente del producto (product_costs); nulo si no tiene costo o el ítem no trae producto.
--   vat_rate_snapshot   -> alícuota de IVA vigente del producto (products.vat_rate); nula si el ítem no trae producto.
-- Reemplaza la función con create or replace y CONSERVA la firma (uuid, jsonb, jsonb, jsonb, numeric, numeric): el servicio
-- de compra y el contrato de /checkout no cambian. Es idéntica a la vigente salvo el insert en order_items.
-- La resolución ocurre dentro de la base, con la misma transacción del pedido: el costo nunca viaja por el servidor de Next.

begin;

create or replace function public.create_order(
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
    variant_attribute_snapshot, variant_value_snapshot, unit_cost_snapshot, vat_rate_snapshot,
    unit_price, quantity, subtotal
  )
  select
    v_order.id,
    (i ->> 'product_id')::uuid,
    (i ->> 'variant_id')::uuid,
    i ->> 'product_name',
    i ->> 'sku',
    i ->> 'variant_attribute',
    i ->> 'variant_value',
    (select pc.cost from public.product_costs pc where pc.product_id = (i ->> 'product_id')::uuid),
    (select pr.vat_rate from public.products pr where pr.id = (i ->> 'product_id')::uuid),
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
  'Crea cliente, pedido e ítems en una sola transacción. Idempotente por p_client_request_id. Completa unit_cost_snapshot y vat_rate_snapshot. Solo service_role.';

revoke all on function public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric) from public, anon, authenticated;
grant execute on function public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric) to service_role;

commit;
