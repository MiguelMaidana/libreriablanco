# Feature: Administración de pedidos, clientes y configuración

Estado: Aprobado por IA Maker  
Fecha de creación: 2026-12-05  
Última actualización: 2026-12-14

Fecha de aprobación: 2026-12-05

Estado de implementación (revisión 2026-12-14): Cerrada e integrada en `rehacer` el 2026-12-08 (`c04dc00`); cancelaciones/devoluciones posteriores integradas por separado.

El contenido aprobado se conserva como registro del alcance y del contexto de su relevamiento; las referencias a «hoy», borradores o pasos no iniciados describen ese momento. Esta cabecera no registra nuevas aprobaciones ni firmas del kit.

## Resumen

Tercera feature del backoffice: gestión de pedidos y solicitudes de arrepentimiento, consulta y gestión de clientes, configuración del comercio y dashboard operativo en `/admin`. Relevamiento aprobado explícitamente por el IA Maker el 2026-12-05, incluidas las decisiones adicionales DR-01 a DR-04, limitado al Paso 0. La firma queda a cargo del responsable en su terminal; no fue ejecutada por esta sesión. El Orquestador no se inició.

## Problema

La tienda ya registra compras como invitado y solicitudes de arrepentimiento, pero el administrador todavía no tiene las pantallas operativas para gestionarlas. Los datos del comercio se cargan manualmente mediante pasos de `/build`.

## Objetivo

Permitir al personal autorizado consultar y gestionar la operación de ventas por transferencia y WhatsApp desde el panel, sin Mercado Pago ni ARCA, y configurar el comercio sin cargar sus datos manualmente en la base.

## Actores involucrados

- Superadministrador y usuarios administrativos con los permisos correspondientes de Pedidos, Clientes y Configuración.
- Comprador invitado: origina pedidos y solicitudes de arrepentimiento desde la tienda, sin cuenta administrativa.
- Personal de la librería: valida manualmente el comprobante y coordina el retiro por WhatsApp.

## Estado actual verificado

- `app/admin/(panel)/page.tsx` muestra saludo y accesos según permisos; todavía no presenta métricas operativas.
- `supabase/migrations/20261204120000_admin_acceso.sql` siembra la matriz de permisos: módulos `ORDERS`, `CUSTOMERS`, `SETTINGS` y acciones `VIEW`, `CREATE`, `EDIT`, `DELETE`, además de los otros módulos. `types/admin.ts` conserva esos códigos. La existencia del permiso no implica que toda acción esté dentro de esta feature.
- `supabase/migrations/20261203120000_carrito_checkout.sql` crea `customers`, `orders`, `order_items` y `withdrawal_requests`, sin acceso público a datos de compradores o pedidos. Es evidencia del esquema versionado; no se consultó ningún ambiente desplegado.
- Los pedidos nacen como `NEW`, con método `BANK_TRANSFER`, `payment_confirmed_at` nulo y número correlativo `LB-<n>` desde `LB-1001`. Los únicos estados admitidos hoy son `NEW`, `COMPLETED`, `CANCELLED`.
- `orders` guarda snapshots de contacto y datos fiscales. El cliente se identifica por email normalizado único; una nueva compra no actualiza la ficha de un cliente existente. Los ítems guardan nombre, SKU, variante, precio, cantidad y subtotal históricos.
- `order_items.unit_cost_snapshot` existe y es nullable. La migración de carrito-checkout no lo llena. No se verificó ni se modificó el trabajo paralelo de admin-catalogo.
- `withdrawal_requests` conserva código `ARR-…`, número de pedido ingresado, email, motivo opcional y fecha; no tiene estado de atención ni vínculo validado con `orders`. El formulario público no revela si existe el pedido (`docs-features/carrito-checkout/task.md`).
- `settings.id = 1` contiene nombre, sucursal, contacto, redes, textos del hero, WhatsApp, transferencia y textos de compra. Fuentes: migraciones `20261202120000_tienda_catalogo.sql` y `20261203120000_carrito_checkout.sql`.
- `services/configuracion-compra.ts` habilita hoy la compra únicamente cuando hay un WhatsApp válido. El interruptor explícito de la spec 34 todavía no existe.
- Los textos de comprobante y consulta de envío son configurables; `utils/whatsapp.ts` tiene un mensaje general fijo. La plantilla de comprobante usa `{pedido}` y `{total}`; a la consulta de envío se agrega el número en compra exitosa.
- `/build` documenta la carga manual de contacto y transferencia. El paso de tienda-publica dice que no se cargue CBU/alias en `settings`; la decisión posterior de carrito-checkout autoriza expresamente esos datos públicos allí. Se conserva esta decisión posterior, también registrada en su task y migración.

## Conocimiento aportado por el IA Maker

- Admin-acceso está hecha. Admin-catalogo está en relevamiento paralelo por otra sesión.
- El alcance solicitado incluye lista y detalle de pedidos, estados y transiciones (spec 21–23), clientes (29), solicitudes de arrepentimiento, configuración del comercio y dashboard (33–34).
- La rentabilidad utiliza `order_items.unit_cost_snapshot`, que admin-catalogo empieza a llenar. Este relevamiento no debe asumir costos retroactivos ni sustituirlos por costos actuales.
- Solo Paso 0: no planificar ni tocar código. No modificar `docs-features/admin-catalogo/` ni `tsoft-dev/admin-catalogo/`.

