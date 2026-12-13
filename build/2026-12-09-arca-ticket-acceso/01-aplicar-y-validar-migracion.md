# Aplicar y validar la migración de ticket ARCA

Aplicar `supabase/migrations/20261215123000_arca_ticket_acceso.sql` en staging/Preview después de la migración ya aplicada `20261215122000_mercado_pago_ajustes_preview.sql` y antes de desplegar la aplicación que usa la tabla. La aplicación la realiza el responsable del ambiente.

## Validar

1. Confirmar que `public.arca_access_tickets` existe y tiene RLS habilitado.
2. Confirmar que `anon` y `authenticated` no tienen permisos de lectura ni escritura sobre la tabla.
3. Confirmar que `service_role` tiene permisos de tabla y `EXECUTE` en las tres funciones `arca_ticket_*`.
4. Ejecutar `corepack pnpm exec supabase test db` contra Supabase local para verificar permisos, clave única y propiedad de las reservas.
5. No consultar ni copiar los valores de token o firma guardados.

## Resultado esperado

La tabla y las funciones existen, solo `service_role` puede usarlas, y la reserva impide que un propietario distinto guarde el ticket.

## Rollback

Si aún no se emitieron comprobantes con esta versión, el responsable puede retirar las tres funciones y la tabla en una migración revisada. Si ya hay tickets persistidos, no borrarlos durante una operación fiscal. Volver a la versión anterior de la aplicación y preparar una migración de corrección que conserve los datos.
