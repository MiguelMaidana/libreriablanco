# Feature: Notificaciones por mail de pedidos

Estado: Aprobado por IA Maker  
Fecha de creación: 2026-12-08  
Última actualización: 2026-12-14

Fecha de aprobación: —

Estado de implementación (revisión 2026-12-14): Cerrada e integrada en `rehacer` el 2026-12-08 (`f76df1a` y ajustes posteriores). La aprobación final consta al cierre de esta task; dominio/remitente y activación de correo al cliente por ambiente: a confirmar.

El contenido aprobado se conserva como registro del alcance y del contexto de su relevamiento; las referencias a «hoy», borradores o pasos no iniciados describen ese momento. Esta cabecera no registra nuevas aprobaciones ni firmas del kit.

## Resumen

Recuperar el aviso interno por cada pedido nuevo mediante Resend e implementar el correo de resumen e instrucciones para el comprador, inicialmente apagado por configuración. Los envíos son complementarios a la compra y a WhatsApp: nunca condicionan la creación del pedido.

Este documento completa el relevamiento solicitado e incorpora las tres decisiones del responsable del 2026-12-08. Está listo para aprobación del IA Maker, sin preguntas pendientes. Permanece en Borrador: no constituye aprobación del input ni del diseño, no se firma ni se avanza al Explorador.

## Problema

El responsable informa que la versión anterior avisaba a la librería por mail al recibir un pedido y que esa capacidad quedó fuera de la reconstrucción. La tienda actual crea pedidos, pero el flujo revisado no envía correos. La librería necesita recuperar ese aviso y preparar la confirmación al cliente para cuando disponga de un dominio propio verificado.

## Objetivo

Que cada pedido nuevo pueda producir un aviso interno con información suficiente para atenderlo y un enlace al panel. Dejar disponible el correo al comprador con resumen e instrucciones de pago y retiro, desactivado inicialmente. Preservar el resultado del checkout, sus validaciones y su idempotencia aunque el servicio de correo no esté configurado o falle.

## Actores involucrados

- Comprador invitado: realiza el pedido y, cuando se habilite el envío, recibe el resumen en el email de contacto de esa compra.
- Personal de la librería: recibe el aviso interno y accede al pedido mediante el panel autenticado.
- Administrador autorizado: administra en Configuración del panel la casilla privada de notificaciones, el interruptor de mail al cliente y el remitente, con los permisos de configuración vigentes.
- Responsable del ambiente: carga `RESEND_API_KEY` y prepara remitente, destinatario permitido y dominio verificado cuando corresponda.
- Resend: proveedor de envío elegido por el responsable.

## Estado actual verificado

