# Aplicar migraciones de Facturación ARCA

## Orden

1. Confirmar que la migración D-18 de `admin-catalogo` ya está aplicada y que existen `products.vat_rate` y `order_items.vat_rate_snapshot`.
2. Revisar el SQL `supabase/migrations/20261210120000_arca_facturacion.sql` en el ambiente destino.
3. Aplicar las migraciones pendientes con el procedimiento habitual del responsable del ambiente. No incluir el seed.

## Validación posterior

- Comprobar que `arca_invoices`, `arca_invoice_items` y `arca_invoice_attempts` tienen RLS habilitada.
- Comprobar que `anon` y `authenticated` no tienen privilegios sobre esas tablas ni ejecutan las RPC `arca_*`.
- Comprobar que `INVOICES:VIEW` y `INVOICES:CREATE` están en la matriz y asignados a `SUPER_ADMIN`.
- Comprobar que el trigger `role_permissions_proteger_sistema` sigue habilitado.
- Revisar que todas las casillas de ejecución del manifiesto sigan siendo marcadas por el responsable.

## Recuperación

La migración es aditiva. Si falla antes del commit, PostgreSQL revierte la transacción. Después de aceptar comprobantes o registrar intentos, no borrar tablas ni datos. Corregir mediante una nueva migración aprobada.
