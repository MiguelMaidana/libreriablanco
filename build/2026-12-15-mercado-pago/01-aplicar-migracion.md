# Aplicar migración de Mercado Pago

Aplicar solo en un ambiente de prueba autorizado, después de las migraciones de ARCA y admin-pedidos.

## Requisitos previos

- Confirmar que `20261210120000_arca_facturacion.sql` y `20261211120000_admin_pedidos.sql` estén aplicadas.
- Revisar que el respaldo y el flujo de migración del ambiente estén disponibles.
- No cargar seed ni usar una base de producción para validar.

## Pasos del responsable

1. Revisar el plan de migración con la herramienta de Supabase del ambiente.
2. Aplicar `supabase/migrations/20261215120000_mercado_pago.sql` una sola vez.
3. Confirmar que la migración figure aplicada.
4. Verificar que las tablas privadas `mp_payment_attempts`, `mp_webhook_events` y `mp_payment_incidents` tengan RLS, y que solo `service_role` pueda acceder a ellas.
5. Verificar que `orders.payment_method` permita `BANK_TRANSFER` y `MERCADO_PAGO`, y que el historial guarde las confirmaciones automáticas con origen y referencia.
6. Ejecutar las pruebas de base locales del proyecto cuando el ambiente de validación esté disponible.

No aplicar esta migración antes de admin-pedidos ni copiar el SQL fuera de `supabase/migrations/`.