- `app/(store)/checkout/actions.ts` delega en `confirmarPedido` de `services/pedidos.ts`, que valida la entrada, pausa de compra, WhatsApp, catálogo, disponibilidad y precios antes de crear el pedido. El éxito público devuelve `{ tipo: "ok", token }`; no incluye datos de contacto ni filas de la base.
- `services/compra-datos.ts` crea el pedido mediante `create_order`. Su tipo de respuesta interna contiene `order_number`, `public_token`, `total` y `ya_existia`; actualmente descarta `ya_existia` al devolver `PedidoCreado` y no obtiene el UUID administrativo del pedido.
- La migración `supabase/migrations/20261211120000_admin_pedidos.sql`, presente sin commit en el árbol revisado, conserva `create_order` idempotente por `client_request_id`. Devuelve `ya_existia = true` tanto al recuperar una clave completada como ante una colisión concurrente. Esto es evidencia del archivo, no confirmación de aplicación en una base.
- `orders` conserva contacto y facturación de la compra en `contact_*` y `billing_*`; `order_items` conserva nombre, SKU, variante, precio, cantidad y subtotal del pedido. Ver `supabase/migrations/20261203120000_carrito_checkout.sql` y `20261205120200_create_order_snapshots.sql`. No corresponde reconstruir un mail con precios actuales o datos posteriores del cliente.
- En este árbol el medio de pago es `BANK_TRANSFER`; la restricción de `orders.payment_method` admite transferencia. `DatosCheckout` no tiene selector de medio de pago (`types/pedidos.ts`). No se verificó la rama externa de Mercado Pago.
- Existe `settings.email`, nullable, como dato público de contacto del comercio (`supabase/migrations/20261202120000_tienda_catalogo.sql`, `services/configuracion.ts`). No se encontró una casilla específica de notificaciones ni un interruptor de correo al cliente en las migraciones y configuración revisadas.
- `/admin/configuracion` permite consultar con `SETTINGS:VIEW` y editar con `SETTINGS:EDIT`. El formulario ya incluye Email en los datos de contacto. Ver `app/admin/(panel)/configuracion/page.tsx`, `actions.ts` y `components/admin/FormularioConfiguracion.tsx`. Estos archivos forman parte del trabajo de `admin-pedidos` y solo se leyeron.
- `services/configuracion-compra.ts` obtiene dirección, horarios, WhatsApp, instrucciones de retiro y datos de transferencia de `settings` (`transfer_alias`, `transfer_cbu`, `transfer_holder`, `transfer_bank`, `transfer_instructions`). No se consultaron valores de ningún ambiente.
- Los colores de marca están definidos en `app/globals.css`: por ejemplo `--primary: 0 72% 51%`, `--foreground: 0 0% 12%` y `--card: 0 0% 100%`.
- `package.json` no incluye `resend`. No se encontró envío de correo en los módulos actuales revisados.
- `utils/errores.ts` registra mensajes de errores. No garantiza por sí solo que un mensaje crudo del proveedor carezca de información sensible; el correo debe cumplir la regla de logging seguro del proyecto.
- Se leyeron mediante git `version-anterior:lib/shop/email.ts`, `version-anterior:lib/shop/email.test.ts` y `version-anterior:app/(shop)/checkout/actions.ts`. La referencia enviaba el aviso a `settings.email`, usaba `onboarding@resend.dev`, mantenía al cliente apagado con una constante, escapaba HTML e incluía el enlace al panel. No incluía versión texto ni facturación en el aviso; usaba URL y parte de la identidad comercial hardcodeadas y registraba errores crudos. Sirve como referencia funcional, no como implementación para copiar.
- La sección 59 de `docs/referencia/LIBRERIA_BLANCO_MASTER_SPEC_v0.4.md` considera los emails una evolución y pide no bloquear el MVP por su integración. Esta solicitud explícita del responsable incorpora esa evolución; se mantienen WhatsApp y los principios de las secciones 2 y 68.

## Conocimiento aportado por el IA Maker

- Fuente: sesión `C:/dev/tsoft/libreriablanco-docs/sesiones/mail-paso0.md`, con decisiones del responsable del 2026-12-08, cuya lectura y seguimiento fueron solicitados expresamente en el chat.
- Recuperar el aviso interno por cada pedido nuevo con template de marca.
- Proveedor Resend y nueva dependencia `resend` expresamente aprobados. La clave se llama `RESEND_API_KEY`, solo de servidor; su carga corresponde al responsable.
- Implementar el correo al cliente, pero dejarlo apagado por configuración hasta tener dominio propio verificado en Resend. Remitente de prueba: `onboarding@resend.dev`.
- Según el contexto aportado, sin dominio verificado la cuenta utilizada solo puede enviar a la casilla dueña de la cuenta. Esta condición y la coincidencia del destinatario deberán validarse operativamente; no se verificaron cuenta, dominio ni reglas actuales del proveedor durante este relevamiento.
- El envío nunca debe bloquear ni hacer fallar la creación; los reintentos idempotentes no deben duplicarlo. Sin clave no se intenta enviar.
- Hay una integración de Mercado Pago en desarrollo por otra cuenta en `C:/dev/tsoft/libreriablanco-arca`, rama `feat/mercadopago`. El responsable decidió diferir el aviso por pago confirmado hasta después de unir esa feature; no integra esta entrega.
- En el chat del 2026-12-08 el responsable resolvió P-01 = B, P-02 = A y P-03 = A; se registran en Decisiones aprobadas. Solicitó mantener la task sin aprobación final ni firma.
- Solo se solicita Paso 0. No modificar trabajo de `admin-pedidos`, no hacer commits y escribir UTF-8 sin BOM.

