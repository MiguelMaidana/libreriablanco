# Aplicar migración incremental de correcciones

Aplicar `supabase/migrations/20261215140000_cancelaciones_correcciones.sql` después de `20261215130000_cancelaciones_devoluciones.sql`. La migración anterior ya está aplicada en la base local y no se modifica. El SQL tiene una única copia en `supabase/migrations/`.

## Antes de aplicar

1. Confirmar en el historial del ambiente que `20261215130000_cancelaciones_devoluciones.sql` ya se aplicó.
2. Revisar el orden con la persona responsable del ambiente. No ejecutar contra producción como prueba.
3. Crear un respaldo según el procedimiento operativo del ambiente.

## Aplicación y comprobación

1. Aplicar esta migración incremental desde el flujo autorizado del ambiente. No incluir el seed.
2. Confirmar que `admin_order_transition`, `admin_cancel_order` y `admin_refund_complete` son `SECURITY INVOKER`, conservan `search_path` vacío y siguen ejecutables solo por `service_role`.
3. Ejecutar pgTAP local y confirmar que una confirmación manual de Mercado Pago se rechaza con `pedido_confirmacion_manual_no_permitida`.
4. Confirmar que una aprobación tardía deja una sola incidencia `late_approval` y que el webhook de incidencia conserva el orden de bloqueo de pedido antes de intento.
5. Confirmar en `admin-acceso.test.sql` que el catálogo queda en 31 permisos y que `SUPER_ADMIN` tiene 31.

## Reversión

No restaurar funciones con `SECURITY DEFINER` ni quitar el bloqueo de confirmación manual. Si se detecta otro defecto, preparar una migración correctiva posterior. En una base local descartable se puede reconstruir el esquema desde cero siguiendo el procedimiento local del proyecto.
