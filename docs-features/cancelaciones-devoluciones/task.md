# Feature: Cancelaciones y devoluciones (cancelaciones-devoluciones)

Estado: Aprobado por IA Maker  
Fecha de creación: 2026-12-12  
Última actualización: 2026-12-14

Estado de implementación (revisión 2026-12-14): Cerrada e integrada en `rehacer` el 2026-12-13 (`75be5ea`). Aplicación de migraciones en staging informada por el IA Maker; matriz manual vigente a confirmar. Incluye el ajuste `fix/devoluciones-ui`, integrado por `9fafb89`: diálogo propio, cancelación destacada y vistas Pendientes/Hechas.

El contenido aprobado se conserva como registro del alcance y del contexto de su relevamiento; las referencias a «hoy», borradores o pasos no iniciados describen ese momento. Esta cabecera no registra nuevas aprobaciones ni firmas del kit.

## Resumen

Que cancelar un pedido ya pagado sea una decisión consciente y trazable: el panel avisa que el cliente ya pagó, pide el
motivo, y deja registrada la devolución del dinero hasta que se complete. Conectar el botón de arrepentimiento con el
pedido, para que aceptar un arrepentimiento lleve a la cancelación y devolución correspondientes.

## Problema

- Hoy el panel cancela un pedido `NEW` o `CONFIRMED` con un motivo de texto libre (`admin_cambiar_estado_pedido`,
  migración `20261211120000`), sin distinguir si el pedido está pagado. Un pedido cobrado puede quedar cancelado sin
  ningún registro de que hay dinero para devolver.
- Las solicitudes del botón de arrepentimiento (`withdrawal_requests`, migración `20261203120000`) **no se vinculan con
  el pedido**: la librería las revisa a mano en Panel → Arrepentimientos. Aceptar un arrepentimiento no cancela ni registra
  devolución.
- Mercado Pago ya informa reembolsos (`refunded`) y contracargos como estados e incidencias, pero el comercio no tiene
  dónde registrar una devolución propia (por transferencia o por Mercado Pago).

## Objetivo

Que ningún pedido pagado se cancele sin aviso, motivo y devolución registrada, y que el arrepentimiento del cliente siga
un circuito claro: solicitud → revisión → cancelación por arrepentimiento → devolución.

## Actores involucrados

- Usuario del panel con permiso para cancelar pedidos (hoy `ORDERS:DELETE`).
- Comprador: pide el arrepentimiento desde la tienda y recibe la devolución.
- Mercado Pago: medio de cobro y, si se decide, de devolución.

## Estado actual verificado

- Transiciones: `NEW → CONFIRMED | CANCELLED`, `CONFIRMED → COMPLETED | CANCELLED`; cancelar exige motivo (1-1000) y queda
  bloqueado si hay factura reservada, en conciliación o autorizada (con CAE hace falta nota de crédito, fuera de alcance).
- `orders.cancellation_reason` (texto libre) e historial de estados.
- `withdrawal_requests`: código `ARR-XXXXXXXX`, número de pedido escrito por el cliente, email, motivo; sin FK a `orders`.
- Mercado Pago: `mp_payment_attempts` con estados `approved`, `refunded`, `charged_back`; incidencias `refund`,
  `chargeback`, etc.
- Ajuste en curso (2026-12-12, rama `fix/mp-intentos-abiertos`): un pedido cancelado deja de bloquear compras y los
  intentos `uncertain` vencen; si aparece un pago aprobado no se libera y queda incidencia.

## Requerimientos funcionales (propuestos)

- RF-01: Al cancelar un pedido pagado (transferencia confirmada o Mercado Pago aprobado), el panel muestra un aviso con
  cliente, importe y medio de pago, y pide confirmación explícita.
- RF-02: El motivo se elige de una lista (ver P-01) con texto adicional opcional; se guarda en el historial.
- RF-03: Cancelar un pedido pagado crea una **devolución pendiente** (importe, medio, estado, responsable, fechas).
- RF-04: La devolución se marca como hecha (manual) o se ejecuta por Mercado Pago según P-03, con su comprobante o id.
- RF-05: Una solicitud de arrepentimiento se puede vincular al pedido (validando número y email) y desde ella cancelar
  con motivo "Arrepentimiento del cliente".
- RF-06: El pedido y el panel muestran el estado de la devolución; lista de devoluciones pendientes.
- RF-07: Antes de cancelar, se concilia con Mercado Pago para no cancelar sin saber si hay un pago en curso.

## Criterios de aceptación (borrador)

- [ ] CA-01: Cancelar un pedido pagado muestra el aviso con cliente, importe y medio; sin confirmar no se cancela.
- [ ] CA-02: Cancelar un pedido pagado deja una devolución pendiente visible en el pedido y en la lista.
- [ ] CA-03: Marcar la devolución como hecha registra fecha, responsable y referencia; queda en el historial.
- [ ] CA-04: Desde una solicitud de arrepentimiento vinculada se cancela el pedido con motivo "Arrepentimiento del cliente".
- [ ] CA-05: Un pedido sin pago se sigue cancelando como hoy (motivo requerido, sin devolución).
- [ ] CA-06: Pedidos con factura autorizada siguen bloqueados para cancelar (nota de crédito fuera de alcance).
- [ ] CA-07: Permisos: solo quien tenga el permiso definido en P-02 cancela pedidos pagados o registra devoluciones.

## Fuera de alcance

- Notas de crédito de ARCA (pedido con factura autorizada).
- Devoluciones parciales (salvo que P-05 diga lo contrario).
- Cambios en el checkout.

## Preguntas pendientes

- P-01: **Motivos de cancelación.** Propuesta: Arrepentimiento del cliente · Sin stock · Error en el pedido · Pedido no
  retirado · Otro (con texto). ¿Agregás o quitás alguno?
- P-02: **¿Quién puede cancelar un pedido pagado?** A) el mismo permiso de hoy (`ORDERS:DELETE`); B) un permiso nuevo
  "Cancelar pedidos pagados / registrar devoluciones" (recomendado: separa una acción que mueve dinero).
- P-03: **Devolución por Mercado Pago.** A) manual: la librería devuelve desde su cuenta de Mercado Pago y marca hecha
  (recomendado para la primera versión); B) automática desde el panel con la API de reembolsos.
- P-04: **Aviso al cliente.** A) sin aviso automático (la librería avisa por WhatsApp); B) mail al cliente al cancelar y
  al completar la devolución (requiere dominio propio en Resend, hoy pendiente).
- P-05: **Devoluciones parciales** (p. ej. un producto sin stock de varios). A) fuera de alcance (recomendado ahora);
  B) incluirlas.
- P-06: **Arrepentimiento:** ¿el vínculo solicitud ↔ pedido lo hace el sistema automáticamente si número y email
  coinciden (recomendado), o siempre a mano?

## Decisiones aprobadas

- (2026-12-12) Respuestas del IA Maker (todas las recomendadas): P-01 motivos Arrepentimiento del cliente · Sin stock ·
  Error en el pedido · Pedido no retirado · Otro (con texto); P-02 B permiso nuevo para cancelar pedidos pagados y registrar
  devoluciones; P-03 A devolución manual (se marca hecha en el panel); P-04 A sin mail automático (aviso por WhatsApp);
  P-05 A sin devoluciones parciales; P-06 A vínculo automático arrepentimiento ↔ pedido si coinciden número y email.

- (2026-12-12) Si un pedido tiene un pago, el panel no lo cancela en silencio: avisa que el cliente ya pagó y pide
  confirmación; cancelación y arrepentimiento con su motivo y la devolución registrada (pedido del responsable).