## Flujo principal

1. El comprador realiza el checkout actual; el servidor valida y confirma el pedido con sus datos definitivos.
2. Solo una creación nueva habilita el aviso de pedido recibido. Recuperar el mismo pedido por un reintento no genera otro envío por destinatario.
3. Con clave y configuración válidas, la librería recibe el aviso en la casilla privada de notificaciones configurada en el panel; si no está cargada, se usa `settings.email`. Incluye número, ítems, cantidades, total, medio de pago, contacto, facturación si existe y enlace al pedido del panel.
4. El correo al cliente se omite mientras su configuración esté apagada. Cuando se habilite bajo las condiciones aprobadas, se envía al contacto del pedido con resumen e instrucciones de pago y retiro del comercio.
5. La compra devuelve su resultado normal. Ausencia de clave, omisión de un envío o fallo de correo no elimina el pedido ni convierte el checkout exitoso en error. Los fallos se registran de forma segura.

## Requerimientos funcionales

- RF-01: Enviar a la librería un aviso por pedido nuevo a una casilla de notificaciones configurable en Configuración del panel, privada y no expuesta en la tienda ni en lecturas públicas. Si la casilla no está cargada, usar como fallback el email público `settings.email`.
- RF-02: El aviso interno contiene número del pedido, nombres de los ítems y variantes cuando existan, cantidades, total, medio de pago registrado, nombre/apellido, email y teléfono del comprador, datos de facturación presentes y enlace a `/admin/pedidos/[id]` para el pedido correcto.
- RF-03: Implementar un correo al cliente con número, resumen de ítems, cantidades y total, e instrucciones de pago y retiro correspondientes. Para el medio actual, incluir los datos de transferencia disponibles y la indicación de comprobante/coordinación por WhatsApp según configuración del comercio.
- RF-04: Administrar en Configuración del panel el interruptor de mail al cliente y el remitente. El envío al cliente comienza apagado y no exige cambiar código para habilitarlo tras verificar el dominio. Administrar estos controles y la casilla privada con `SETTINGS:VIEW` para consulta y `SETTINGS:EDIT` para edición, con validación y autorización en servidor. El origen del sitio se configura por ambiente fuera del alcance editable del panel y del comprador.
- RF-05: Producir HTML con colores de marca actuales, datos dinámicos escapados, estructura accesible y lectura cómoda en celular, junto con una versión de texto con la información y enlaces esenciales.
- RF-06: Aislar los fallos de configuración y envío del resultado de la compra, incluidos rechazos del proveedor, excepciones y demoras. El correo no debe ser condición para confirmar el pedido.
- RF-07: No intentar envíos sin `RESEND_API_KEY`; no duplicar correos por doble clic, reintento o solicitudes concurrentes con la misma clave de checkout.
- RF-08: Registrar fallos de correo en servidor sin clave, contenido completo del mensaje, datos fiscales, emails, teléfonos ni otros datos personales. No mostrar errores técnicos de Resend al comprador.
- RF-09: Notificar únicamente el evento pedido nuevo. No implementar reenvíos manuales ni automáticos, recuperación de fallos o envíos retroactivos al cambiar la configuración. El aviso por pago confirmado de Mercado Pago se difiere hasta después de unir esa feature.

## Reglas de negocio

- RN-01: Aviso de pedido recibido no significa confirmación de pago. Un pedido por transferencia conserva su estado y las instrucciones actuales.
- RN-02: El destinatario del cliente proviene del contacto guardado en ese pedido; los datos comerciales provienen de configuración. No se admiten destinatarios internos, remitentes, precios ni totales arbitrarios enviados por el navegador.
- RN-03: Los contenidos reflejan los snapshots del pedido; no se incluyen costos, márgenes ni notas internas. La facturación se limita a los datos que el comprador efectivamente cargó.
- RN-04: Remitente de prueba `onboarding@resend.dev`; cliente desactivado hasta contar con dominio propio verificado. Habilitar una opción no demuestra por sí solo que el dominio esté verificado.
- RN-05: Cada destinatario tiene como máximo un envío del evento pedido nuevo ante reintentos del checkout. En esta entrega no hay reenvío ni recuperación de fallos; cambiar o habilitar la configuración no genera envíos para pedidos históricos.
- RN-06: Los enlaces del panel conservan autenticación y permisos; el correo no otorga acceso administrativo ni cambia la información pública de `/compra-exitosa`.
- RN-07: La casilla privada tiene prioridad sobre `settings.email`; el fallback se aplica cuando no está cargada. Un rechazo del proveedor no habilita un segundo envío a otra casilla. La dirección privada no debe aparecer en contenido, respuestas ni datos públicos de la tienda.