## Flujo principal

1. El usuario ingresa al panel con la sesión y permisos vigentes de admin-acceso.
2. Consulta el dashboard y accede a las secciones autorizadas.
3. Busca o filtra pedidos, abre su detalle histórico y coordina por WhatsApp.
4. Confirma la recepción de la transferencia (Nuevo → Confirmado), finaliza al retirarse el pedido (Confirmado → Finalizado) o cancela desde Nuevo o Confirmado. Finalizado y Cancelado son terminales.
5. Consulta clientes, sus pedidos y métricas; puede editar nombre, apellido, teléfono y datos fiscales con autorización, sin cambiar email ni snapshots históricos.
6. Revisa la bandeja de arrepentimiento y marca las solicitudes como atendidas, con responsable, fecha y nota interna opcional, sin cancelar automáticamente el pedido.
7. Configura los campos actuales del comercio, el mensaje general de WhatsApp y la habilitación de compras, con el efecto de pausa definido en RF-06.

## Requerimientos funcionales

- RF-01: Listar y consultar el detalle de pedidos existentes, con filtros por Nuevo, Confirmado, Finalizado, Cancelado y Todos. Buscar por número, nombre, email o teléfono guardados en el snapshot del pedido; filtrar por rango de fecha de creación. Mostrar recientes primero, 20 por página, conservando búsqueda y filtros al navegar. Se incorpora Confirmado por decisión 1B del responsable, comunicada por el IA Maker.
- RF-02: Mostrar número, fecha, estado, datos de contacto y fiscales guardados en el pedido, ítems con variante y precios históricos, cantidades, subtotales, total y método de pago. WhatsApp abre el teléfono guardado en el snapshot con «Hola {nombre}, te contactamos de Librería Blanco por tu pedido {pedido}.». Si el teléfono no es utilizable, informar y no generar un enlace inválido. No sustituir ese teléfono por el actual de la ficha del cliente.
- RF-03: Permitir únicamente Nuevo → Confirmado, Confirmado → Finalizado, Nuevo → Cancelado y Confirmado → Cancelado. Confirmado significa que llegó la transferencia y el pedido se prepara o está listo para retirar; registra `payment_confirmed_at`. Finalizado significa que el pedido fue retirado. No hay confirmación bancaria automática ni estados separados de preparación/listo para retirar. Finalizado y Cancelado son terminales, sin reapertura ni salto directo Nuevo → Finalizado. Cancelar conserva una confirmación de pago previa y no ejecuta reembolso.
- RF-03b: Confirmar, finalizar y cancelar requieren confirmación de la persona; cancelar exige motivo obligatorio. El detalle muestra historial de cambios de estado con autor, fecha, estado anterior/nuevo y motivo cuando corresponda. Rechazar acciones basadas en un estado desactualizado y pedir revisar el vigente; reintentos no duplican transiciones ni registros del historial.
- RF-04: Consultar y buscar clientes por nombre, teléfono o email, mostrando ficha e historial de pedidos de todos los estados, cantidad de compras, total comprado y última compra (spec 29 y 95). Se pueden editar nombre, apellido, teléfono y datos fiscales; el email no es editable. Sin alta/baja manual ni fusión de clientes. La edición no altera snapshots de pedidos ni la regla vigente de checkout: una nueva compra no actualiza una ficha existente. Cantidad y total consideran solo Confirmados y Finalizados, incluso históricos sin fecha de pago según RN-12; última compra se determina por confirmación de pago con la advertencia allí definida. Historial resumido: número, fecha de creación, estado e importe, sin ítems, datos fiscales del pedido ni costos; abrir detalle exige Pedidos:Ver. Validar los campos editables con las reglas de checkout y conservar la opcionalidad fiscal, sin exigir completar datos fiscales que no existían. Clientes e historial usan paginación de 20, clientes por apellido/nombre y pedidos recientes primero.
- RF-05: Consultar solicitudes de arrepentimiento en una bandeja con estados Pendiente y Atendida, filtros Pendiente/Atendida/Todas, búsqueda por código/número de pedido/email, recientes primero y 20 por página. Conservar cada solicitud, incluidas duplicadas. Al atender, registrar quién y cuándo atendió, y permitir nota interna opcional. Atendida es terminal, sin reapertura. Atender no cancela automáticamente el pedido. La respuesta ocurre fuera del sistema mediante los datos disponibles, sin envío automático de email ni reembolso.
- RF-05b: Cotejar número ingresado y email contra el snapshot del pedido: coincidencia de ambos muestra enlace al pedido; solo número coincidente advierte discrepancia de email y permite revisar el pedido; sin pedido coincidente, mostrar «Pedido no encontrado» sin descartar la solicitud. No asumir identidad del solicitante con email discrepante ni generar WhatsApp a partir de su email. Este cotejo es solo administrativo: no modifica la constancia ni las respuestas públicas de arrepentimiento.
- RF-06: Administrar todos los campos actuales de `settings`: nombre comercial, sucursal, dirección, teléfono, email, horarios, Facebook, Instagram, número de WhatsApp, título/subtítulo/texto del botón/destino del hero, alias, CBU/CVU, titular, banco/billetera, instrucciones de transferencia, plantillas de comprobante y consulta de envío y texto de retiro. Agregar mensaje general de WhatsApp configurable e interruptor Compra habilitada. Logo, razón social/CUIT e imagen del hero quedan diferidos. Apagar el interruptor permite navegar, consultar y usar el carrito, pero bloquea Finalizar compra y crear nuevos pedidos en servidor, también desde un checkout abierto. Mensaje: «La compra online está pausada. Podés consultarnos por WhatsApp», con enlace solo si hay número válido; sin él, mostrar solo la primera oración. Compra efectiva exige interruptor encendido y WhatsApp válido. Encendido inicial para preservar el comportamiento existente. No afecta pedidos ya creados, compra exitosa ni recepción de arrepentimientos.
- RF-06b: Conservar opcionalidad de contacto y transferencia: campos vacíos permitidos, con los comportamientos públicos actuales para datos ausentes. Nombre/sucursal y textos del hero/botón, compra/retiro y mensaje general no vacíos. Validar WhatsApp con 8–15 dígitos, email de contacto si se completa, redes HTTPS, destino del hero como ruta interna sin redirección externa y CBU/CVU con 22 dígitos si se completa. Mantener límites vigentes: alias hasta 60 caracteres, titular/banco hasta 120, instrucciones de transferencia y textos de comprobante/envío/retiro hasta 500. Mensaje general: texto plano de hasta 500 caracteres. Sin HTML ejecutable en textos ni vistas previas.
- RF-06c: Plantilla de comprobante exige `{pedido}` y `{total}` y rechaza marcadores desconocidos. Mensaje general y consulta de envío son texto libre, sin interpolación de marcadores; mantener agregado de número de pedido al consultar envío desde compra exitosa. Mostrar ayuda y vista previa con datos ficticios, sin abrir WhatsApp ni enviar mensajes al guardar. El mensaje general configurable reemplaza el mensaje general fijo en los puntos de consulta general que ya lo usan; no reemplaza mensajes específicos de producto, lista de útiles, arrepentimiento ni el contacto administrativo del pedido. Antes de editar, conservar textos existentes; al guardar una plantilla nueva o modificada exigir la validación indicada.
- RF-10: Ediciones de clientes y configuración mediante guardado explícito. Sin cambios parciales si falla la validación; preservar lo ingresado y mostrar errores por campo. Avisar al navegar con cambios sin guardar y rechazar sobreescritura de una versión desactualizada, permitiendo revisar datos vigentes antes de volver a guardar. Registrar autor, fecha, entidad y campos modificados en auditoría interna, sin nueva pantalla de consulta ni duplicar valores personales completos del cliente en el registro. La auditoría es persistencia administrativa privada, distinta del log técnico; el log técnico no contiene datos personales completos, notas ni datos bancarios.
- RF-07: Dashboard operativo ampliado: contadores de Nuevos, Confirmados pendientes de retiro y arrepentimientos Pendientes; productos publicados y no disponibles; cantidad e importe de ventas de hoy, semana y mes; ganancia estimada del mes; cinco productos más vendidos del mes por unidades; accesos autorizados. Las ventas consideran pedidos actualmente Confirmados o Finalizados, por fecha de confirmación del pago, excluyendo Nuevos y Cancelados. Períodos en America/Argentina/Buenos_Aires, semana desde lunes y mes calendario. No incluir gráficos ni más vistos. Bloques de pedidos/ventas/arrepentimiento requieren `ORDERS:VIEW`, productos `PRODUCTS:VIEW`, Agregar producto `PRODUCTS:VIEW` + `PRODUCTS:CREATE`, costos/ganancia `ORDERS:VIEW` + `PRICES:VIEW`. Los bloques no autorizados no exponen sus datos.
- RF-08: Calcular ganancia estimada sumando `(unit_price - unit_cost_snapshot) × quantity` solo en líneas con costo histórico. Si faltan costos, rotular el resultado como ganancia parcial e indicar cuántas líneas y qué importe vendido quedan sin costo; no presentar ganancia total ni margen global como completos. Costo cero es conocido y válido; pérdidas se muestran. Nunca usar costo actual para rellenar snapshots ausentes. Con todas las líneas sin costo, indicar que no se puede estimar la ganancia, evitando mostrar cero como ganancia conocida. Sin ventas, mostrar estado vacío o cero ventas sin advertencia de costos faltantes.
- RF-09: Respetar permisos de admin-acceso en cada pantalla y operación, incluidos accesos directos. Costos históricos y rentabilidad requieren simultáneamente `ORDERS:VIEW` y `PRICES:VIEW`, tanto en el detalle como en dashboard; los importes de venta de pedidos requieren `ORDERS:VIEW`. El Superadministrador conserva el acceso previsto por admin-acceso. Aplicar la matriz siguiente; cualquier modificación requiere además Ver del módulo.

