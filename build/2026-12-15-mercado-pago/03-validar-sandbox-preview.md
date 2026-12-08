# Validar sandbox en Preview público

La prueba manual queda diferida hasta que exista un Preview público. El webhook no puede llegar al entorno localhost. Esta validación no condiciona el cierre de la feature.

## Recorrido

1. Abrir el Preview público con variables de prueba configuradas.
2. Crear un pedido de prueba y elegir Mercado Pago.
3. Completar el pago simulado en Checkout Pro y regresar al sitio.
4. Confirmar que el retorno consulta el servidor y no cambia por sí mismo el estado del pedido.
5. Verificar la entrega del webhook y que una aprobación verificada deje el pedido `CONFIRMED`, con una sola fecha de pago e historial de origen Mercado Pago y referencia.
6. Repetir con un pago rechazado y comprobar que el pedido siga `NEW` y el reintento use el mismo pedido.
7. Repetir una notificación y confirmar que no duplica historial ni incidencias.
8. Revisar en `/admin/pedidos/<id>` el medio, estado, intentos, historial e incidencias.
9. Si se simula una devolución o contracargo, confirmar que aparezca como incidencia y que el estado del pedido no cambie.
10. Probar la transferencia y comprobar que conserva el flujo existente.

Registrar fecha y resultado en el ambiente; no incluir datos personales ni credenciales en capturas o reportes.