## Contratos y datos conocidos

- Entrada pública de compra: se conserva `DatosCheckout` y las líneas actuales; no se agregan campos de notificaciones al contrato público como efecto secundario.
- Salida pública: se conserva `ResultadoCheckout`, incluido el éxito `{ tipo: "ok", token }`. No exponer contacto, facturación ni estado del proveedor.
- Pedido: `orders.id`, `order_number`, `payment_method`, `total`, `contact_first_name`, `contact_last_name`, `contact_email`, `contact_phone` y `billing_document_type`, `billing_document_number`, `billing_tax_condition`, `billing_business_name` cuando estén presentes.
- Ítems: snapshots de nombre y variante, `quantity`, `unit_price`, `subtotal`; los valores se toman del pedido definitivo, nunca se recalculan desde precios del navegador.
- Idempotencia: `claveSolicitud` corresponde a `client_request_id`; `ya_existia` existe en el resultado de la RPC actual. La forma de aprovecharlo y resolver el UUID del enlace corresponde al Planificador.
- Configuración existente: `settings.email` y datos comerciales, de transferencia, retiro y WhatsApp ya mencionados. Los nuevos controles funcionales son casilla privada, interruptor del cliente y remitente, administrados en Configuración del panel. Los nombres de campos y su almacenamiento corresponden al Planificador, preservando la privacidad pese a que `settings` actualmente se lee públicamente.
- Origen absoluto de los enlaces: configuración por ambiente fuera del alcance editable del panel y del comprador. El mecanismo y nombre de configuración corresponden al diseño; el valor de cada ambiente se carga operativamente, sin copiar la URL fija de la versión anterior.

## Casos borde y manejo de errores

- Sin clave: cero intentos de envío, compra disponible y resultado normal.
- Casilla privada no cargada: usar `settings.email`. Si tampoco hay email público válido, no intentar el envío interno ni comprometer el pedido; registrar el problema sin exponer valores. Rechazar una casilla privada inválida al guardar la configuración; ante un valor inválido persistido o un destinatario no permitido por la cuenta de prueba, registrar el fallo sin comprometer el pedido ni intentar otra casilla por ese fallo.
- Correo al cliente apagado: cero intentos al comprador, incluso si hay clave y el contacto es válido.
- Resend devuelve error, rechaza la solicitud o demora: el pedido permanece confirmado como creación; no se obliga al comprador a repetirlo. Un fallo de una audiencia no debe impedir el otro envío habilitado.
- Dos solicitudes simultáneas con la misma clave o reintento tras perder la respuesta: un pedido y ningún correo duplicado por audiencia. Un segundo pedido real con clave diferente constituye un evento nuevo.
- Validación fallida, compra pausada, catálogo cambiado o creación fallida: no enviar aviso de pedido nuevo.
- Cliente ya existente con contacto actualizado en esta compra: utilizar el contacto del pedido, no sustituirlo por el registro histórico del cliente.
- Datos de facturación o de transferencia/retiro opcionales ausentes: omitir los campos vacíos sin inventar valores ni mostrar `null`/`undefined`; conservar las instrucciones disponibles.
- Texto con etiquetas, comillas, caracteres especiales o nombres largos: mostrar como contenido, sin ejecutar HTML y manteniendo legibilidad móvil y versión texto.
- Error de correo después de persistir el pedido: no revertir la transacción, cambiar el estado de pago ni generar un nuevo pedido para recuperarlo. No reenviar ni recuperar la entrega en esta feature.

## Restricciones técnicas ya decididas

