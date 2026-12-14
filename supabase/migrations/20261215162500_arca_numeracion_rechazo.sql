-- Solo un rechazo definitivo libera el número. El intento conserva su resolución.
-- Crear primero el reemplazo mantiene la protección durante el cambio.
create unique index arca_invoices_numero_serie_activo
  on public.arca_invoices (issuer_cuit, point_of_sale, voucher_type, voucher_number)
  where voucher_number is not null and status <> 'rejected';

drop index public.arca_invoices_numero_serie_unico;
alter index public.arca_invoices_numero_serie_activo rename to arca_invoices_numero_serie_unico;
