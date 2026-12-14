# Feature: Mercado Pago en el checkout

Estado: Aprobado por IA Maker  
Fecha de creación: 2026-12-06  
Última actualización: 2026-12-14

Fecha de aprobación: 2026-12-07

Estado de implementación (revisión 2026-12-14): Cerrada e integrada en `rehacer` para pruebas el 2026-12-08 (`f9c7d29`); intentos abiertos (`3dcf7df`) y pago tras rechazo (`bd308ad`) integrados hasta el 2026-12-14. Correcciones de revisión integradas (`cbe38b9`): aviso genérico sin token por email, cancelados sin bloqueo y reemplazo aprobado. Cobros reales sin habilitar; matriz manual vigente a confirmar.

El contenido aprobado se conserva como registro del alcance y del contexto de su relevamiento; las referencias a «hoy», borradores o pasos no iniciados describen ese momento. Esta cabecera no registra nuevas aprobaciones ni firmas del kit.

## Resumen

Agregar Mercado Pago Checkout Pro en modo prueba al checkout como invitado, junto con la transferencia bancaria. Un pago aprobado y verificado por el servidor confirma automáticamente el pedido.

## Problema

Hoy el comprador solo puede generar un pedido para pagar por transferencia y enviar el comprobante por WhatsApp.

## Objetivo

Permitir que un comprador complete un pago de prueba en Mercado Pago y consulte el resultado al volver a la tienda. El pedido y el pago deben mantener un estado consistente aunque el comprador cierre la ventana o Mercado Pago reenvíe una notificación.

## Actores involucrados

- Comprador invitado que elige el medio de pago y retira en el local.
- Mercado Pago que aloja el pago de prueba y notifica su resultado.
- Servidor de la tienda que valida la compra, registra el pedido y verifica el pago.
- Responsable del ambiente de prueba que configura las credenciales. Personal administrativo que opera los pedidos según el contrato de admin-pedidos.

## Estado actual verificado

- En `feat/mercadopago`, `app/(store)/checkout/actions.ts` delega en `services/pedidos.ts`, que valida la entrada, revalida catálogo y disponibilidad, recalcula el total y crea el pedido con idempotencia por clave de solicitud.
- `components/store/FormularioCheckout.tsx` lleva al comprador a `/compra-exitosa?token=…`. Esa página consulta por token y muestra datos de transferencia, retiro y envío de comprobante por WhatsApp.
- La migración `supabase/migrations/20261203120000_carrito_checkout.sql` admite únicamente `BANK_TRANSFER` y los estados `NEW`, `COMPLETED` y `CANCELLED` en esta rama.
- La task de admin-pedidos, consultada en el worktree principal, agrega `CONFIRMED`, registra `payment_confirmed_at`, conserva los estados terminales y define el interruptor general de compra.

## Conocimiento aportado por el IA Maker

- Este carril incorpora el evolutivo de Mercado Pago en sandbox. La transferencia sigue disponible.
- El pago aprobado debe llevar el pedido a Confirmado según el contrato de admin-pedidos. Admin-catalogo y admin-pedidos avanzan en paralelo en el worktree principal. ARCA está en otra rama.

## Flujo principal

1. El comprador completa el checkout como invitado y elige transferencia o Mercado Pago.
2. Para Mercado Pago, el servidor valida la compra y registra un pedido Nuevo con número, total e ítems antes de enviar al comprador al checkout alojado.
3. El comprador paga en Mercado Pago y puede volver a consultar el resultado asociado a su pedido mediante un enlace no adivinable.
4. El servidor verifica la firma de la notificación, verifica el estado real del pago y su correspondencia con el pedido y registra el resultado. Un pago aprobado por el importe y moneda esperados pasa el pedido de Nuevo a Confirmado y registra la fecha de confirmación.
5. Para transferencia, se conserva el circuito actual de pedido Nuevo, instrucciones y comprobante por WhatsApp.

## Requerimientos funcionales

- RF-01. Elegir el medio de pago sin registrarse en la tienda. Aplicar a ambos medios las validaciones de catálogo, precio, disponibilidad y datos de compra vigentes.
- RF-02. Mostrar al volver de Mercado Pago el número de pedido, importe y estado verificado. Si todavía falta verificación, mostrar que el pago está pendiente. Las instrucciones de transferencia corresponden al medio transferencia.
- RF-03. Registrar el resultado del pago y las notificaciones relevantes. Confirmar el pedido mediante el servidor aunque el comprador no vuelva a la tienda.
- RF-04. Evitar duplicados de pedidos, procesamiento de notificaciones y cambios de estado ante repeticiones. Tras un rechazo o abandono, permitir retomar Mercado Pago sobre el mismo pedido, sin iniciar otro intento mientras haya un pago pendiente. Mantener el carrito hasta la aprobación.
- RF-05. Mostrar en el detalle administrativo del pedido el medio, el estado del pago y las incidencias a quien tenga permiso de consulta de pedidos. Una devolución o un contracargo verificado a partir de una notificación de Mercado Pago posterior a la aprobación queda visible como incidencia. La gestión de la incidencia es manual y el estado del pedido se conserva.