- Resend y dependencia `resend` aprobados por el responsable; no se instala nada en Paso 0.
- `RESEND_API_KEY` solo en servidor. No leer ni editar archivos `.env*`; documentar únicamente el nombre de la clave, nunca su valor.
- HTML escapado, versión texto, colores de `app/globals.css`, accesibilidad y compatibilidad móvil.
- Casilla de notificaciones privada con fallback al email público; casilla, interruptor del cliente y remitente administrados en Configuración del panel. Origen del sitio configurado por ambiente fuera del alcance editable. El diseño debe preservar la privacidad sin exponer nuevos datos privados mediante las lecturas públicas actuales de `settings`.
- Mantener la aplicación única, las validaciones de servidor, RLS y permisos vigentes; no incorporar servicios, dependencias adicionales ni decisiones de arquitectura sin la aprobación correspondiente.
- La estrategia de ejecución del envío, idempotencia, límites temporales y eventual persistencia corresponde al diseño posterior. No se prescribe aquí una cola, cron, tabla ni API.
- Este relevamiento solo escribe en `docs-features/notificaciones-mail/`. El trabajo sin commit de `admin-pedidos` y del resto del árbol se preserva.

## Criterios de aceptación

- [ ] CA-01 (RF-01, RF-02): Con clave y destinatario de prueba permitido, un pedido nuevo por transferencia genera un aviso interno con sus ítems, variantes, cantidades, total, medio de pago y contacto correctos; con facturación ingresada también incluye sus campos y, sin ella, no inventa datos.
- [ ] CA-02 (RF-02): El enlace interno abre el pedido correcto en el panel del ambiente correspondiente y conserva el requisito de sesión/permisos.
- [ ] CA-03 (RF-03, RF-04): La configuración inicial no envía al cliente. Con envío habilitado y remitente/dominio válidos, recibe su resumen e instrucciones vigentes de transferencia, comprobante por WhatsApp y retiro, sin datos de otros pedidos.
- [ ] CA-04 (RF-05): Ambas audiencias disponen de HTML y texto coherentes; el HTML usa la marca actual, es legible en móvil y no interpreta etiquetas incluidas en datos dinámicos. La revisión contempla nombres largos y campos opcionales ausentes.
- [ ] CA-05 (RF-06, RF-08): Al simular rechazo, excepción y demora del proveedor, el checkout conserva su éxito y el pedido persistido; no muestra errores técnicos ni filtra información sensible en logs. El fallo de un envío no bloquea el otro habilitado.
- [ ] CA-06 (RF-07): Sin `RESEND_API_KEY`, se puede completar la compra y no se invoca el proveedor.
- [ ] CA-07 (RF-07): Doble clic, repetición de la misma clave y concurrencia producen un solo pedido y como máximo un correo por audiencia para ese evento. Un pedido distinto sí genera su propio aviso.
- [ ] CA-08 (RF-06, RF-07): Compras rechazadas, pausadas o pendientes de aceptar cambios del carrito no producen correos de pedido nuevo.
- [ ] CA-09 (RF-02, RF-03): Un cambio posterior del catálogo o de la ficha del cliente no altera los datos del pedido usados en la notificación; no se incluyen costos, márgenes ni notas internas.
- [ ] CA-10 (contratos): El checkout y `/compra-exitosa` conservan sus contratos y privacidad, y WhatsApp continúa disponible según su configuración actual.
- [ ] CA-11 (RF-01): Con casilla privada cargada, el aviso interno se dirige a ella y no al email público. Sin casilla privada, se dirige a `settings.email`; si ambos faltan, la compra funciona sin intento de envío interno. Un rechazo del proveedor no provoca envío a la otra casilla.
- [ ] CA-12 (RF-01, RF-04): La casilla privada no aparece en la tienda, sus respuestas ni sus lecturas públicas. Solo usuarios con `SETTINGS:VIEW` pueden consultar la configuración de notificaciones y solo quienes tienen `SETTINGS:EDIT` pueden cambiarla; los intentos directos sin permiso y las direcciones inválidas se rechazan en servidor.
- [ ] CA-13 (RF-04): Desde Configuración del panel se puede cambiar la casilla, el remitente y el interruptor del cliente sin modificar código. El cliente comienza apagado. El origen de los enlaces procede de la configuración del ambiente y no se puede modificar desde el panel ni mediante la entrada del comprador.
- [ ] CA-14 (RF-09): Un fallo de entrega no genera reenvíos manuales ni automáticos; repetir el checkout o habilitar/cambiar la configuración no reenvía correos de pedidos existentes. La confirmación de pago de Mercado Pago no se incorpora como disparador en esta entrega.