| Operación | Permiso requerido |
| --- | --- |
| Listar/ver pedidos y sus snapshots de comprador e historial de estados; consultar arrepentimientos | `ORDERS:VIEW` |
| Confirmar o finalizar pedido; marcar arrepentimiento Atendida y guardar su nota | `ORDERS:VIEW` + `ORDERS:EDIT` |
| Cancelar pedido con motivo | `ORDERS:VIEW` + `ORDERS:DELETE` (Eliminar/Anular) |
| Ficha de cliente, historial resumido y métricas de compras | `CUSTOMERS:VIEW` |
| Abrir el detalle de un pedido desde Clientes | `ORDERS:VIEW`, además de `CUSTOMERS:VIEW` para entrar a Clientes |
| Editar datos permitidos del cliente | `CUSTOMERS:VIEW` + `CUSTOMERS:EDIT` |
| Consultar/guardar configuración | `SETTINGS:VIEW` / `SETTINGS:VIEW` + `SETTINGS:EDIT` |
| Costos y rentabilidad en detalle/dashboard | `ORDERS:VIEW` + `PRICES:VIEW` |

Ver un pedido no exige adicionalmente Clientes:Ver para acceder a los snapshots del comprador. Clientes:Ver por sí solo no permite abrir el detalle completo de pedidos ni obtener costos. CREATE/DELETE de Clientes y CREATE/DELETE de Configuración no habilitan operaciones adicionales en esta feature.

