# Aplicar la migración de notificaciones por email

Aplicar este paso en cada ambiente **después** de `20261211120000_admin_pedidos.sql`. La única copia SQL es `supabase/migrations/20261212120000_notificaciones_mail.sql`; este documento no reproduce el SQL.

## Pasos

1. Confirmar con el responsable que las migraciones previas requeridas, incluida `admin-pedidos`, están aplicadas.
2. Aplicar `supabase/migrations/20261212120000_notificaciones_mail.sql` mediante el flujo autorizado del ambiente. No incluir seed y no ejecutar contra producción como prueba.
3. Verificar que `public.mail_notification_settings` exista con una fila `id = 1`, `customer_email_enabled = false`, `sender_email = onboarding@resend.dev`, `notification_email = NULL` y `version = 1` en un ambiente nuevo.
4. Confirmar RLS habilitado, sin política de lectura pública ni privilegios `SELECT` para `anon` o `authenticated`; comprobar que `service_role` conserva acceso requerido.
5. Confirmar que `admin_mail_settings_update(uuid, integer, jsonb)` solo permite ejecución a `service_role`, tiene `SECURITY INVOKER` y `search_path` vacío. La RPC debe rechazar actores sin `SETTINGS:EDIT`, versión vencida y direcciones inválidas.
6. Ejecutar las pruebas pgTAP locales con `pnpm exec supabase test db` antes de promover el cambio. Los datos de prueba se revierten dentro de la transacción.

## Resultado esperado

Configuración privada disponible y aislada del objeto público `settings`; correo al cliente apagado y remitente de prueba definido. Todavía no se envían avisos hasta configurar Resend y desplegar la aplicación compatible.

## Rollback

La migración es transaccional y aditiva. Si no hay escrituras posteriores, un responsable puede revertir la migración completa con un procedimiento revisado para ese ambiente. Si ya existe configuración o auditoría posterior, conservar datos y aplicar una migración correctiva. No borrar ni editar migraciones aplicadas.

## Registro por ambiente

- [ ] Local — fecha: ____ · responsable: ____
- [ ] Preview/QA — fecha: ____ · responsable: ____
- [ ] Producción — fecha: ____ · responsable: ____