## Reglas de negocio

- RN-01. El pedido conserva el total calculado en servidor y los snapshots de la compra. La redirección del navegador y sus parámetros por sí solos no acreditan el pago.
- RN-02. Nuevo → Confirmado → Finalizado. Se permite cancelar desde Nuevo o Confirmado según admin-pedidos. Finalizado y Cancelado son terminales. Confirmado representa pago recibido y Finalizado representa retiro.
- RN-03. La aplicación conserva el importe de catálogo en ARS para ambos medios. Las opciones de financiación de prueba se presentan en Checkout Pro. Quedan fuera las promociones, descuentos y el cálculo propio de cuotas o comisiones.
- RN-04. El medio de pago se fija al crear el pedido. Si el comprador abandona Mercado Pago y quiere pagar por transferencia, debe generar otro pedido cuando se haya descartado un cobro en curso para el pedido anterior.

## Contratos y datos conocidos

- Conservar `BANK_TRANSFER`, los pedidos históricos, el número de pedido, los snapshots y la consulta pública por enlace no adivinable, sin datos personales.
- Guardar la asociación entre pedido, medio y resultado de pago. La spec §26 contempla `payments` como opción del evolutivo.
- Conservar el requisito vigente de WhatsApp válido y respetar el interruptor general cuando se integre admin-pedidos. La pausa impide crear compras nuevas y permite consultar y procesar las existentes.

## Casos borde y manejo de errores

- Si el carrito cambió, avisar, actualizarlo y pedir reconfirmación antes de crear el pedido o iniciar el pago.
- Si falta configuración de prueba, dejar Mercado Pago indisponible y mantener transferencia sujeta a las condiciones vigentes de compra.
- Una notificación inválida, un pago ajeno al pedido o un importe o moneda distintos del esperado no confirman el pedido. Una notificación repetida no duplica confirmaciones.
- Un pago pendiente, rechazado o abandonado deja el pedido en Nuevo hasta que un pago aprobado lo confirme o el personal lo cancele. No hay cancelación automática por plazo. El retorno muestra el estado que conoce el servidor. El reintento conserva el número de pedido, sus ítems y su importe.
- Una aprobación recibida para un pedido Cancelado se muestra como incidencia de pago en el detalle administrativo para revisión manual y conserva el estado terminal. Una notificación posterior tampoco reabre un pedido Finalizado.
- Si Mercado Pago informa una devolución o un contracargo de un pago aprobado, verificar el resultado y registrar una incidencia visible y única por el mismo evento. Conservar el estado del pedido y su fecha de confirmación previa.
- Si falla el inicio del pago, mostrar un mensaje amigable y conservar la posibilidad de recuperar la compra sin duplicar pedidos. Si el enlace de consulta es inválido, no revelar datos.

## Restricciones técnicas ya decididas

- Checkout Pro en modo prueba exclusivo. El responsable carga credenciales de prueba en variables de entorno. Los valores quedan fuera del repositorio y del chat. Las operaciones sensibles se realizan en el servidor.
- Webhooks validados e idempotentes según §§24–25. Este carril trabaja sin Supabase local, Docker ni pruebas e2e.
- El cierre de la feature usa pruebas automatizadas con respuestas simuladas de Mercado Pago, incluida la verificación de firma del webhook. La prueba integral manual de sandbox se documentará en `/build` para un preview público autorizado de Vercel, donde Mercado Pago pueda entregar el webhook. Su ejecución queda diferida y no condiciona el cierre.

## Criterios de aceptación

