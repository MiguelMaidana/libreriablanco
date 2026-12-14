# Factura A y control fiscal por ambiente

La ejecución corresponde al responsable humano. Consultar docs/infraestructura.md y confirmar el destino antes de intervenir. Sin variables nuevas ni cambios de credenciales.

## Preparación

1. Confirmar autorización, historial hasta 20261215161000_mp_aprobacion_reemplazo.sql, respaldo recuperable y coordinación de la ventana. Si el historial difiere, detenerse.
2. Verificar que ARCA_EMISOR_CONDICION corresponda a Responsable Inscripto y que no haya arca_invoices autorizadas con voucher_type 11. Ante una C, detener el pase y acordar tratamiento antes de activar. Conservar los pedidos históricos con DNI tal como están.
3. Pausar compras y operaciones fiscales. Drenar también las emisiones y conciliaciones ARCA en vuelo antes de cambiar de versión. La aplicación actualizada usa la firma de cinco argumentos de arca_actualizar_intento para guardar CAE y revisión juntos. La firma anterior rechaza el conflicto explícitamente y requiere reenviar la autorización con la nueva firma. No mezclar versiones durante el pase. Drenar solicitudes en vuelo y evitar que formularios de una versión anterior envíen datos fiscales incompatibles. Registrar el estado previo del interruptor de compra.
4. Aplicar mediante el flujo de migraciones del ambiente únicamente supabase/migrations/20261215162000_factura_a_control_fiscal.sql en el orden del manifiesto. No cargar seed fuera de local. Confirmar versión, RLS y privilegios antes del despliegue de la aplicación.

## Validación

- Revisar en el catálogo de la base ambas firmas de create_order, la reserva fiscal, la vista order_fiscal_status y las funciones fiscal_detail, fiscal_pending, fiscal_summary y fiscal_change. Confirmar que anon y authenticated no tienen acceso, y que service_role no puede modificar ni eliminar eventos existentes.
- En un entorno aislado con datos sintéticos, comprar sin A y con A para RI y monotributista. Verificar rechazo de DNI y CUIT inválido en transferencia y Mercado Pago de prueba. Confirmar que el historial anterior se sigue consultando.
- Verificar con usuarios de prueba que INVOICES:VIEW permite consultar y que solo INVOICES:CREATE permite registrar y deshacer. Registrar caja desde Pedidos, comprobar que desaparece de la cola, deshacer en Facturas y registrar No se factura. Comprobar actor, fecha e imposibilidad de emitir sobre una resolución manual vigente.
- Comparar total y cantidad por estado con todas las páginas del filtro. Usar cobros de distinto mes de creación y excluir cancelados e impagos. Revisar el corte de medianoche de Argentina y la ausencia de datos personales en el resumen.
- Verificar HTML en español y saludo del cliente con nombre compuesto en HTML y texto. Usar vista de prueba sin envíos a terceros. El cliente de correo decide si ofrece traducción.
- Verificar A y B, discriminación de IVA, conciliación y QR únicamente en homologación expresamente autorizada. En producción limitar la comprobación a configuración, historial y permisos sin generar operaciones de prueba.
- Registrar ambiente, versión, fecha, responsable y evidencia sin secretos ni datos personales. Restablecer la operación al estado previo solo al validar el pase.

- En pruebas aisladas, simular ausencia, marca manual y llegada tardía del CAE sin contactar ARCA. Verificar la alerta de doble comprobante en Facturación y en el pedido, que no se pueda emitir ni cambiar la marca y que solo INVOICES:CREATE permita cerrar la revisión con nota. Confirmar CAE e historial intactos después de repetir la respuesta.

## Recuperación

Si la migración falla, comprobar la reversión transaccional y detener el despliegue. Si ya se aplicó, mantener la pausa, conservar los eventos y el bloqueo de ARCA, y preparar una migración correctiva revisada y una versión compatible. No eliminar historial, no editar migraciones aplicadas y no reactivar versiones que admitan facturar un pedido resuelto en caja.
