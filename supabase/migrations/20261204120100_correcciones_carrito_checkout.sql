-- Feature admin-acceso: correcciones de QA de carrito-checkout y tienda-publica (migración nueva; las existentes no se editan).
-- (1) RF-33 / R8: el tipo y el número de documento van juntos. Con la forma anterior, "tipo sin número" y "número sin tipo"
--     evaluaban a NULL y el CHECK los aceptaba. Se envuelve todo el predicado en coalesce(..., false).
-- (2) RF-34 / D-07: el precio de un producto y su precio promocional son mayores que cero (antes >= 0).
-- Todo en una sola transacción. Las tablas customers y orders están vacías o con pares válidos: los pares válidos
-- y los dos nulos siguen aceptándose.

begin;

-- ---------------------------------------------------------------------------
-- (1) Documento: tipo y número juntos
-- ---------------------------------------------------------------------------
alter table public.customers drop constraint customers_documento_valido;
alter table public.customers add constraint customers_documento_valido check (
  coalesce(
    (
      (document_type is null and document_number is null)
      or (document_type = 'DNI' and document_number ~ '^[0-9]{7,8}$')
      or (document_type = 'CUIT' and document_number ~ '^[0-9]{11}$')
    ),
    false
  )
);

alter table public.orders drop constraint orders_billing_documento_valido;
alter table public.orders add constraint orders_billing_documento_valido check (
  coalesce(
    (
      (billing_document_type is null and billing_document_number is null)
      or (billing_document_type = 'DNI' and billing_document_number ~ '^[0-9]{7,8}$')
      or (billing_document_type = 'CUIT' and billing_document_number ~ '^[0-9]{11}$')
    ),
    false
  )
);

-- ---------------------------------------------------------------------------
-- (2) Precios mayores que cero
-- ---------------------------------------------------------------------------
-- Los CHECK de columna de la migración de tienda llevan el nombre automático de Postgres.
alter table public.products drop constraint if exists products_price_check;
alter table public.products drop constraint if exists products_promo_price_check;

alter table public.products add constraint products_price_check check (price > 0);
alter table public.products add constraint products_promo_price_check check (promo_price is null or promo_price > 0);

commit;