- [ ] CA-01 (RF-01). Transferencia conserva su recorrido con pedido Nuevo, total, retiro y enlace de WhatsApp. Las compras como invitado siguen disponibles.
- [ ] CA-02 (RF-01). Mercado Pago abre Checkout Pro de prueba para un pedido Nuevo único con el importe en ARS calculado en servidor. Un cambio de catálogo exige reconfirmación antes de iniciar el pago.
- [ ] CA-03 (RF-02, RF-03). La vuelta muestra el estado verificado o pendiente. Un pago válido aprobado registra la confirmación y cambia el pedido a Confirmado incluso si el comprador no vuelve.
- [ ] CA-04 (RF-03, RF-04). Una notificación inválida, ajena o de importe incorrecto no confirma el pedido. Dos avisos del mismo pago generan una sola confirmación.
- [ ] CA-05 (RF-02, RF-04). Un rechazo o abandono conserva el pedido sin confirmar. Una aprobación posterior a la cancelación conserva Cancelado y queda registrada para revisión.
- [ ] CA-06 (RF-01). Si Mercado Pago queda indisponible por falta de configuración en el ambiente, la compra por transferencia conserva su disponibilidad según la configuración general.
- [ ] CA-07 (RF-04). Ante rechazo o abandono, el comprador puede retomar Mercado Pago sobre el mismo número de pedido. Si hay un pago pendiente, no se inicia otro intento. El carrito se mantiene hasta la aprobación.
- [ ] CA-08 (RF-05). El detalle administrativo muestra medio, estado de pago e incidencias, incluida una aprobación tardía sobre un pedido Cancelado.
- [ ] CA-09 (RF-03, RF-04). Las pruebas automatizadas usan respuestas simuladas de Mercado Pago y ejercitan la verificación de firma del webhook con firmas válidas, inválidas y ausentes.
- [ ] CA-10. El paquete de build documenta los pasos para la prueba manual futura en un preview público de Vercel, incluido el retorno y la entrega del webhook de sandbox.
- [ ] CA-11 (RN-04). Mientras haya un cobro en curso el comprador no puede cambiar a transferencia para esa compra. Si se descarta el cobro en curso, la transferencia crea un pedido distinto y el pedido original conserva su medio de pago.
- [ ] CA-12 (RF-04, RN-02). Un pedido Nuevo pendiente o abandonado permanece Nuevo con el paso del tiempo. El personal puede cancelarlo según el contrato de admin-pedidos.
- [ ] CA-13 (RF-05). Una devolución o un contracargo verificado aparece en el detalle administrativo sin modificar el estado ni la fecha de confirmación del pedido. El reenvío de la notificación conserva una sola incidencia.

## Fuera de alcance

- Cobros reales, Checkout Bricks, ARCA, ejecución de devoluciones o resolución de contracargos desde la aplicación, conciliación automática, cancelación por plazo y cambios al checkout de transferencia ajenos a la incorporación del selector.
- Configuración comercial propia de cuotas, comisiones, descuentos o promociones.

## Dependencias y recursos

- `docs/referencia/LIBRERIA_BLANCO_MASTER_SPEC_v0.4.md` §§24–26. La spec ubica Checkout Pro como evolutivo y define notificaciones, validación e idempotencia.
- `docs/referencia/estudio-de-mercado.md`, sección de pagos. Sugiere Checkout Pro al inicio y Bricks en fase 2. Cuotas y comisiones aportan contexto comercial. La spec y el estudio difieren en el momento de incorporar Checkout Pro. El pedido actual habilita solo el evolutivo en sandbox.
- `docs-features/carrito-checkout/task.md` y las rutas citadas en Estado actual verificado.
- `docs-features/admin-pedidos/task.md` del worktree principal. Define transiciones, confirmación de pago, cancelación e interruptor. La implementación de este contrato no está presente en la rama de Mercado Pago.
- `resources/` sin adjuntos.

## Preguntas pendientes

Ninguna.

## Decisiones aprobadas

- 2026-12-06. Alcance comunicado por el IA Maker. Checkout Pro en sandbox, transferencia vigente, confirmación automática y respeto del ciclo de admin-pedidos.
- 2026-12-06. 1A y 2A. Reintento sobre el mismo pedido, carrito conservado hasta aprobación y sin otro intento con pago pendiente. El detalle administrativo muestra medio, estado e incidencias.
- 2026-12-06. 3B. El cierre exige pruebas automatizadas con respuestas simuladas y verificación de firma. La prueba manual integral queda documentada en el paquete de build para un preview público de Vercel y su ejecución no bloquea el cierre.
- 2026-12-06. 4A y 5A. Medio fijo para cada pedido. El cambio a transferencia requiere un nuevo pedido y descartar primero un cobro en curso. Pendientes y abandonados quedan en Nuevo hasta aprobación o cancelación manual.
- 2026-12-06. 6B. Las devoluciones y los contracargos notificados se registran como incidencias visibles, conservan el estado del pedido y se gestionan manualmente.

## Decisiones del relevamiento

- 2026-12-06. Conservar precio de catálogo, retiro y condición general de compra. Dejar al proveedor las opciones de financiación de prueba. Mantener el flujo por transferencia si falta configuración de Mercado Pago. Respetar estados terminales ante pagos tardíos y conservar evidencia para atención manual.
