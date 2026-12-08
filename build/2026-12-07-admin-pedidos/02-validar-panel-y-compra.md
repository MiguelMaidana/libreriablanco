# Validar pedidos, clientes, configuración y facturas

Hacer la revisión en DEV/QA con datos ficticios. No probar contra producción ni usar certificados ARCA reales en pruebas automatizadas.

1. Abrir `/admin` con perfiles que tengan combinaciones distintas de permisos. Comprobar lista/ficha de pedidos, transiciones válidas, motivo de cancelación, historial y mensajes de conflicto si la versión cambió.
2. Confirmar un pedido de prueba, revisar que `payment_confirmed_at` quede fijado, finalizarlo y confirmar que los cancelados no entran en ventas ni ranking.
3. Intentar cancelar un pedido con factura reservada, incierta, en revisión o autorizada. Debe bloquearse; después de rechazo o ausencia fiscal concluyente, cancelar según el estado permitido.
4. En `/admin/clientes`, editar nombre/apellido/teléfono. Confirmar que email y documentos fiscales no cambien y que una segunda edición con versión antigua se rechace.
5. En `/admin/arrepentimientos`, comparar número de pedido y email completos antes de vincular. Atender una solicitud y comprobar que no se pueda reabrir; la constancia pública debe conservar su texto/código original.
6. En `/admin/configuracion`, guardar cada sección de forma independiente. Comprobar conflictos de versión, auditoría sin valores sensibles y que apagar compra mantenga el carrito pero evite crear un pedido nuevo.
7. Con la compra pausada, comprobar que el checkout abierto muestre el aviso y que una clave idempotente de pedido ya existente siga recuperando el pedido.
8. En `/admin/facturas`, probar un rol `INVOICES:VIEW` sin `ORDERS:VIEW` y un rol `INVOICES:CREATE` sin `ORDERS:VIEW`. No deben aparecer contacto, documento, costo o payload crudo fuera de la proyección autorizada.
9. La emisión y conciliación reales se validan manualmente en homologación, con autorización explícita del responsable fiscal y variables de servidor ya configuradas. Nunca usar ARCA real como parte de E2E.
10. Para un comprobante autorizado ficticio sembrado en Supabase local, abrir `/admin/facturas/[pedidoId]/imprimir`, verificar que el QR decodificado corresponde al payload v1 y que Ctrl+P desde la consulta no genera una representación fiscal.
11. Recorrer rutas en 375 px y escritorio, teclado/foco, errores, estados vacíos y botones con sesión/permisos revocados.

Las pruebas automatizadas se ejecutan desde la raíz, después de aplicar migraciones a Supabase local: `pnpm typecheck`, `pnpm test`, `pnpm exec supabase test db`, `pnpm test:e2e` y `pnpm build`. Este documento no registra ninguna validación ya realizada.