## Reglas de negocio

- RN-01: Compra como invitado; cliente no es usuario administrativo.
- RN-02: Pago por transferencia, comprobante y coordinación del retiro por WhatsApp; sin automatización bancaria.
- RN-03: Preservar snapshots de pedidos e ítems al cambiar catálogo o ficha del cliente.
- RN-04: Precio, total, disponibilidad y permisos tienen fuente de verdad en servidor.
- RN-05: No agregar stock cuantitativo, estados logísticos adicionales ni tracking público. Confirmado concentra preparación/listo para retirar; Finalizado registra el retiro, según decisión explícita del responsable.
- RN-06: El costo actual del producto no reemplaza `unit_cost_snapshot` para calcular rentabilidad histórica.
- RN-07: Ventas del dashboard y métricas del cliente usan Confirmados y Finalizados. Las fechas se basan en `payment_confirmed_at`, no creación ni retiro; la excepción de históricos sin fecha está en RN-12. Cancelar excluye el pedido de esos indicadores aunque conserve su confirmación previa; el indicador no representa una conciliación bancaria ni una devolución. Finalizar un Confirmado no vuelve a contabilizarlo ni cambia su período de venta.
- RN-08: La última compra del cliente es la confirmación más reciente de un pedido que siga Confirmado o Finalizado, salvo advertencia por fechas desconocidas de RN-12; sin compras que cumplan la condición de estado, cantidad y total son cero y no hay fecha de última compra.
- RN-09: Ranking mensual: sumar unidades de variantes de un mismo producto, aplicar la misma base de estados/fecha de pago de las ventas y ordenar por unidades descendentes, luego importe descendente y nombre ascendente. Mostrar hasta cinco productos. Productos sin referencia vigente conservan sus snapshots como referencia histórica, sin agrupar indiscriminadamente todos los product_id nulos.
- RN-10: Productos publicados cuenta productos publicados; no disponibles cuenta productos publicados no comprables según disponibilidad vigente del producto y sus variantes, con la misma regla de disponibilidad que la tienda. No contar variantes como productos separados.
- RN-11: Verificar habilitación efectiva de compra en servidor al confirmar. Un pedido cuya creación ya se completó sigue válido aunque después se apague el interruptor; apagar no cancela pedidos ni vacía el carrito.
- RN-12: Confirmado/Finalizado histórico sin `payment_confirmed_at`: conservar visible con «Fecha de pago no registrada», incluir en cantidad/total histórico del cliente y excluir de indicadores por período, ganancia mensual y ranking. Si hay compras sin fecha, última compra informa esa limitación; puede mostrar la confirmación más reciente conocida rotulada como tal, sin presentarla como última compra definitiva. No inventar fecha ni ofrecer edición retroactiva en esta feature. Mostrar en dashboard advertencia y cantidad de pedidos excluidos por falta de fecha, solo con Pedidos:Ver; son distintos de las líneas excluidas de ganancia por falta de costo. No se verificó existencia de estos registros en ambientes.

## Contratos y datos conocidos

- Preservar pedidos e ítems creados por carrito-checkout, numeración, idempotencia y enlace público no adivinable de compra exitosa; ese enlace no expone datos personales.
- Preservar la identidad de clientes por email normalizado único y los snapshots independientes de cada compra.
- Mantener privado el costo histórico y la información de compradores y pedidos.
- Datos de transferencia públicos en `settings` por decisión previa de carrito-checkout; ningún secreto en configuración administrable.
- Preservar recepción y constancia pública de arrepentimiento sin revelar existencia de pedidos. La gestión administrativa no implica reembolso automático.
- Mantener los marcadores existentes de plantillas, salvo decisión explícita posterior.
- Agregar el estado `CONFIRMED` sin renombrar `NEW`, `COMPLETED` ni `CANCELLED`; UI: Nuevo, Confirmado, Finalizado, Cancelado. Checkout sigue creando Nuevo. No cambiar contratos públicos de compra, consulta o arrepentimiento como efecto secundario; el interruptor incorpora deliberadamente el bloqueo funcional ya definido.
- El costo histórico sigue siendo propiedad del flujo de captura acordado con admin-catalogo; esta feature lo consume, no lo captura de nuevo ni lo corrige retroactivamente.

