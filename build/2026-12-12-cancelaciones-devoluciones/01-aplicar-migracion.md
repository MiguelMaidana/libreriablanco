# Aplicar migración de cancelaciones y devoluciones

Aplicar manualmente `supabase/migrations/20261215130000_cancelaciones_devoluciones.sql` después de `20261215124000_mp_intentos_abiertos.sql`. El SQL tiene una única copia en `supabase/migrations/`.

## Antes de aplicar

1. Confirmar que el ambiente tiene aplicadas las migraciones anteriores de pedidos, ARCA y Mercado Pago, incluida `20261215124000_mp_intentos_abiertos.sql`.
2. Revisar el orden con la persona responsable del ambiente. No ejecutar contra producción como prueba.
3. Crear un respaldo según el procedimiento operativo del ambiente.

## Aplicación y comprobación

1. Aplicar la migración desde el flujo autorizado del ambiente. No incluir el seed.
2. Confirmar que existe `public.order_refunds`, tiene RLS activa y carece de políticas para `anon` y `authenticated`.
3. Confirmar que `ORDERS:REFUND` existe en el catálogo y solo está asignado inicialmente a `SUPER_ADMIN`.
4. Confirmar que `admin_cancel_order` y `admin_refund_complete` se pueden ejecutar desde `service_role` y no desde `anon` ni `authenticated`.
5. Confirmar que las firmas antiguas de `mp_registrar_pago` y `mp_registrar_incidencia` ya no existen y que las firmas nuevas solo se ejecutan desde `service_role`.
6. Ejecutar las pruebas pgTAP en una base local antes de llevar la migración a Preview o Production.

## Reversión

No borrar devoluciones ni eventos de Mercado Pago para revertir en un ambiente con datos. Corregir el esquema con una migración nueva y coordinada con el despliegue de la aplicación. En un ambiente local descartable, restaurar la base desde cero siguiendo el flujo local del proyecto.
