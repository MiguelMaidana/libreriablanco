begin;

-- Un cobro pendiente sigue abierto para conciliación aunque se cancele el pedido.
-- Solo el trigger de compra excluye los cancelados del bloqueo por correo.
create or replace function public.mp_cliente_tiene_pago_abierto(p_email text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.orders o
    join public.mp_payment_attempts a on a.order_id = o.id
    where o.contact_email = lower(btrim(p_email))
      and o.payment_method = 'MERCADO_PAGO'
      and a.status in ('creating', 'pending', 'uncertain')
  )
$$;

create or replace function public.mp_bloquear_pedido_con_otro_pago_abierto()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.contact_email, 0));
  if exists (
    select 1
    from public.orders o
    join public.mp_payment_attempts a on a.order_id = o.id
    where o.contact_email = new.contact_email
      and o.payment_method = 'MERCADO_PAGO'
      and o.status <> 'CANCELLED'
      and a.status in ('creating', 'pending', 'uncertain')
  ) then
    raise exception 'El cliente tiene un pago de Mercado Pago en curso'
      using errcode = '55P03';
  end if;
  return new;
end;
$$;

commit;