## Casos borde y manejo de errores

- Pedido o cliente inexistente, falta de permisos y fallos de consulta o guardado: mensajes amigables en español, sin datos técnicos ni exposición de datos ajenos.
- Pedidos históricos sin costo: informar ganancia parcial y cobertura faltante; si todos los costos faltan, indicar ganancia no calculable. Si hay una línea de $100 con costo $60 y cantidad 2, y otra de $50 sin costo y cantidad 1: venta $250, ganancia parcial $80, una línea y $50 vendidos sin costo. Si todos los costos son conocidos, el resultado es una ganancia estimada completa para esa base de ventas, sin incluir gastos no registrados.
- Solicitud de arrepentimiento con número inexistente, email distinto o repetida: conservar cada registro recibido y mostrar el resultado del cotejo de RF-05b; no cancelar pedidos automáticamente.
- Finalizado y Cancelado no se reabren. No se permite finalizar un Nuevo sin confirmar antes su transferencia. Si otra persona cambió el estado, rechazar la operación obsoleta, mostrar el vigente y solicitar revisión. Reintentar no duplica cambios ni historial.
- Compra apagada con checkout abierto: rechazar nueva creación en servidor con mensaje amigable, preservando carrito. WhatsApp ausente impide comprar aunque el interruptor esté encendido; no generar enlaces inválidos. La consulta de pedidos ya creados y el arrepentimiento siguen disponibles.
- Filtros sin resultados, base sin pedidos y dashboard sin datos: mostrar estados vacíos comprensibles.
- Fechas de filtro inclusivas como días locales en Buenos Aires; fecha inicial posterior a final muestra error, sin ejecutar una búsqueda engañosa. Semana/mes se cuentan desde su inicio hasta el momento actual; al cruzar medianoche no usar UTC para asignar ventas a otro día.
- Fallo de carga de una métrica: indicar que no se pudo obtener y permitir reintentar, sin mostrar cero como si fuera una medición válida. Usuario sin módulos visibles mantiene el mensaje vigente de admin-acceso.
- Solicitud ya Atendida o edición concurrente: rechazar una nueva atención que sobrescriba autor/fecha/nota. No editar nota después de atender ni fabricar WhatsApp del solicitante a partir de datos de otro contacto.
- Registros previos: las solicitudes existentes comienzan Pendientes, sin inventar atenciones. Los pedidos conservan estado e importes; no inventar autor ni fecha de transiciones anteriores. Si no existe historial previo, indicar que no hay cambios registrados.

## Restricciones técnicas ya decididas

- Aplicación única Next.js, TypeScript estricto y Supabase con RLS, conforme a AGENTS.md; no introducir nuevas dependencias sin aprobación.
- Reutilizar sesión y permisos de admin-acceso; no implementar autenticación propia.
- Este documento define comportamiento; arquitectura, archivos de implementación y estrategia técnica corresponden a pasos posteriores.

## Criterios de aceptación

Aprobados por el IA Maker. Las casillas no están ejecutadas: este Paso 0 no implementa ni prueba la feature.