## Fuera de alcance

- Implementar o modificar Mercado Pago, sus webhooks o su rama de trabajo. El mail por pago confirmado queda para después de unir esa feature, fuera de esta entrega.
- Emisión o envío de facturas ARCA, adjuntos fiscales, campañas, marketing, registro de compradores, avisos de envío/cancelación u otros eventos no solicitados.
- Contratar dominio, gestionar DNS, verificar una cuenta real de Resend o enviar correos reales durante Paso 0.
- Panel de historial de entrega, reenvíos manuales o automáticos y recuperación de fallos de entrega.
- Implementación, migraciones, cambios de `admin-pedidos`, instalación de dependencias, commits, firma del input o avance al Explorador en este turno.

## Dependencias y recursos

- `resources/`: creado y sin adjuntos. No se copiaron archivos externos ni código histórico.
- Sesión externa indicada por el IA Maker: fuente del alcance y las decisiones del 2026-12-08; no se requiere su copia permanente para entender esta task.
- Referencias históricas en git: `version-anterior:lib/shop/email.ts`, `version-anterior:lib/shop/email.test.ts`, `version-anterior:app/(shop)/checkout/actions.ts`.
- Evidencia local: rutas enumeradas en Estado actual verificado; spec maestra, secciones 2, 59 y 68; reglas de `AGENTS.md`.
- Dependencia de coordinación: `admin-pedidos` está en validación final y tiene cambios sin commit. La configuración y `create_order` revisadas incluyen ese trabajo; antes del diseño deberá confirmarse su versión final sin sobrescribirlo.
- Dependencia operativa: responsable configura clave y destinatario permitido; posteriormente verifica dominio/remitente para habilitar clientes. No se relevaron credenciales ni datos reales.
- Dependencia externa informada: integración de Mercado Pago en otro workspace; no inspeccionada ni modificada.
- En etapas posteriores deberán documentarse en el paquete de build los pasos por ambiente y, si se decide cambiar esquema, referenciar migraciones únicas conforme al kit. Aquí no se crean artefactos de implementación.

## Preguntas pendientes

Ninguna.

## Decisiones aprobadas

- 2026-12-08, aportadas por el responsable en la sesión: Resend; dependencia `resend` autorizada; clave de servidor `RESEND_API_KEY`; aviso interno de pedido nuevo; correo al cliente implementado e inicialmente apagado; remitente de prueba `onboarding@resend.dev`; habilitación del cliente condicionada a dominio propio verificado.
- 2026-12-08: los fallos de envío no afectan la creación, sin clave no se envía, sin duplicados por reintentos idempotentes, HTML escapado con marca actual y versión texto.
- 2026-12-08, **P-01 = B**: casilla de notificaciones configurable en Configuración del panel, privada y no expuesta en la tienda, con fallback al email público de `settings` cuando no esté cargada.
- 2026-12-08, **P-02 = A**: interruptor de mail al cliente y remitente administrados en Configuración del panel; origen del sitio por ambiente fuera del alcance editable. El cliente comienza apagado y se habilita solo tras verificar el dominio.
- 2026-12-08, **P-03 = A**: solo pedido nuevo, sin reenvío. El aviso por pago de Mercado Pago queda para después de unir esa feature.
- 2026-12-08: actualizar únicamente esta task y detenerse, sin código ni commits. Las decisiones de alcance están cerradas; el documento permanece en Borrador, listo para que el IA Maker lo marque como Aprobado. No se registra aprobación final ni firma del input en este turno.

- 2026-12-08 · Aprobación final: el responsable aprueba la task tal cual, con P-01 = B, P-02 = A y P-03 = A. Estado: Aprobado por IA Maker. La firma la ejecuta el responsable en su terminal.
