# Guía de uso de Librería Blanco

Para la dueña de la librería y su equipo. Usá esta guía con el panel abierto y seguí los pasos de la tarea que necesitás hacer.

Revisada el 22/12/2026. Los datos comerciales que ves en las capturas son **(ejemplo)**.

La tienda reconstruida está en pruebas. Antes de abrirla al público, completá la [lista de preparación](#12-pendientes-antes-de-abrir-al-público). Que un pedido figure pagado en pruebas no significa que hayas cobrado dinero real.

## Índice

1. [Cómo entrar al panel](#1-cómo-entrar-al-panel)
2. [Recorrido del panel](#2-recorrido-del-panel)
3. [Pedidos, devoluciones y arrepentimientos](#3-pedidos-devoluciones-y-arrepentimientos)
4. [Facturación](#4-facturación)
5. [Productos y categorías](#5-productos-y-categorías)
6. [Clientes](#6-clientes)
7. [Libro de quejas](#7-libro-de-quejas)
8. [Configuración](#8-configuración)
9. [Usuarios y roles](#9-usuarios-y-roles)
10. [La tienda vista por el cliente](#10-la-tienda-vista-por-el-cliente)
11. [Preguntas frecuentes: qué hago si…](#11-preguntas-frecuentes-qué-hago-si)
12. [Pendientes antes de abrir al público](#12-pendientes-antes-de-abrir-al-público)

## 1. Cómo entrar al panel

1. **Qué ves:** abrí el sitio que te indicó el responsable y agregá `/admin`. Aparece la pantalla de ingreso.
2. **Qué hacés:** escribí tu email y contraseña. Elegí ingresar.
3. **Qué pasa después:** entrás al panel. Si es tu primer ingreso o te restablecieron la contraseña, primero aparece la pantalla para cambiarla. Elegí una contraseña propia y completá el cambio para continuar.

Si no podés entrar, pedile al responsable que revise tu cuenta y te asigne una contraseña temporal. Si te restablecieron la contraseña mientras estabas trabajando, puede que tengas que volver a ingresar. Al terminar, cerrá la sesión, sobre todo si compartís la computadora.

![Ingreso al panel](capturas/admin-ingreso.png)

## 2. Recorrido del panel

1. **Qué ves:** en Inicio aparecen tu nombre, tu rol, accesos y los indicadores que tenés habilitados.
2. **Qué hacés:** elegí **Hoy**, **Esta semana**, **Este mes** o **Histórico** para revisar ventas. Usá el menú para abrir el módulo que necesitás.
3. **Qué pasa después:** los indicadores cambian con el período. Las ventas se cuentan por fecha de pago y excluyen pedidos cancelados. La ganancia puede ser parcial si faltan costos históricos.

El Superadministrador tiene acceso completo. Cada integrante del equipo ve y usa las secciones que permite su rol.
Si falta una sección o un botón, pedile al responsable que revise tus permisos en Roles.

![Inicio e indicadores](capturas/admin-inicio-indicadores.png)

## 3. Pedidos, devoluciones y arrepentimientos

### Encontrar un pedido

1. **Qué ves:** en **Pedidos** hay una lista con buscador y filtros.
2. **Qué hacés:** buscá el número o los datos del comprador y abrí el pedido. Revisá artículos, total, medio de pago e historial.
3. **Qué pasa después:** el detalle ofrece las acciones permitidas para ese estado y tu rol.

![Lista de pedidos](capturas/admin-pedidos-lista.png)

![Detalle de un pedido](capturas/admin-pedido-detalle.png)

| Estado | Qué significa |
| --- | --- |
| Nuevo | El pedido está registrado. Todavía no quedó confirmado el pago. |
| Confirmado | El pago quedó registrado. Falta completar la entrega. |
| Finalizado | El equipo registró la entrega. |
| Cancelado | El pedido se cerró con un motivo. Puede tener una devolución pendiente. |

### Cobrar por transferencia y registrar la entrega

1. **Qué ves:** un pedido **Nuevo** con medio de pago transferencia.
2. **Qué hacés:** comprobá en tu banco que el dinero se acreditó y coincide con el total. El comprobante que manda el cliente sirve para identificar la operación. Después usá **Confirmar pago**.
3. **Qué pasa después:** el pedido pasa a **Confirmado** y guarda el cambio en el historial. Coordiná el retiro por WhatsApp. Cuando entregues la compra, usá **Marcar como finalizado**.

### Cobrar por Mercado Pago

1. **Qué ves:** el pedido muestra el estado del pago y, si las hay, incidencias.
2. **Qué hacés:** esperá la confirmación del sistema. Si el resultado demora, usá la consulta de estado disponible en el detalle y revisá nuevamente.
3. **Qué pasa después:** cuando la tienda verifica la aprobación con Mercado Pago, el pedido pasa a **Confirmado** automáticamente. El regreso del cliente a la tienda o una captura de pago no alcanzan para confirmarlo. Después de entregar, registrá la finalización.

Un rechazo puede permitir reintentar sobre el mismo pedido. Un pago que llega después de cancelar o un pago adicional queda para revisión del equipo. Revisá el historial antes de entregar o devolver dinero.

### Cancelar un pedido

1. **Qué ves:** en el detalle aparece **Cancelar pedido** cuando corresponde.
2. **Qué hacés:** abrí la acción, elegí el motivo y revisá cliente, total y medio de pago en el diálogo. Para **Otro**, escribí el motivo. Confirmá solo cuando los datos sean correctos; si dudás, cerrá el diálogo.
3. **Qué pasa después:** queda **Cancelado**, con motivo e historial. Si estaba pagado, aparece una devolución pendiente. **Cancelar no devuelve dinero.**

![Confirmación para cancelar un pedido](capturas/admin-pedido-cancelar.png)

Cancelar un pedido pagado requiere un permiso especial. Un pedido finalizado no se cancela desde este circuito. Una factura autorizada o una emisión fiscal en curso puede bloquear la cancelación: consultá al responsable y al contador. Las notas de crédito todavía no se gestionan en el sistema.

### Devoluciones: Pendientes y Hechas

1. **Qué ves:** **Devoluciones → Pendientes** reúne reintegros por resolver.
2. **Qué hacés:** realizá primero la devolución por el banco o por Mercado Pago. Luego ingresá el número de operación en **Referencia de devolución** y elegí **Marcar como hecha**.
3. **Qué pasa después:** pasa a **Hechas**. Allí podés consultar fecha, referencia y quién la registró, o si la confirmó Mercado Pago.

![Devoluciones pendientes e historial de hechas](capturas/admin-devoluciones.png)

Mercado Pago puede cerrar el registro automáticamente si confirma la devolución completa del pago principal. Una devolución parcial o una incidencia sin evidencia suficiente queda pendiente. Antes de devolver dinero, revisá si la devolución ya figura hecha en el panel y en el medio de pago. Los pedidos cancelados antes de incorporar este circuito pueden no aparecer en esta lista.

### Arrepentimientos

1. **Qué ves:** en **Arrepentimientos** aparecen solicitudes con su constancia. Podés filtrar Pendientes, Atendidas o Todas.
2. **Qué hacés:** revisá el pedido y contactá al comprador. El plazo informado por la tienda es de **10 días corridos**, contado desde la entrega o el retiro si fue posterior a la compra. La constancia debe comunicarse dentro de **24 horas**; revisá también su estado de envío por correo.
3. **Qué pasa después:** si número y email coinciden, podés abrir el pedido con el motivo de arrepentimiento preparado. Al confirmar la cancelación desde ese recorrido se registra también la atención y, si estaba pagado, la devolución pendiente. Si no corresponde cancelar por ese circuito, registrá la atención con una nota que explique lo realizado.

![Atención de arrepentimientos](capturas/admin-arrepentimientos.png)

Enviar el formulario no cancela ni reintegra automáticamente. Atendé la solicitud aunque el mail de constancia haya fallado. Para reenviarla, seguí las mismas precauciones que se explican en [Libro de quejas](#7-libro-de-quejas).

## 4. Facturación

El estado del pedido, el del pago y el fiscal se consultan por separado. Cobrar no emite una factura automáticamente. La integración actual con ARCA es de homologación: sus comprobantes son de prueba.

### Entender los estados fiscales

| Qué ves | Qué hacés |
| --- | --- |
| Pendiente | Revisá cómo corresponde resolver el comprobante. |
| Factura A emitida / Factura B emitida | Consultá la autorización y el comprobante. |
| Comprobante en caja | Ya registraron un comprobante realizado fuera de la tienda. |
| No se factura | Hay una marca interna de seguimiento. Su uso debe acordarse con el contador; la marca no define una exención legal. |
| Requiere revisión: doble comprobante | Revisá con el responsable: ARCA autorizó después de una marca manual. |

![Listado de facturación](capturas/admin-facturacion-lista.png)

### Emitir con ARCA

1. **Qué ves:** en **Facturación**, la lista de pendientes ofrece pedidos cobrados que están en condiciones de iniciar una emisión.
2. **Qué hacés:** abrí el pedido. Revisá los datos del receptor y el IVA de los artículos: 21 %, 10,5 % o exento. Generá la vista previa y cotejá tipo A o B, neto, IVA, exento y total. El sistema determina el tipo con los datos fiscales; no lo elegís libremente.
3. **Qué hacés:** si todo coincide, marcá la confirmación y usá **Confirmar y emitir**. Necesitás permiso para emitir.
4. **Qué pasa después:** si ARCA autoriza, queda el CAE y se actualiza el estado fiscal. Si queda incierto, usá **Conciliar con ARCA** para consultar el intento antes de volver a emitir.

![Detalle fiscal y preparación del comprobante](capturas/admin-facturacion-pedido.png)

Una autorización, una marca manual vigente o una revisión pendiente ocultan la preparación de una nueva emisión. Si cambiaste el IVA durante la preparación, el ajuste corresponde a ese comprobante; no cambia el producto del catálogo.

### Registrar Comprobante en caja o No se factura

1. **Qué ves:** en **Estado fiscal**, para un pedido habilitado, aparece **Resolución fiscal**.
2. **Qué hacés:** elegí **Comprobante en caja** e ingresá el número, si lo tenés. Si corresponde según el criterio acordado con el contador, elegí **No se factura** y agregá un motivo. Usá **Registrar estado fiscal**.
3. **Qué pasa después:** queda la marca con usuario y fecha en **Historial fiscal**. No se genera un comprobante nuevo ni se conecta con la caja. El pedido sale de la cola de pendientes.

### Deshacer una marca

1. **Qué ves:** un pedido marcado como **Comprobante en caja** o **No se factura**.
2. **Qué hacés:** revisá el historial y elegí **Deshacer y volver a Pendiente**.
3. **Qué pasa después:** el estado vuelve a Pendiente y conserva los movimientos anteriores. Esta acción no anula un comprobante ya emitido en la caja ni una factura autorizada por ARCA.

### Rechazos de ARCA y doble comprobante

1. **Qué ves:** ante un rechazo aparece un motivo legible junto al resultado fiscal.
2. **Qué hacés:** leelo y revisá la información indicada. Si involucra datos del comprador guardados al comprar, consultá al responsable: cambiar su ficha en Clientes no modifica el pedido anterior.
3. **Qué pasa después:** un rechazo confirmado permite un nuevo intento cuando el panel lo habilita. Un resultado incierto exige conciliar. Evitá repetir emisiones para probar si se destraba.

Si aparece **Requiere revisión: doble comprobante**, revisá el historial y el comprobante con el responsable y el contador. Puede haber una autorización tardía después de registrar caja u otra marca manual. Con permiso de emisión, escribí una **Nota de resolución** y elegí **Resolver revisión** una vez resuelto el caso. El sistema conserva el CAE y el registro original. Cerrar la revisión no anula ninguno de los comprobantes.

### Reimprimir o compartir

1. **Qué ves:** una factura autorizada ofrece **Ver comprobante imprimible**.
2. **Qué hacés:** abrilo. Usá imprimir o guardar como PDF desde el navegador. Para compartirlo, guardá el PDF y adjuntalo por el canal acordado con el cliente.
3. **Qué pasa después:** obtenés una copia con identificación, CAE y QR. El enlace del panel requiere acceso administrativo; enviá el archivo al comprador. No hay envío automático de la factura por WhatsApp.

![Comprobante imprimible con CAE y QR](capturas/admin-factura-comprobante.png)

Los datos comerciales del emisor quedan guardados al preparar la emisión. Cambiar Configuración después no modifica esa copia. Las facturas antiguas sin copia del emisor usan los datos comerciales vigentes al reimprimirse.

### Revisar el resumen por mes

1. **Qué ves:** en **Facturación**, **Control fiscal por fecha de cobro** abre el mes actual.
2. **Qué hacés:** elegí Desde, Hasta y, si querés, un estado fiscal. Usá **Filtrar pedidos** y recorré las páginas.
3. **Qué pasa después:** ves cantidades e importes por estado y los pedidos del filtro. Se incluyen cobrados no cancelados, por fecha de cobro en horario argentino. Muestra el estado fiscal actual; no es un libro contable ni una lista de facturas por fecha de emisión. La exportación queda pendiente.

![Resumen fiscal por período](capturas/admin-facturacion-resumen.png)

## 5. Productos y categorías

### Dar de alta o editar un producto

1. **Qué ves:** **Productos** muestra el catálogo con buscador y filtros. Abrí una ficha para editar o elegí la acción de alta.
2. **Qué hacés:** completá nombre, categoría activa y datos que correspondan. Revisá precio final **con IVA incluido**, oferta, alícuota y disponibilidad. El costo es interno. Si tenés variantes, cargá un atributo, por ejemplo Color, con sus opciones.
3. **Qué pasa después:** al guardar, el artículo aparece en la tienda si está activo, publicado y su categoría está habilitada. Si apagás disponibilidad, puede seguir visible pero no se puede comprar.

![Lista de productos](capturas/admin-productos-lista.png)

![Edición de producto, fotos y precios](capturas/admin-producto-edicion.png)

### Fotos y precios

1. **Qué ves:** la ficha permite cargar y ordenar imágenes y, con el permiso correspondiente, editar precios y costos.
2. **Qué hacés:** subí hasta cinco fotos JPG, PNG o WebP, de hasta 5 MB cada una. Poné primero la principal. Revisá precio y oferta antes de guardar; si el precio queda bajo el costo, el panel pide confirmación.
3. **Qué pasa después:** la ficha pública muestra las fotos y el precio vigente. El historial conserva los cambios de precios. Los pedidos anteriores mantienen sus propios importes. Debajo del precio final se informa el precio sin impuestos nacionales según el IVA cargado.

### Carga masiva por planilla

1. **Qué ves:** en **Productos → Planilla** podés descargar una plantilla.
2. **Qué hacés:** completala y guardala como CSV. El SKU identifica actualizaciones. Subí el archivo y revisá la vista previa de altas, cambios y errores antes de confirmar.
3. **Qué pasa después:** se aplican las filas válidas. Corregí las rechazadas y volvé a cargarlas. En actualizaciones, una celda vacía conserva el dato anterior; para quitar una oferta escribí **sin oferta** en esa columna.

El archivo admite hasta 500 filas y 512 KB. Las fotos y las variantes se cargan desde la ficha, por separado. Al cargar ofertas en libros, seguí el criterio legal que acuerde la librería.

### Categorías

1. **Qué ves:** **Categorías** muestra nombre, estado, orden y productos asociados.
2. **Qué hacés:** creá o editá nombre y emoji. Usá **Subir** o **Bajar** para ordenar. Revisá el aviso antes de deshabilitar.
3. **Qué pasa después:** el orden cambia en la tienda. Deshabilitar una categoría oculta sus productos; podés rehabilitarla. Para eliminarla definitivamente tiene que estar vacía.

![Categorías y orden](capturas/admin-categorias.png)

## 6. Clientes

1. **Qué ves:** **Clientes** reúne las personas que hicieron pedidos, con buscador y ficha de compras.
2. **Qué hacés:** abrí una ficha para revisar el historial. Si tenés permiso, corregí los datos de contacto o fiscales habilitados y guardá.
3. **Qué pasa después:** se actualiza la ficha del cliente. Los pedidos anteriores conservan los datos registrados al comprar. El comprador sigue sin necesitar una cuenta para usar la tienda.

![Lista de clientes](capturas/admin-clientes.png)

## 7. Libro de quejas

### Recibir y responder

1. **Qué ves:** en **Libro de quejas** aparecen presentaciones enviadas desde la tienda, con vencimiento y estado de la constancia por correo. Abrí **Ver presentación** para leer el texto y los datos de contacto.
2. **Qué hacés:** respondé desde el correo del comercio dentro de **15 días hábiles**. Después ingresá la fecha y hora reales de envío, en hora argentina, en **Respuesta enviada por correo**. Elegí **Registrar respuesta**.
3. **Qué pasa después:** queda la fecha de respuesta en el panel. Registrar la respuesta no envía un mail: tenés que haberlo enviado desde la casilla del comercio.

![Libro de quejas y registro de respuesta](capturas/admin-quejas.png)

El vencimiento se cuenta desde el día siguiente a la presentación y usa el calendario cargado. Si dice **Fecha provisional**, revisá la cobertura en Configuración y atendé el caso sin esperar a que se complete el calendario. Las quejas pendientes se recalculan; las respondidas conservan el plazo registrado al cerrarlas.

### Revisar o reenviar una constancia

1. **Qué ves:** la constancia puede estar Pendiente, En proceso, Fallida, Incierta o Aceptada por el proveedor.
2. **Qué hacés:** ante un fallo, pedí al responsable que revise el servicio de correo. Si queda Pendiente o En proceso durante más de cinco minutos, revisá el envío antes de reintentar. Para En proceso o Incierta, primero confirmá con el responsable que el proveedor no lo aceptó; recién entonces marcá la verificación y usá **Reenviar constancia**.
3. **Qué pasa después:** se actualiza el seguimiento del envío. Aceptada por el proveedor significa que el servicio aceptó el mail; no garantiza que esté en la bandeja de entrada del cliente.

Las constancias de quejas y arrepentimientos se intentan enviar aunque el correo comercial al comprador esté apagado. Tienen un límite compartido de envíos por destinatario. El formulario de quejas también limita altas repetidas: si muestra un aviso de límite, evitá insistir y usá los canales de contacto.

## 8. Configuración

Los cambios se guardan por sección. Revisá el mensaje de confirmación de cada una antes de pasar a otra.

### Comercio, transferencia, mails y pausa de compras

1. **Qué ves:** **Configuración** reúne contacto, sucursal, mensajes de WhatsApp, transferencia, portada, disponibilidad de compra y correo.
2. **Qué hacés:** revisá nombre, dirección de retiro (obligatoria), horarios y canales públicos. En transferencia, completá alias, CBU, titular, banco e instrucciones con los datos validados por la librería. En correo, definí casilla privada y remitente con el responsable.
3. **Qué pasa después:** la tienda usa los datos guardados. Si la casilla privada queda vacía, los avisos internos van al email público. Habilitá el correo al cliente solo cuando el responsable confirme dominio y remitente verificados.

![Configuración comercial](capturas/admin-configuracion-comercio.png)

### Sucursales (Murguiondo y Chilavert) y enlaces de Google Maps

La tienda tiene dos locales, pero **Murguiondo es la sucursal central y el único punto de retiro de los pedidos online**. Chilavert se muestra solo como información: no se elige al comprar ni recibe pedidos.

1. **Qué ves:** en **Configuración**, sección **Contacto y sucursal**, los datos de Murguiondo (los que ya estaban cargados), los de Chilavert (nombre, dirección, teléfono, horarios y WhatsApp) y un campo **Enlace manual de Google Maps (opcional)** para cada local.
2. **Qué hacés:**
   - Mantené completa la **dirección de Murguiondo**: ahora es obligatoria y no se puede guardar la sección sin ella. De esa dirección salen el texto de retiro, el mapa y «Cómo llegar».
   - Para publicar Chilavert, completá al menos **nombre y dirección**; teléfono, horarios y WhatsApp son opcionales. Si falta el nombre o la dirección, Chilavert no aparece en la tienda. Para dejar de mostrarla, vaciá alguno de esos dos campos y guardá.
   - El enlace manual de Google Maps es opcional. Pegá un enlace de Google Maps (`https://…`, por ejemplo uno copiado con **Compartir** desde Google Maps). Si lo dejás vacío, «Cómo llegar» se arma solo a partir de la dirección. El enlace manual solo cambia el destino de «Cómo llegar»: el mapa de la página siempre sale de la dirección. Los espacios sobrantes y las mayúsculas en el comienzo del enlace se corrigen al guardar; si el enlace no es de Google Maps, aparece «Ingresá un enlace seguro de Google Maps válido.»
   - Guardá con **Guardar sección**.
3. **Qué pasa después:** `/contacto` y el pie de página muestran las direcciones, y el checkout, la compra exitosa y el correo al comprador dicen «Retiro en Sucursal Murguiondo».
4. **Qué revisar:** abrí `/contacto` desde el celular y la computadora y comprobá que el mapa muestra el lugar correcto y que **Cómo llegar** abre las indicaciones al local correcto. Si el mapa no carga o ubica mal la dirección, avisá al responsable técnico: «Cómo llegar» sigue funcionando. No cargues datos de ejemplo como si fueran reales.

![Contacto y sucursal: Murguiondo (central) y Chilavert (informativa)](capturas/admin-configuracion-sucursales.png)

![Página de contacto con las dos sucursales, sus mapas y «Cómo llegar»](capturas/tienda-contacto.png)

![Pie de página con las dos sucursales](capturas/tienda-pie.png)

Para pausar, desmarcá **Habilitar nuevas compras** y guardá la sección. El catálogo sigue visible y el carrito se conserva. Para reanudar, volvé a marcarla y guardá. La pausa no cancela pedidos ni pagos que ya se iniciaron.

### Identificación y datos de facturación

1. **Qué ves:** **Identificación y cumplimiento legal** incluye razón social, CUIT, domicilio legal y comercial, ingresos brutos, inicio de actividades, área responsable y enlace de Data Fiscal.
2. **Qué hacés:** reemplazá los valores **(ejemplo)** por los aprobados por la librería y el contador. Cargá el inicio de actividades en DD/MM/AAAA. Guardá con **Guardar identificación**. Pedile al responsable que configure las credenciales fiscales por su canal seguro.
3. **Qué pasa después:** la identificación pública y los próximos comprobantes usan esos datos. Cambiar estos campos no configura la conexión con ARCA ni habilita emisiones reales.

![Identificación, datos fiscales y Data Fiscal](capturas/admin-configuracion-legal.png)

Para Data Fiscal, la librería obtiene el formulario correspondiente a su dominio y carga el enlace oficial que acepta el panel. Revisá el destino antes de publicar. Los términos y la privacidad son borradores que requieren revisión jurídica; no se editan desde estos campos del panel.

### Calendario de feriados

1. **Qué ves:** **Feriados y días no hábiles** muestra fechas por año y si su cobertura está cotejada.
2. **Qué hacés:** compará el año completo con el calendario oficial. Agregá o corregí Fecha, Motivo y Fuente con **Guardar día**. Si cambia la fecha, eliminá la anterior y cargá la nueva.
3. **Qué hacés:** cuando terminaste de verificar todo el año, ingresá la URL oficial y usá **Confirmar cotejo anual** del año correspondiente.
4. **Qué pasa después:** el año queda Cotejado. Cualquier edición exige cotejarlo otra vez. Revisá cada año el actual y el siguiente: no hay actualización automática. La precarga de 2027 requiere cotejo antes de usarla como definitiva.

![Calendario y cotejo anual](capturas/admin-configuracion-feriados.png)

## 9. Usuarios y roles

1. **Qué ves:** **Usuarios** muestra las cuentas del equipo y **Roles** sus permisos.
2. **Qué hacés:** con autorización, creá una cuenta con nombre, email, rol y contraseña temporal. Entregá la contraseña por el canal acordado con esa persona. Para cambiar funciones, ajustá el rol; para retirar acceso, deshabilitá la cuenta.
3. **Qué pasa después:** cada persona trabaja con sus propios permisos y cambia la contraseña temporal al ingresar. Si restablecés su contraseña, avisale que deberá entrar con la nueva temporal.

![Usuarios del equipo](capturas/admin-usuarios.png)

![Roles y permisos](capturas/admin-roles.png)

En Roles, revisá qué acciones necesita cada tarea: ver, crear, editar, anular, emitir o gestionar devoluciones. La atención del Libro de quejas tiene permisos propios. El Superadministrador está protegido y el sistema conserva al menos uno activo. Un administrador delegado solo puede asignar permisos dentro de su propio alcance.

## 10. La tienda vista por el cliente

### Elegir y comprar

1. **Qué ve:** inicio, categorías y catálogo. En el celular tiene navegación inferior y acceso visible al **BOTÓN DE ARREPENTIMIENTO**.
2. **Qué hace:** busca, abre el producto, elige variante si corresponde y agrega al carrito. Ajusta cantidades y pasa a finalizar la compra.
3. **Qué pasa después:** completa sus datos sin registrarse. Si cambiaron precio o disponibilidad, la tienda avisa y pide revisar antes de confirmar.

![Inicio de la tienda](capturas/tienda-inicio.png)

![Inicio desde un celular](capturas/tienda-inicio-movil.png)

![Ficha de producto](capturas/tienda-ficha-producto.png)

![Carrito](capturas/tienda-carrito.png)

### Factura A, términos y pago

1. **Qué ve:** datos de contacto, resumen, medios de pago y **¿Necesitás factura A?**.
2. **Qué hace:** si necesita A, abre la sección y completa CUIT válido, razón social y condición: Responsable inscripto o Monotributista. Si es consumidor final, deja cerrada esa sección. Para otros comprobantes con datos, consulta a la librería.
3. **Qué pasa después:** al confirmar acepta Términos y condiciones y Política de privacidad mediante el texto con enlaces. No hay una casilla de aceptación adicional. La solicitud de A no emite una factura en ese momento.

![Finalizar la compra](capturas/tienda-checkout.png)

![Retiro en Sucursal Murguiondo, tal como lo ve el cliente al finalizar la compra](capturas/tienda-checkout-retiro.png)

![Datos requeridos para factura A](capturas/tienda-checkout-factura-a.png)

![Términos y condiciones](capturas/tienda-terminos.png)

![Política de privacidad](capturas/tienda-privacidad.png)

Con transferencia recibe el número de pedido, los datos para pagar y el acceso para mandar el comprobante por WhatsApp. Con Mercado Pago continúa al pago externo y vuelve a consultar el estado. El retiro es siempre en la Sucursal Murguiondo (el checkout, la compra exitosa y el mail muestran «Retiro en Sucursal Murguiondo» con la dirección); los envíos se consultan por WhatsApp.

![Pedido por transferencia](capturas/tienda-compra-transferencia.png)

Si hay un pago en curso para su email, el checkout muestra un aviso genérico y pide revisar el mail o contactar al comercio. No muestra el número ni el enlace de otro pedido por ingresar un email.

### Reclamos y arrepentimiento

1. **Qué ve:** enlaces a términos, privacidad, atención al consumidor, organismos de reclamo y Libro de quejas. El botón de arrepentimiento está visible desde el inicio.
2. **Qué hace:** para una queja completa identificación, contacto y presentación. Para arrepentirse ingresa número de pedido, email y, si quiere, motivo.
3. **Qué pasa después:** la queja queda registrada y se intenta enviar una copia por mail. En arrepentimiento ve un código de constancia y también se intenta enviarlo por mail. El equipo debe atender ambas presentaciones desde el panel.

![Formulario del Libro de quejas](capturas/tienda-libro-de-quejas.png)

![Botón y formulario de arrepentimiento](capturas/tienda-arrepentimiento.png)

## 11. Preguntas frecuentes: qué hago si…

### No llega un mail

1. Revisá spam y que el email registrado sea correcto.
2. Si es un pedido, buscá la compra en el panel: la falta de mail no borra el pedido. Pedile al responsable que revise el servicio y el interruptor de correo al cliente. Los mails de pedido no tienen reenvío desde el panel.
3. Si es una constancia de queja o arrepentimiento, revisá su estado en la bandeja y seguí el procedimiento de reenvío de esta guía. Atendé el caso aunque el correo falle.

### ARCA rechaza o no responde

1. Leé el motivo visible y revisá los datos del pedido.
2. Si dice incierto o requiere conciliación, consultá el intento con **Conciliar con ARCA**. Si el dato guardado no se puede corregir desde esa pantalla, pedí ayuda al responsable.
3. Volvé a emitir solo cuando el panel lo habilite y hayas revisado el resultado. Si hay doble comprobante, resolvelo con el contador antes de cerrar la revisión.

### El pago de Mercado Pago no se ve

1. Abrí el detalle del pedido y consultá el estado disponible.
2. Revisá cobro, intentos e incidencias con el responsable. No confirmes como transferencia un pago de Mercado Pago.
3. Si está aprobado y validado por la tienda, el pedido se confirma solo. Si llegó después de cancelar o hay otro cobro, requiere revisión antes de entregar o devolver dinero.

### Me equivoqué de marca fiscal

1. Abrí el pedido y revisá **Historial fiscal**.
2. Si tiene una marca manual vigente, elegí **Deshacer y volver a Pendiente** y registrá la correcta.
3. Si ya hay autorización de ARCA o revisión por doble comprobante, consultá al responsable. Deshacer una marca no anula facturas.

### No aparece una acción o alguien cambió el pedido

1. Recargá el detalle para ver el estado actual.
2. Revisá con el responsable tus permisos y los bloqueos fiscales o de pago.
3. Operá sobre la información actualizada. Un pedido finalizado o cancelado no se reabre desde el panel.

## 12. Pendientes antes de abrir al público

Esta lista se completa con la librería y los responsables técnico, contable y jurídico. La dueña coordina y confirma las tareas; los cambios de ambiente los hace el responsable técnico.

1. **ARCA real:** preparar certificado y punto de venta propio para web services, distinto del usado en Comprobantes en Línea. Validar la habilitación productiva; la configuración actual emite en homologación.
2. **Mercado Pago real:** preparar las credenciales y la habilitación de cobros reales con el responsable. La integración actual está limitada a pruebas.
3. **Mails:** verificar dominio y remitente propios en Resend, probar entrega y recién después encender el mail al cliente. Probar también constancias legales.
4. **Pase de datos y sistema:** aprobar el plan para pasar a producción, con migraciones, respaldo, recuperación y revisión de pedidos, catálogo y usuarios. Aplicar el plan sin datos de prueba.
5. **Datos del comercio:** reemplazar todos los **(ejemplo)**, revisar transferencia, contactos, horarios, las direcciones de Murguiondo y Chilavert e identificación y cargar el Data Fiscal real del dominio.
6. **Revisión jurídica:** aprobar términos, privacidad y atención de reclamos. Gestionar la inscripción de la base ante AAIP y revisar el tratamiento de datos con proveedores.
7. **Revisión contable:** confirmar formato de facturas, IVA, otros tributos, domicilio del receptor en Factura A y criterio para marcas manuales. El sistema todavía no incorpora ese domicilio ni notas de crédito.
8. **Calendario:** cotejar los feriados del año en curso y de 2027, incluidos traslados, y confirmar la revisión anual en el panel.
9. **Equipo:** asignar responsables y permisos para pagos, devoluciones, quejas, arrepentimientos y facturación. Hacer un recorrido de compra y atención desde celular y computadora en el ambiente de prueba autorizado.
10. **Buscadores y enlaces compartidos:** el responsable técnico configura `SITE_URL` con el dominio real en Production y comprueba que `/robots.txt` y `/sitemap.xml` respondan como corresponde; los Preview nunca se indexan. Después, la librería revisa cómo se ve un enlace compartido de la tienda y de un producto. El alta en Google Search Console y en Google Business Profile se gestiona aparte.

Para preparar el pase, el responsable puede consultar [Infraestructura](infraestructura.md#pendientes-para-producción) y el [manifiesto de build](../build/manifest.md).