- [ ] CA-01 (RF-01, RF-02): Un pedido creado por checkout aparece en el listado y su detalle conserva contacto, datos fiscales, variante, cantidades y precios de esa compra aunque cambien catálogo o cliente.
- [ ] CA-02 (RF-03, RF-03b): Un Nuevo puede confirmarse o cancelarse; un Confirmado puede finalizarse o cancelarse. Confirmar registra la recepción manual de la transferencia; finalizar registra el retiro. Se rechazan saltos y reaperturas, y cancelar conserva `payment_confirmed_at` si existía. Las acciones piden confirmación, cancelar exige motivo y el historial muestra autor/fecha/transición. Dos acciones incompatibles simultáneas no sobrescriben el primer cambio; reintentos no duplican historial.
- [ ] CA-03 (RF-04): Buscar por nombre, teléfono o email permite abrir la ficha e historial. Editar nombre, apellido, teléfono o datos fiscales no modifica email ni snapshots de compras anteriores. No se ofrece alta/baja manual ni fusión.
- [ ] CA-04 (RF-05): La librería distingue solicitudes Pendientes y Atendidas; al atender se conserva responsable, fecha y nota interna opcional, sin cancelar automáticamente pedidos, alterar la constancia pública ni revelar la existencia de pedidos en el formulario público.
- [ ] CA-05 (RF-06): Los datos y textos aprobados se guardan desde el panel y se reflejan en sus usos públicos. Apagar Compra habilitada conserva navegación y carrito, bloquea nueva creación aun mediante solicitud forzada o checkout abierto y deja accesibles compra exitosa y arrepentimiento. Con interruptor encendido y WhatsApp ausente tampoco se crean pedidos.
- [ ] CA-06 (RF-07, RF-08): Los indicadores coinciden con pedidos de prueba, respetan período y permisos, y distinguen costos desconocidos de costo cero.
- [ ] CA-07 (RF-09): Un usuario sin el permiso correspondiente no obtiene los datos ni ejecuta la operación mediante navegación directa o solicitud forzada; un usuario de consulta no modifica datos.
- [ ] CA-08: Las pantallas son utilizables en móvil y escritorio, con labels, foco visible, estados vacíos y errores en español.
- [ ] CA-09 (RF-04, RF-07): Un pedido creado ayer y confirmado hoy cuenta hoy; finalizarlo mañana no duplica su importe ni cambia el período. Cancelarlo lo excluye de las ventas y métricas del cliente, conservando su fecha de pago. Nuevos y Cancelados siguen visibles en el historial sin sumar compras.
- [ ] CA-10 (RF-08, RF-09): Un usuario con `ORDERS:VIEW` sin `PRICES:VIEW` ve importes de venta pero no obtiene costos históricos ni ganancias, tampoco mediante solicitudes directas. Con ambos permisos accede a ganancia parcial y cobertura faltante, o a ganancia estimada completa cuando todos los costos son conocidos.
- [ ] CA-11 (RF-07): El dashboard muestra los indicadores de la opción 7A según permisos. Confirmar un Nuevo aumenta ventas y pendientes de retiro; finalizarlo reduce pendientes de retiro sin duplicar ventas. Atender una solicitud reduce el contador de arrepentimientos Pendientes.
- [ ] CA-12 (RF-08): El ejemplo de venta $250 con una línea de costo conocido y otra desconocida muestra $80 de ganancia parcial y $50 de venta sin costo. Costo cero y pérdida tienen resultados correctos; si no hay ningún costo conocido, se muestra «No calculable», sin confundirlo con ganancia cero.
- [ ] CA-13 (RF-01, RF-02): Búsqueda por número, nombre, email y teléfono del snapshot, combinada con estado y fechas de creación, devuelve los pedidos correctos y conserva filtros al paginar. WhatsApp usa el contacto histórico; un teléfono inválido no produce enlace inválido.
- [ ] CA-14 (RF-05, RF-05b): Solicitudes duplicadas permanecen separadas; coincidencia completa enlaza al pedido, email distinto muestra advertencia y pedido inexistente no descarta la solicitud. Atender registra autor/fecha/nota y no permite reapertura ni cambia el estado del pedido.
- [ ] CA-15 (RF-09): Un usuario con Pedidos:Editar sin Eliminar/Anular no cancela pedidos; uno con Clientes:Ver sin Pedidos:Ver consulta resumen y métricas del cliente pero no abre detalles de pedido; ver pedidos no exige Clientes:Ver. Se verifican también solicitudes directas.
- [ ] CA-16 (RF-06b, RF-06c): Plantilla sin `{pedido}` o `{total}`, con marcador desconocido, CBU inválido, red sin HTTPS o destino externo del hero se rechaza con errores por campo. Contacto/transferencia opcionales pueden vaciarse y conservan los comportamientos públicos existentes. Vista previa usa datos ficticios y nunca envía mensajes. El mensaje general configurado se refleja en las consultas generales sin alterar mensajes específicos.
- [ ] CA-17 (RF-04, RF-10): Guardar cliente/configuración inválidos no modifica parcialmente datos; los valores ingresados se conservan. Navegar con cambios pendientes avisa. Dos ediciones sobre la misma versión no se sobrescriben silenciosamente. Guardado exitoso deja auditoría privada con autor/fecha/entidad/campos, sin duplicar datos personales completos ni exponerla públicamente.
- [ ] CA-18 (RF-04, RF-07, RN-12): Un Finalizado sin fecha de pago conserva su aviso e historial, suma cantidad/total histórico del cliente, no suma ventas/ganancia/ranking del mes y no produce una última compra ficticia. El dashboard informa la exclusión sin exponerla a un rol sin Pedidos:Ver.
- [ ] CA-19 (RF-07, RN-09, RN-10): Ranking suma variantes por producto y aplica estados, fecha y desempates definidos. Productos no disponibles coincide con la regla pública y no cuenta variantes separadas. Cambiar nombre o borrar la referencia del producto no destruye los snapshots ni fusiona todos los ítems huérfanos.
- [ ] CA-20 (RF-01, RF-04, RF-05): Listas paginadas conservan búsquedas/filtros; los estados iniciales y normalizaciones de DR-01 funcionan. Solicitudes anteriores aparecen Pendientes; pedidos anteriores no reciben transiciones históricas inventadas.
- [ ] CA-21 (RF-07, RF-10): Un fallo de lectura muestra indisponibilidad y no cero ficticio; sesión/permisos revocados bloquean acceso y guardados posteriores. Cambios de configuración se observan en la siguiente carga de las páginas públicas y siempre se revalidan al confirmar una nueva compra.

## Fuera de alcance

- En este Paso 0: planes, código, tests de implementación, cambios de esquema y ejecución de artefactos ambientales.
- Mercado Pago, ARCA, facturas electrónicas, reembolsos automáticos y conciliación bancaria automática.
- Stock cuantitativo, estados logísticos, tracking público y registro obligatorio de compradores.
- CRM complejo, proveedores, compras a proveedores y punto de venta físico.
- Modificar los documentos o el trabajo paralelo de admin-catalogo.
- Logo, razón social/CUIT e imagen del hero (decisión 3A). Las categorías destacadas no se incorporan a la edición de Configuración en esta feature; corresponden al ámbito del catálogo, sin modificar el relevamiento paralelo.
- Crear pedidos manuales, borrar pedidos, editar ítems o totales: no solicitados; no se incorporan por existir permisos CREATE/DELETE.
- Alta/baja manual y fusión de clientes, edición del email del cliente y modificación retroactiva de snapshots.
- Reapertura de estados terminales, edición de notas después de atender arrepentimientos, corrección retroactiva de fechas/costos, carga de comprobantes al sistema y pantalla global de auditoría.
- Exportaciones, acciones masivas, notificaciones automáticas y nuevos campos de configuración comercial que no estén enumerados en RF-06.

