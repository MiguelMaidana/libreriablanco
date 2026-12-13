# Validar el circuito de cancelación y devolución

Realizar las comprobaciones con datos ficticios en DEV y Preview. La integración de Mercado Pago permanece en modo de prueba. No habilitar cobros reales ni ejecutar pruebas contra Production.

## Verificaciones

1. Probar un pedido nuevo sin pago. Elegir un motivo y cancelar. Confirmar que no se crea una devolución.
2. Probar un pedido confirmado por transferencia. Cancelar con `ORDERS:REFUND`, confirmar el importe total pendiente y marcar la devolución hecha con una referencia de prueba.
3. Confirmar que una persona con `ORDERS:DELETE`, pero sin `ORDERS:REFUND`, no pueda cancelar un pedido pagado.
4. Probar Mercado Pago con respuestas de pago aprobado, devolución total, devolución parcial y sin `transaction_amount_refunded`. Solo la evidencia completa del pago principal debe cerrar la devolución automáticamente.
5. Probar un contracargo en proceso y uno liquidado. Deben dejar la devolución pendiente. Al no estar confirmado el esquema del importe del recurso de contracargo, una respuesta sin importe verificado también debe dejarla pendiente.
6. Simular un pago adicional con el mismo importe del pedido. Su devolución no debe cerrar la devolución fijada al pago principal.
7. Desde una solicitud cotejada de arrepentimiento, abrir el pedido, cancelar y comprobar que solicitud, cancelación y devolución se registren juntas. Si la cancelación falla, la solicitud sigue pendiente.
8. Confirmar que los bloqueos de factura mantienen el pedido y la devolución sin cambios.

Registrar resultados por ambiente y conservar sin marcar este checklist hasta que lo complete su responsable.
