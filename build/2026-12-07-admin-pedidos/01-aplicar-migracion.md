# Aplicar la migración admin-pedidos

## Alcance y orden

Aplicar una vez `supabase/migrations/20261211120000_admin_pedidos.sql`. La migración agrega estados de pedido, historial, acciones administrativas, configuración de compra, versiones optimistas y coordinación de pedidos con reservas ARCA. Incluye las correcciones de seguridad de las RPC y el conjunto acumulativo de acciones y entidades auditables.

Prerequisitos: migraciones de tienda pública, carrito/checkout, admin-acceso, correcciones de checkout, admin-catalogo (incluye snapshots de IVA/costo) y arca-facturacion aplicadas. No volver a aplicar ni copiar las migraciones anteriores desde este paso.

## DEV local

1. Confirmar que el proyecto apunta al Supabase **local** y que está iniciado.
2. Revisar `corepack pnpm exec supabase migration list --local` y confirmar que los prerequisitos aparecen aplicados.
3. Desde la raíz, ejecutar `corepack pnpm exec supabase migration up --local`.
4. Revisar que `20261211120000` figura aplicada y que la migración terminó sin errores.
5. Correr `corepack pnpm exec supabase test db` y completar la validación funcional de `02-validar-panel-y-compra.md`.

No aplicar el seed para desplegar esta migración. No ejecutar `db push --include-seed`. En QA/PROD, el responsable del ambiente debe usar el flujo de migraciones aprobado para ese proyecto y revisar primero el destino activo.

## Comprobaciones

- `orders.status` acepta `NEW`, `CONFIRMED`, `COMPLETED` y `CANCELLED`; `version` empieza en 1.
- `order_status_history` tiene RLS habilitado y no permite lectura/escritura de `anon` ni `authenticated`.
- `customers`, `orders`, `settings` incorporan versión; `settings.purchase_enabled` inicia en `true`.
- Las RPC `admin_order_transition`, `admin_withdrawal_attend`, `admin_customer_update`, `admin_settings_update` y `arca_*` usan `SECURITY INVOKER`, `search_path` vacío y privilegio de ejecución limitado a `service_role`.
- `audit_logs_accion_valida` conserva el conjunto de admin-acceso, admin-catalogo y admin-pedidos; `audit_logs_entidad_valida` conserva `ADMIN_USER`, `ROLE`, `PRODUCT`, `CATEGORY`, `PRODUCT_IMPORT`, `ORDER`, `WITHDRAWAL_REQUEST`, `CUSTOMER` y `SETTINGS`.
- Las RPC fiscales coordinan bloqueo de la fila de pedido para impedir carrera entre reserva y cancelación.
- `create_order` conserva su firma y devuelve el resultado idempotente existente antes de comprobar si la compra está pausada.

## Rollback

La migración es transaccional. Con actividad administrativa, facturas, pedidos o historial, no borrar datos ni revertir a mano: cualquier corrección posterior debe hacerse mediante una migración nueva revisada.