## Dependencias y recursos

- `docs/referencia/LIBRERIA_BLANCO_MASTER_SPEC_v0.4.md`: secciones 21–23, 29, 33–34, 48, 90, 94–95 y 97.
- `docs-features/admin-acceso/task.md`: feature previa; permisos existentes verificados en la migración y tipos citados.
- `docs-features/carrito-checkout/task.md`: contratos y decisiones funcionales previas.
- `build/2026-12-02-tienda-publica/02-cargar-configuracion-del-comercio.md` y `build/2026-12-03-carrito-checkout/02-cargar-datos-de-transferencia-y-textos.md`: carga manual actual, solo como evidencia.
- Admin-catalogo: dependencia aportada por el IA Maker para comenzar a completar costos históricos. No se leyó su relevamiento en curso ni se acordaron cambios con esa sesión.
- `resources/`: sin recursos adjuntos.

## Preguntas pendientes

Ninguna. El responsable aprobó la task tal cual, incluidas las decisiones adicionales del relevamiento. Firma pendiente de ejecución por el responsable en su terminal; no fue intentada por esta sesión.

## Decisiones aprobadas

- 2026-12-05: alcance inicial aportado por el IA Maker y aislamiento de admin-catalogo registrados en este documento.
- 2026-12-05 · 1B, decisión del responsable comunicada por el IA Maker: Nuevo → Confirmado → Finalizado; Confirmado significa transferencia recibida y pedido en preparación/listo para retirar; Finalizado significa retirado. Cancelación desde Nuevo o Confirmado. Se acepta la opción con terminales sin reapertura, confirmación de pago al pasar a Confirmado y conservación de esa confirmación al cancelar.
- 2026-12-05 · 2A: bandeja Pendiente/Atendida, registro de responsable y fecha, nota interna opcional; atender no cancela el pedido automáticamente.
- 2026-12-05 · 3A: todos los campos actuales de settings más mensaje general de WhatsApp e interruptor; diferir logo, razón social/CUIT e imagen del hero.
- 2026-12-05 · 4A: editar nombre, apellido, teléfono y datos fiscales del cliente; email no editable, snapshots intactos, sin alta/baja manual.
- 2026-12-05 · 5A: ventas y métricas de compras de clientes basadas en Confirmados y Finalizados por fecha de confirmación de transferencia; excluir Nuevos y Cancelados. Zona horaria Buenos Aires, semana desde lunes y mes calendario.
- 2026-12-05 · 6A: costos históricos y rentabilidad requieren Pedidos:Ver + Precios:Ver; Pedidos:Ver permite consultar importes de venta. Aplicable a detalle y dashboard.
- 2026-12-05 · 7A: dashboard operativo ampliado, ranking mensual de cinco productos y bloques sujetos a permisos; sin gráficos ni más vistos.
- 2026-12-05 · 8A: ganancia parcial calculada solo sobre líneas con costo histórico conocido; informar líneas e importe vendido sin costo, admitir costo cero y mostrar pérdidas.
- 2026-12-05 · 9A: compra pausada conserva navegación y carrito, bloquea nuevas compras en servidor, exige interruptor encendido y WhatsApp válido para comprar; no afecta pedidos ya creados ni arrepentimientos.
- 2026-12-05: durante el relevamiento, el IA Maker solicitó mantener el borrador sin firma hasta la revisión del responsable; la aprobación explícita posterior se registra a continuación.
- 2026-12-05 · 10A: búsqueda y filtros de pedidos, 20 por página, confirmaciones de acciones, motivo de cancelación obligatorio, historial visible y control de cambios simultáneos; WhatsApp al teléfono histórico.
- 2026-12-05 · 11A: cotejo administrativo de arrepentimientos con advertencias de discrepancia, conservar duplicados, Atendida sin reapertura y respuesta fuera del sistema.
- 2026-12-05 · 12A: confirmar/finalizar/atender con Pedidos:Editar; cancelar con Pedidos:Eliminar-Anular. Clientes:Ver incluye resumen y métricas, detalle completo exige Pedidos:Ver. Clientes y Configuración usan Ver/Editar según operación.
- 2026-12-05 · 13A: comprobante con `{pedido}` y `{total}` obligatorios y sin marcadores desconocidos; ayuda/vista previa, contacto/transferencia opcionales, validaciones vigentes y texto plano sin HTML ejecutable. Clientes conserva reglas y opcionalidad fiscal de checkout.
- 2026-12-05 · 14A: guardado explícito sin cambios parciales, aviso de cambios pendientes, control de edición concurrente y auditoría interna de clientes/configuración sin nueva pantalla ni duplicación de datos personales completos.
- 2026-12-05 · 15A: históricos Confirmados/Finalizados sin fecha de pago suman cantidad/total del cliente, no indicadores por período/ranking, y advierten limitación de última compra; no se inventan fechas ni se habilita corrección retroactiva.
- 2026-12-05 · Aprobación final: el responsable aprueba la task de admin-pedidos tal cual, incluidas DR-01 a DR-04. El IA Maker solicita registrar Estado: Aprobado por IA Maker y fecha; la firma la ejecuta el responsable en su terminal. No intentar la firma ni iniciar el Orquestador.

## Decisiones adicionales del relevamiento aprobadas

Autorización del IA Maker, 2026-12-05: resolver detalles restantes con la opción más segura y simple, sin nuevas rondas. El responsable aprobó explícitamente estas decisiones junto con la task el 2026-12-05.

- DR-01 — Consulta predecible: clientes por apellido/nombre, 20 por página; historial del cliente por fecha de creación descendente, 20 por página. Pedidos abre en Nuevos y arrepentimientos en Pendientes; accesos desde dashboard aplican el estado correspondiente. Búsqueda parcial sin distinguir mayúsculas, email con espacios extremos eliminados, número de pedido sin espacios extremos y cotejo sin distinguir mayúsculas; teléfono busca también ignorando separadores de presentación. Filtros por días completos de Buenos Aires. Mantener orden estable ante empates usando identificador, sin agregar filtros avanzados.
- DR-02 — Atención e historia previa: solicitudes existentes comienzan Pendientes; no reconstruir transiciones pasadas con autor/fecha inventados. Al atender, nota interna opcional hasta 1000 caracteres, luego no editable; motivo de cancelación de 1 a 1000 caracteres no vacíos. Mensaje general hasta 500 caracteres con valor inicial igual al texto fijo actual, solo en consultas generales. Si falta WhatsApp durante pausa, no ofrecer ese canal. Guardado de configuración por sección visible, validado sin cambios parciales de esa sección; un error en una plantilla antigua no impide editar una sección ajena.
- DR-03 — Métricas conservadoras: si todos los costos faltan, ganancia «No calculable»; si no hay ventas, estado vacío/cero ventas sin alarma de costo faltante. Mostrar aviso separado de pedidos sin fecha excluidos de períodos. Para ranking sin producto vigente, agrupar por SKU histórico cuando exista y, sin SKU, por nombre histórico, rotulando referencia histórica y conservando variantes como unidades del producto; no reconstruir identidades que ya no existen. Sin gráficos, márgenes porcentuales ni nuevas métricas.
- DR-04 — Conservar contratos y privacidad: usar `CONFIRMED` para el nuevo estado y no renombrar los anteriores. Resumen de cliente limitado a número/fecha/estado/importe del pedido; nota y motivo quedan privados. Sin datos bancarios ni personales completos en logs técnicos; auditoría de ediciones registra campos cambiados sin copiar sus valores personales. Cambios públicos se reflejan en la siguiente carga; la creación del pedido siempre verifica configuración vigente. Mantener el resto de contratos públicos y no alterar documentos de admin-catalogo.

## Resumen para el responsable

- Pedidos: búsqueda, filtros, detalle histórico, WhatsApp, historial visible y flujo Nuevo → Confirmado → Finalizado; cancelar solo desde Nuevo/Confirmado, con motivo y permiso Eliminar-Anular. Confirmado = transferencia recibida y preparación/listo para retirar; Finalizado = retirado.
- Clientes: consulta, historial y edición de nombre/apellido/teléfono/datos fiscales; sin cambiar email ni compras previas. Permisos separados para ficha y detalle completo de pedidos.
- Arrepentimientos: bandeja Pendiente/Atendida, cotejo privado de pedido/email, advertencias y conservación de duplicados; responsable/fecha/nota, sin reapertura ni cancelación/reembolso automático.
- Configuración: campos existentes, hero textual, transferencia, WhatsApp y retiro; plantillas validadas y vista previa; interruptor de compra que conserva carrito y atención de pedidos existentes. Auditoría interna de ediciones y control de concurrencia.
- Dashboard: pendientes, catálogo, ventas de hoy/semana/mes, ganancia mensual y top 5 productos; ventas por confirmación de pago en Buenos Aires, excluyendo cancelados. Rentabilidad solo con Pedidos:Ver + Precios:Ver, usando costos históricos, parcial y con cobertura explícita si faltan datos. Históricos sin fecha preservan totales del cliente pero quedan fuera de períodos.
- Decisiones adicionales DR-01 a DR-04 aprobadas: paginación/normalización, valores iniciales y límites de notas, historia sin datos inventados, advertencias de métricas y agrupación histórica del ranking. Criterios CA-01 a CA-21 cubren los comportamientos y casos borde para la implementación posterior.
- Fuera de alcance: Mercado Pago, ARCA, stock cuantitativo, CRM, nuevas pantallas de auditoría, correcciones históricas y evolución visual de logo/imagen del hero. No se modificó código ni se escribió en admin-catalogo, tsoft-dev o build.
- Estado: Aprobado por IA Maker; Fecha de aprobación: 2026-12-05. Firma a cargo del responsable en su terminal, no intentada por esta sesión. Orquestador sin iniciar.
