# Documentación funcional de Librería Blanco

Referencia de pantallas y reglas funcionales. Para operar paso a paso, consultá la [Guía de uso para la dueña y el equipo](GUIA_DE_USO.md).

Actualizada al 14/12/2026 contra la versión integrada en `rehacer` (`eeaeb4e`). Las capturas son orientativas y pueden mostrar una versión anterior de las pantallas. Producción todavía conserva la versión anterior; las pruebas de Mercado Pago y ARCA corresponden a Preview.

- [1. Introducción](#1-introducción)
- [2. Tienda pública](#2-tienda-pública)
- [3. Panel administrativo](#3-panel-administrativo)
- [4. Permisos](#4-permisos)
- [5. Correos del sistema](#5-correos-del-sistema)
- [6. Preguntas frecuentes del administrador](#6-preguntas-frecuentes-del-administrador)
- [Capturas](#capturas)
- [Pendientes para producción](#pendientes-para-producción)

## 1. Introducción

Librería Blanco reúne una tienda pública y un panel administrativo. En la tienda, el comprador puede consultar el catálogo, armar un carrito y hacer un pedido como invitado. Desde el panel, el equipo gestiona el catálogo, los pedidos, los clientes, las solicitudes de arrepentimiento y la configuración del comercio.

| Perfil | Qué puede hacer |
| --- | --- |
| Comprador | Navegar, buscar productos, comprar sin cuenta, consultar al comercio y registrar una solicitud de arrepentimiento. |
| Superadministrador | Acceder a todos los módulos y administrar usuarios, roles y permisos. El sistema protege al último superadministrador activo. |
| Integrante del equipo | Acceder con su propia cuenta y operar según los permisos del rol asignado. |

La operatoria por transferencia se completa con el envío del comprobante y la coordinación del retiro por WhatsApp. Mercado Pago Checkout Pro está disponible para pruebas en ambientes configurados. La emisión por ARCA requiere la preparación y validación del ambiente correspondiente.

![Vista general de Librería Blanco](capturas/vista-general-libreria-blanco.png)

## 2. Tienda pública

Desde 768 px, el encabezado da acceso al catálogo, la búsqueda y el carrito; el pie reúne enlaces de ayuda, contacto y arrepentimiento. En pantallas menores de 768 px, una barra inferior con iconos permite ir a Inicio, Tienda, Carrito, WhatsApp (si está configurado) y Más. El acceso activo se identifica visualmente y cada icono conserva un nombre accesible. El panel Más reúne contacto, horarios, redes sociales disponibles y enlaces a contacto, preguntas frecuentes y arrepentimiento. En mobile, el pie y el botón flotante de WhatsApp se ocultan para dar lugar a esta navegación. Los enlaces legales tienen un bloque propio y el BOTÓN DE ARREPENTIMIENTO queda visible desde el inicio, sin abrir menús ni desplazarse.

En celulares compatibles se puede agregar la tienda a la pantalla de inicio desde las opciones del navegador. La disponibilidad de esa opción depende del dispositivo; la tienda necesita conexión y no tiene modo sin internet. Las categorías se pueden recorrer horizontalmente y la ficha del producto mantiene a mano la acción de compra.

![Navegación y carrito de la tienda pública](capturas/tienda-navegacion.png)

### Inicio

La portada presenta el comercio y enlaza al catálogo. Las categorías llevan a una selección de productos. Los bloques de destacados y novedades muestran artículos seleccionados en el panel cuando hay productos para mostrar. El acceso de listas escolares permite mandar la lista por WhatsApp para pedir ayuda al equipo.

![Portada con categorías y productos destacados](capturas/tienda-inicio.png)

### Tienda

El comprador puede buscar por datos del producto como nombre, marca, autor, editorial o ISBN, combinar la búsqueda con una categoría y recorrer varias páginas de resultados. Puede ordenar por destacados, menor o mayor precio, nombre o novedades. Las tarjetas muestran el precio final con IVA y, debajo, el PRECIO SIN IMPUESTOS NACIONALES según la alícuota del producto. También muestran oferta y disponibilidad cuando corresponde. La leyenda del precio neto aparece asimismo en ficha y carrito. Si la búsqueda queda sin resultados, puede ajustar o limpiar los filtros.

![Catálogo con búsqueda, categoría y orden](capturas/tienda-catalogo-filtros.png)

### Ficha de producto

La ficha muestra fotos, nombre, precio, descripción y datos complementarios cuando están cargados. Si el producto tiene variantes, el comprador elige una opción de un único atributo, por ejemplo un color, y luego la cantidad. La tienda distingue disponibilidad y falta de disponibilidad. Un artículo sin disponibilidad se puede consultar si sigue publicado, pero queda fuera de la compra. La disponibilidad se administra por producto, sin inventario por cantidades.

![Ficha con galería, variante y cantidad](capturas/tienda-ficha-producto.png)

### Carrito

El carrito conserva la selección en el navegador. Muestra los artículos, sus variantes, cantidades, subtotales y total. El comprador puede cambiar cantidades, quitar artículos, seguir comprando o avanzar al checkout. En mobile, cada línea se compacta y una barra inferior presenta total y acceso al checkout cuando hay artículos y la compra está habilitada. El enlace al Botón de arrepentimiento sigue disponible incluso si el carrito está vacío. Si queda vacío, la pantalla también ofrece volver a la tienda.

![Carrito con artículos y resumen de importes](capturas/tienda-carrito.png)

### Checkout

El comprador completa nombre, apellido, email y teléfono, y revisa el resumen del pedido. La sección **¿Necesitás factura A?** es opcional. Al abrirla exige CUIT válido de 11 dígitos con dígito verificador, razón social y condición Responsable inscripto o Monotributista. El servidor rechaza el CUIT del propio emisor. Sin solicitar A, la compra se trata como consumidor final y no exige esos datos. Exentos y consumidores finales que necesiten comprobantes con datos consultan al comercio. La solicitud no emite una factura automáticamente.

Junto al formulario aparece un aviso de privacidad. Debajo de la confirmación se informa que confirmar implica aceptar Términos y condiciones y Política de privacidad, con enlaces y sin casilla adicional. Ambos textos son borradores sujetos a revisión jurídica.

En mobile, el total y la acción de confirmación permanecen en una barra inferior mientras se completa el formulario. La tienda adapta su altura al teclado virtual para mantener accesibles los campos y los avisos; esta interacción debe verificarse en dispositivo real.

- **Transferencia bancaria.** El pedido queda registrado antes de pagar. Se transfiere con los datos informados por la librería y se envía el comprobante por WhatsApp.
- **Mercado Pago.** Cuando está configurado para pruebas, la tienda abre Checkout Pro para completar el pago. El pedido conserva su importe y el medio elegido. Si existe un pago de Mercado Pago en curso para el email ingresado, la tienda muestra un aviso genérico para revisar el mail o contactar al comercio y evita abrir otra compra con cualquiera de los dos medios. No entrega número ni token de otro pedido por ingresar un email.

Un intento sin pago asociado puede liberarse después de 30 minutos, una vez consultado Mercado Pago y comprobado que no tiene pagos. Los pedidos cancelados no bloquean nuevas compras del mismo email; sus cobros pendientes o posteriores quedan para revisión administrativa. La espera por sí sola no borra un cobro.

Si el catálogo cambió, la tienda informa qué producto quitó por falta de disponibilidad o qué precio actualizó. El comprador revisa el nuevo resumen y vuelve a confirmar. El retiro se hace en la Sucursal Murguiondo: el checkout lo indica como «Retiro en Sucursal Murguiondo» con su dirección, sin selector de sucursal. El envío, cuando se necesita, se consulta por WhatsApp.

![Checkout con datos, opción de factura y medios de pago](capturas/tienda-checkout.png)

### Compra exitosa y estado del pago

Con transferencia, la pantalla muestra el número y total del pedido, los datos bancarios disponibles y el acceso **Enviar comprobante por WhatsApp**. Si faltan los datos bancarios, indica que se comparten por WhatsApp. Conviene guardar el número de pedido y usarlo al coordinar el retiro, que se indica como «Retiro en Sucursal Murguiondo» (con la dirección si está cargada; si no, solo ese texto). El mismo texto figura en el correo al comprador, cuando está habilitado. Si ya está pagado o cancelado, deja de ofrecer datos e instrucciones para transferir de nuevo.

Con Mercado Pago, la pantalla muestra el estado conocido por la tienda. **Estamos verificando tu pago** indica que todavía se espera la validación. **Pago aprobado** confirma el resultado. Si el pago falla o se rechaza, la pantalla puede ofrecer **Reintentar pago** sobre el mismo pedido. También puede informar una devolución o un contracargo en revisión.

Volver de Mercado Pago no acredita por sí solo el cobro: la tienda consulta al proveedor. Si un pago se rechaza y después se aprueba otro dentro del mismo proceso de pago, el pedido nuevo puede confirmarse con esa aprobación. Un pedido cancelado permanece cancelado aunque llegue un pago posterior; el equipo debe revisarlo. Cuando hay varios intentos, se prioriza el que tiene el cobro frente a un rechazo posterior.

![Pedido por transferencia con instrucciones de pago](capturas/tienda-compra-transferencia.png)

![Pantalla de estado de un pago de Mercado Pago](capturas/tienda-estado-mercado-pago.png)

### Contacto

La página muestra las dos sucursales de Librería Blanco. **Murguiondo** aparece primero, identificada como sucursal central y único punto de retiro de los pedidos online. **Chilavert** se muestra solo como local físico, con su dirección, teléfono y horarios: no participa de pedidos, retiros ni envíos, y solo se publica si tiene nombre y dirección cargados. Los datos vacíos (teléfono, horarios, WhatsApp) no generan renglones. Cada sucursal con dirección incluye un mapa de Google, que se arma a partir de la dirección y no requiere clave, y el enlace **Cómo llegar**, que abre las indicaciones en una pestaña nueva y sigue disponible aunque el mapa no cargue. Si una sucursal no tiene dirección, no se muestra mapa ni enlace. También se publican los demás datos configurados del comercio, como email y accesos a las redes o a WhatsApp. Sirve para consultar por un pedido, la disponibilidad de un artículo o la coordinación de un envío.

El pie de página repite las direcciones de ambas sucursales, con Murguiondo como central. La política de privacidad informa que Google Maps recibe datos de conexión del visitante al cargar el mapa de Contacto.

![Página de contacto con datos de la sucursal](capturas/tienda-contacto.png)

### Preguntas frecuentes

El comprador puede desplegar respuestas sobre envíos, pagos, cambios y devoluciones, IVA, disponibilidad, factura y listas escolares. Algunas respuestas ofrecen continuar la conversación por WhatsApp. La respuesta pública sobre medios de pago todavía describe la transferencia. En ambientes de prueba, el checkout puede ofrecer Mercado Pago además de esa opción.

![Preguntas frecuentes de la tienda](capturas/tienda-preguntas-frecuentes.png)

### Botón de arrepentimiento

El **BOTÓN DE ARREPENTIMIENTO** está visible desde el inicio, también en celular; otros accesos llevan al mismo formulario. El comprador ingresa número de pedido y email de compra y puede agregar un motivo. Al enviarlo recibe un código de constancia para guardar y se programa su envío por correo. La tienda informa 10 días corridos desde la entrega o retiro cuando sea posterior a la compra, y comunicación de la constancia dentro de 24 horas. El formulario no cancela ni devuelve dinero automáticamente. Si WhatsApp está disponible, también puede avisar a la librería por ese medio. La solicitud queda para revisión del equipo.

![Formulario del botón de arrepentimiento](capturas/tienda-formulario-arrepentimiento.png)

![Código de constancia de una solicitud](capturas/tienda-constancia-arrepentimiento.png)

### Compra pausada

La librería puede pausar la creación de pedidos desde el panel. El público puede seguir consultando el catálogo y conserva el carrito en su navegador. La tienda avisa que el comercio pausó las compras y que se puede volver a intentar más tarde. Si falta la configuración necesaria para comprar, también puede mostrar un aviso de indisponibilidad y remitir a teléfono o email.

![Aviso de compra pausada en la tienda](capturas/tienda-compra-pausada.png)

### Búsqueda y enlaces compartidos

En el sitio de producción, cada página pública tiene título, descripción y dirección propia (canónica). Al compartir un enlace de la tienda, de una categoría o de un producto, las redes y aplicaciones de mensajería muestran una vista previa con título, descripción e imagen: la foto principal en las fichas y una imagen genérica con el logo y el nombre del comercio en el resto. Los buscadores reciben además los datos de cada producto (precio y si está disponible o sin disponibilidad) y los de la sucursal Murguiondo (nombre, dirección y teléfono, sin horarios ni datos de Chilavert).

La tienda publica un mapa del sitio con el inicio, la tienda, las categorías visibles, los productos publicados y las páginas de contacto, preguntas frecuentes, privacidad, términos, arrepentimiento y libro de quejas. El panel, el carrito, el checkout y la compra exitosa no se indexan, y tampoco las búsquedas, ordenamientos y páginas de la tienda: solo la tienda sin filtros y cada categoría. Fuera de producción (por ejemplo, un Preview) la tienda queda marcada para que los buscadores no la indexen y no publica mapa del sitio. Que el sitio de producción se indexe depende de que el responsable técnico configure la dirección del sitio (`SITE_URL`); ver [Infraestructura](infraestructura.md). Esta función no da de alta el sitio en Google Search Console ni en Google Business Profile.

## 3. Panel administrativo

El equipo entra por **/admin**. El menú muestra las secciones habilitadas para el rol. En las listas, los filtros sirven para acotar resultados y las acciones disponibles dependen de los permisos de cada persona.

![Menú del panel administrativo](capturas/admin-menu.png)

### Acceso y cambio de contraseña

Cada usuario ingresa con su email y contraseña en **/admin/login**. La contraseña asignada al crear una cuenta o restablecerla es temporal. El panel exige elegir una nueva antes de continuar. Si el restablecimiento cierra una sesión abierta, la persona vuelve a ingresar con la contraseña temporal. El equipo puede cerrar sesión desde el panel. Si una cuenta queda inactiva o pierde acceso, el responsable revisa su estado y su rol desde **Usuarios**.

![Ingreso al panel con email y contraseña](capturas/admin-ingreso.png)

![Pantalla de cambio obligatorio de contraseña](capturas/admin-cambio-contrasena.png)

### Inicio e indicadores

El inicio muestra el nombre, el rol, los accesos permitidos y cifras operativas. Con acceso al catálogo, se pueden ver productos publicados y publicados sin disponibilidad. Con acceso a pedidos, se distinguen los nuevos de los confirmados y se pueden consultar indicadores para **Hoy**, **Esta semana**, **Este mes** o **Histórico**.

Los indicadores de venta toman la fecha de confirmación del pago, excluyen pedidos cancelados y muestran los productos más vendidos. Los pedidos sin fecha de pago pueden quedar excluidos del cálculo. Con acceso a precios, la ganancia usa los costos guardados al momento de comprar. Si faltan costos, se muestra como parcial o no calculable según la cobertura.

![Inicio del panel con indicadores y selector de período](capturas/admin-inicio-indicadores.png)

### Productos

La lista permite buscar y filtrar por categoría y por estado, y abrir la ficha de cada producto. Según los permisos, el equipo puede cambiar publicación, disponibilidad, destacados y novedades desde la lista. Para cargar un producto, elegí una categoría activa, completá el nombre y los datos comerciales, revisá el precio y guardá. La ficha también admite marca, descripción, autor, editorial, ISBN, código de barras y SKU. El SKU debe ser único cuando se informa.

- **Publicación y disponibilidad.** Publicar permite que el artículo aparezca en la tienda si el producto y su categoría están activos. Marcarlo como no disponible permite exhibirlo sin habilitar la compra. Los destacados pueden llevar prioridad y las novedades aparecen en su sección cuando corresponda.
- **Variantes.** Definí un atributo, por ejemplo Color, y cargá sus opciones. Cada producto admite un solo atributo de variantes.
- **Fotos.** Se pueden cargar hasta cinco imágenes JPG, PNG o WebP dentro del límite que indica el formulario. La primera es la principal. Se pueden revisar, ordenar y quitar fotos antes de guardar.
- **Precios y costos.** Con el permiso correspondiente se gestionan precio, oferta y costo interno. El panel muestra ganancia por unidad y margen cuando dispone de los datos, pide confirmar si se guarda un precio a pérdida y conserva el historial de cambios con fecha, responsable y valores anteriores y nuevos. El costo queda reservado al panel. La alícuota del producto sirve como referencia para facturación.
- **Baja.** Deshabilitar retira el producto de la tienda y permite rehabilitarlo después. La eliminación definitiva se limita a productos que nunca integraron un pedido.

![Lista de productos con filtros y acciones](capturas/admin-productos-lista.png)

![Ficha de edición con variantes, fotos y precios](capturas/admin-producto-edicion.png)

![Historial de cambios de precios](capturas/admin-historial-precios.png)

### Planilla CSV de productos

1. Abrí **Productos → Planilla** y descargá la plantilla.
2. Completá los artículos y conservá el formato CSV. El SKU identifica las filas que actualizan productos existentes.
3. Subí el archivo y revisá la vista previa de altas, actualizaciones, filas sin cambios y errores.
4. Confirmá la carga para aplicar las filas válidas. Corregí las filas rechazadas antes de volver a subirlas.

En una actualización, una celda vacía conserva el valor existente. Para retirar una oferta, usá **sin oferta** en esa columna. Las acciones permitidas dependen de los permisos de Productos y, cuando corresponde, de Precios.

![Vista previa de una carga CSV de productos](capturas/admin-planilla-vista-previa.png)

### Categorías

El listado muestra las categorías, su estado, su orden y la cantidad de productos asociados. El equipo puede crear o editar el nombre y el emoji, y usar **Subir** o **Bajar** para cambiar el orden. Al deshabilitar una categoría, la tienda deja de mostrar sus productos y el panel avisa cuántos productos visibles se ven afectados. Se puede volver a habilitar. La eliminación definitiva requiere que la categoría esté vacía.

![Lista de categorías con estado y acciones de orden](capturas/admin-categorias.png)

### Pedidos

La lista permite localizar pedidos por número o datos del comprador y filtrar el listado. El detalle muestra datos de contacto y fiscales registrados al comprar, artículos, cantidades, variantes, importes, medio de pago e historial de estados. Con **Precios → Ver**, también se pueden consultar costos históricos y ganancia disponible.

| Estado | Qué significa y cuál es el paso siguiente |
| --- | --- |
| Nuevo | El pedido está registrado. En transferencia, verificá que el dinero se haya acreditado antes de pulsar **Confirmar pago**. Con Mercado Pago, esperá la validación automática. |
| Confirmado | El pago quedó registrado. Coordiná el retiro y, una vez entregado el pedido, usá **Marcar como finalizado**. |
| Finalizado | La entrega quedó registrada y el pedido queda cerrado. |
| Cancelado | El equipo cerró un pedido nuevo o confirmado, dejó un motivo y el historial conserva el cambio. Si estaba pagado, queda una devolución para seguimiento. |

El botón **Cancelar pedido** abre un diálogo propio de confirmación. Para cancelar elegí **Arrepentimiento del cliente**, **Sin stock**, **Error en el pedido**, **Pedido no retirado** u **Otro**. En Otro es obligatorio describir el motivo. Revisá cliente, importe y medio de pago y confirmá la decisión. Cancelar sin pago requiere **Pedidos → Eliminar o anular**; cancelar un pedido pagado requiere el permiso de devoluciones, que aparece como **Cancelar pedidos pagados y registrar devoluciones**. Si otra persona actualizó el pedido mientras estaba abierto, recargá el detalle antes de actuar.

La cancelación queda bloqueada si hay una factura autorizada o una emisión reservada, incierta o en revisión. Una factura autorizada necesita una nota de crédito, circuito todavía pendiente. Los pedidos finalizados y cancelados no se reabren ni se cancelan nuevamente.

Con Mercado Pago, un intento pendiente, rechazado o abandonado puede dejar el pedido en **Nuevo**. Antes de cancelar, el sistema consulta los pagos de todos los intentos. Si no puede comprobar su estado, queda alguno abierto o no puede identificar el cobro que confirmó el pedido, bloquea la cancelación. Una aprobación tardía sobre un pedido cancelado queda para revisión, al igual que los pagos adicionales.

![Lista de pedidos con buscador y estados](capturas/admin-pedidos-lista.png)

![Detalle de pedido con acciones e historial](capturas/admin-pedido-detalle.png)

![Detalle administrativo del pago de Mercado Pago](capturas/admin-pedido-mercado-pago.png)

### Devoluciones

**Devoluciones** reúne reintegros de pedidos pagados cancelados en dos vistas: **Pendientes** y **Hechas**. Muestra pedido, cliente, importe, medio de pago y fecha. Consultarlas requiere **Pedidos → Ver**; registrarlas como realizadas requiere el permiso de devoluciones. Al incorporarse este módulo, ese permiso se asigna al Superadministrador; los demás roles deben recibirlo desde Roles.

Cancelar registra el importe total a devolver, pero no mueve dinero. Primero realizá el reintegro por el canal correspondiente; después ingresá una referencia y usá **Marcar como hecha**. El detalle del pedido conserva estado, fecha, referencia y origen del cierre. Una devolución hecha pasa a **Hechas**, que conserva fecha de cierre, referencia y responsable u origen Mercado Pago, con paginación. Los pedidos cancelados antes de incorporar este circuito no se agregan automáticamente.

Mercado Pago puede cerrar una devolución pendiente si confirma el reintegro del pago que había confirmado el pedido, en pesos y por el importe completo. Un reintegro parcial, un pago adicional o un contracargo sin evidencia suficiente conserva el seguimiento pendiente y deja una incidencia. El sistema no solicita devoluciones de dinero a Mercado Pago ni emite notas de crédito.

### Clientes

El listado reúne compradores que hicieron pedidos como invitados. Se puede buscar por sus datos de contacto y abrir una ficha con su resumen e historial de compras. Con permiso de edición se pueden corregir nombre, apellido, teléfono y datos fiscales de la ficha. Los datos que el pedido guardó al momento de la compra quedan en su propio historial. Los enlaces al detalle de un pedido requieren permiso para ver Pedidos.

![Ficha de cliente con resumen e historial de compras](capturas/admin-cliente-detalle.png)

### Arrepentimientos

Se pueden buscar solicitudes y filtrar **Pendientes**, **Atendidas** o **Todas**. El sistema coteja número y email para vincular el pedido. Si coinciden, se puede abrir el pedido para cancelar con **Arrepentimiento del cliente** preseleccionado. Al confirmar, se guardan juntos la cancelación, la devolución pendiente si había pago y la atención de la solicitud. Si la operación falla, la solicitud sigue pendiente. Los permisos y bloqueos fiscales del pedido siguen vigentes.

También se puede marcar la solicitud como atendida con una nota interna, sin cancelar. La atención registra responsable y fecha; atender por sí solo no devuelve dinero.

![Solicitudes de arrepentimiento y acción de atención](capturas/admin-arrepentimientos.png)

### Configuración

Cada sección se guarda por separado. Usá **Guardar sección** al terminar de editarla.

| Sección | Qué administra el equipo |
| --- | --- |
| Contacto y sucursal | Datos de Murguiondo (nombre del comercio y de la sucursal, **dirección obligatoria**, horarios, teléfono, email público, redes y WhatsApp con código de país), datos opcionales de Chilavert (nombre, dirección, teléfono, horarios y WhatsApp) y un enlace manual opcional de Google Maps para cada sucursal, que solo reemplaza el destino de «Cómo llegar». |
| Mensajes y textos de WhatsApp | Mensaje general, coordinación de retiro y mensajes para comprobante y envío. Las plantillas habilitadas pueden incorporar el número y el total con `{pedido}` y `{total}`. |
| Datos para transferencia | Alias, CBU, titular, banco e instrucciones adicionales. |
| Portada de la tienda | Título, texto de apoyo, etiqueta del botón y destino interno. |
| Disponibilidad de compra | **Habilitar nuevas compras** controla si se pueden crear pedidos. Para pausar, desmarcá la opción y guardá. Para reanudar, marcala y volvé a guardar. |
| Identificación y cumplimiento legal | Razón social, CUIT, domicilio legal y comercial, ingresos brutos, inicio de actividades, área responsable y enlace oficial de Data Fiscal. Los datos de prueba son **(ejemplo)**. |
| Feriados y días no hábiles | Fecha, motivo, fuente y cotejo anual. Las ediciones invalidan el cotejo; revisar el año actual y siguiente, incluida la precarga de 2027. |
| Notificaciones por email | Casilla privada para avisos, remitente e interruptor de correo al comprador. Si dejás vacía la casilla privada, el aviso usa el email público del comercio. |

![Configuración de contacto, WhatsApp y transferencia](capturas/admin-configuracion-comercio.png)

![Interruptor para habilitar nuevas compras](capturas/admin-configuracion-compra.png)

![Configuración de notificaciones por email](capturas/admin-configuracion-email.png)

### Libro de quejas

La página pública `/libro-de-quejas` recibe identificación, contacto y texto de la presentación. Tiene límites de altas repetidas y deduplicación de un mismo envío. Se intenta enviar copia literal por correo. La tienda incorpora términos, privacidad, identificación del proveedor, Data Fiscal y enlaces a organismos de reclamo; los textos son borradores para revisión profesional.

En `/admin/quejas`, **Libro de quejas → Ver** permite leer presentaciones, vencimientos y constancias; **Editar** permite registrar respuestas y reenviar constancias. Solo el Superadministrador recibe inicialmente esos permisos. El equipo responde desde el correo del comercio y después registra fecha y hora reales con **Registrar respuesta**: esta acción no envía el mensaje.

El vencimiento usa 15 días hábiles desde el día siguiente en horario argentino, excluye fines de semana y días del calendario. Si la cobertura no está cotejada, la fecha es provisional. Los pendientes se recalculan; los respondidos conservan el plazo registrado. La cobertura anual se confirma en Configuración con fuente oficial; no hay actualización automática.

Constancias de quejas y arrepentimientos distinguen Pendiente, En proceso, Fallido, Incierto y Aceptado por el proveedor. Admiten reenvío controlado; en proceso/pendiente se revisan tras cinco minutos y en proceso/incierto exigen verificar que el proveedor no aceptó el envío. Aceptación no garantiza entrega. Se intentan aun con el mail comercial al cliente apagado y tienen un límite compartido de cinco envíos por hora y destinatario.

### Facturación

**Facturación** tiene permisos propios. Un usuario autorizado puede entrar desde su menú aunque su rol carezca de acceso general a Pedidos. **Pendientes de facturar** reúne pedidos confirmados o finalizados, con fecha de pago, que todavía están en condiciones de iniciar la emisión. Si existe un intento fiscal que requiere resolución, se consulta desde su detalle.

1. Abrí el pedido y revisá los datos del comprador y la alícuota de cada artículo. Las opciones disponibles son 21 %, 10,5 % y exento.
2. Generá la vista previa y cotejá el tipo de comprobante, neto, IVA, exento y total con el pedido.
3. Con permiso **Facturación → Emitir**, marcá la confirmación y elegí **Confirmar y emitir**.
4. Ante un resultado incierto, usá **Conciliar con ARCA** para consultar el intento previo. Si el sistema habilita un nuevo intento, revisá el resultado y confirmalo por separado.
5. Cuando la factura está autorizada y el QR está validado, abrí **Ver comprobante imprimible**. La vista privada muestra el comprobante con CAE y QR y permite imprimir o guardar como PDF desde el navegador. La entrega al cliente se coordina por separado.

Cada pedido tiene estado fiscal: **Pendiente**, **Factura A emitida**, **Factura B emitida**, **Comprobante en caja**, **No se factura** o **Requiere revisión: doble comprobante**. Con permiso de emisión se registran marcas manuales desde pedido o Facturación, con número de caja o motivo opcionales, fecha, actor e historial. **Deshacer y volver a Pendiente** revierte la marca sin borrar su historia ni anular comprobantes externos. La marca No se factura es seguimiento interno y su uso requiere criterio contable.

Una marca manual vigente impide otra emisión. Si una autorización tardía llega después de una marca manual, el caso queda en revisión por doble comprobante: se conservan CAE e historial, se bloquean emisión y cambios manuales y se exige nota para **Resolver revisión**. Resolver no anula comprobantes.

**Control fiscal por fecha de cobro** muestra el mes actual por defecto, cantidades e importes por estado actual y lista paginada, filtrable por fechas y estado. Solo incluye cobrados no cancelados, en hora argentina. No es un reporte por fecha de emisión ni una exportación contable.

El comprobante A/B muestra documento e IVA del receptor. El B presenta IVA Contenido, Importe Otros Tributos y la leyenda de transparencia fiscal. Su formato se contrastó con una factura ARCA; requiere conformidad del contador, incluidos otros tributos y domicilio del receptor para A (no incorporado). El emisor comercial se copia al reservar la emisión; las facturas antiguas sin copia usan los datos vigentes al reimprimir.

El listado, la vista previa y la impresión requieren **Facturación → Ver**. Emitir, conciliar y confirmar un nuevo intento requieren **Facturación → Emitir**. La emisión depende de que la integración fiscal del ambiente esté configurada y validada. Una modificación de IVA durante la revisión aplica al comprobante en preparación.

La autorización temporal de ARCA se conserva para reutilizarla aunque el servidor reinicie. Ante un rechazo aparece un motivo legible y se conserva el intento. El rechazo confirmado no bloquea la numeración de otro pedido; un resultado incierto debe conciliarse antes de volver a emitir. El 12/12/2026 quedó registrada en el historial del proyecto una factura B autorizada en homologación y la reutilización de la autorización desde otro despliegue. Es una prueba fiscal, sin habilitación para emitir en producción.

![Listado de pedidos pendientes de facturar](capturas/admin-facturas-pendientes.png)

![Revisión de IVA y vista previa de facturación](capturas/admin-factura-vista-previa.png)

![Comprobante fiscal imprimible con QR](capturas/admin-factura-comprobante-qr.png)

### Usuarios y roles

En **Usuarios**, el responsable autorizado puede crear una cuenta con nombre, email, rol y contraseña temporal, editar nombre o rol, restablecer la contraseña y deshabilitar o rehabilitar la cuenta. La contraseña temporal se comunica por un canal acordado con la persona.

En **Roles**, se crean perfiles de trabajo, se ajustan permisos desde la matriz y se habilitan o deshabilitan roles según las opciones del panel. Un administrador delegado solo puede gestionar usuarios y roles dentro del alcance de sus propios permisos. El rol Superadministrador está protegido. Si alguien ingresa con un rol sin secciones habilitadas, el panel muestra un aviso para contactar a su administrador.

![Listado de usuarios administrativos](capturas/admin-usuarios.png)

![Edición de un rol administrativo](capturas/admin-roles.png)

## 4. Permisos

La matriz agrupa permisos por módulo. Marcar Crear, Editar, Eliminar, Emitir o gestionar devoluciones incorpora automáticamente **Ver** en el mismo módulo. Los guiones indican que esa casilla no tiene una operación propia en la interfaz actual.

| Módulo | Ver | Crear | Editar | Eliminar o anular |
| --- | --- | --- | --- | --- |
| Productos | Listar y abrir fichas. | Dar de alta e importar altas. Guardar el alta requiere también **Precios → Crear**. | Editar fichas y actualizar datos mediante CSV. | Deshabilitar, rehabilitar o eliminar cuando el producto nunca integró pedidos. |
| Precios | Consultar precio y oferta administrados, costo, margen e historial, con acceso a Productos. Ver costos en pedidos e indicadores requiere también **Pedidos → Ver**. | Cargar los precios y costos iniciales con permiso para crear productos. | Cambiar precio, oferta o costo en los flujos habilitados, junto con los permisos de producto que correspondan. | — |
| Categorías | Consultar listado, orden y estado. | Crear categorías. | Editar nombre y emoji, y reordenar. | Deshabilitar, rehabilitar o eliminar una categoría vacía. |
| Pedidos | Listar y ver pedidos, indicadores, arrepentimientos y devoluciones pendientes y hechas. | — | Confirmar transferencias, finalizar pedidos y atender arrepentimientos. | Cancelar pedidos sin pago con motivo. |
| Clientes | Consultar fichas, resumen e historial. | — | Editar datos habilitados de la ficha. | — |
| Configuración | Consultar la configuración del comercio, incluido email. | — | Guardar secciones, controlar la pausa y configurar correos. | — |
| Usuarios y roles | Consultar usuarios, roles y permisos. | Crear usuarios y roles dentro del alcance autorizado. | Editar usuarios y roles, restablecer contraseñas y actualizar permisos dentro del alcance autorizado. | Deshabilitar o rehabilitar usuarios y roles según las reglas del panel. |
| Libro de quejas | Leer presentaciones, plazos y estado de constancias. | — | Registrar fecha de respuesta y reenviar constancias. | — |
| Facturación | Ver pendientes, control fiscal, detalle, vista previa y comprobantes habilitados. | **Emitir** permite emitir, conciliar, registrar/deshacer marcas y resolver revisiones con nota. | — | — |

El permiso adicional de Pedidos para **gestionar devoluciones** se muestra como **Cancelar pedidos pagados y registrar devoluciones**: permite cancelar pedidos pagados y marcar reintegros realizados. No equivale al permiso para anular pedidos sin pago. El catálogo tiene 33 permisos; algunas opciones reservadas no tienen una operación disponible en pantalla.

![Matriz de permisos con las opciones Ver y Emitir de Facturación](capturas/admin-matriz-permisos.png)

## 5. Correos del sistema

Los avisos se generan al registrar un pedido nuevo, aunque el pago siga pendiente. La entrega depende de la configuración del servicio de correo del ambiente. Si un aviso falla, el pedido sigue registrado y se puede consultar en el panel. La misma creación de pedido genera un solo intento de aviso por destinatario habilitado y el panel carece de una acción de reenvío.

| Destinatario | Asunto | Contenido y condición |
| --- | --- | --- |
| Librería | **Nuevo pedido — [número]** | Resume artículos, importe y medio de pago. Incluye datos del comprador y, cuando se informaron, los datos fiscales. El enlace lleva al pedido si el ambiente está configurado para generarlo. Usa la casilla privada o, si quedó vacía, el email público. |
| Comprador | **Confirmación de tu pedido [número]** | Resume el pedido y el medio elegido. El interruptor empieza apagado y se habilita después de verificar el dominio y el remitente en Resend. Las instrucciones respetan el medio elegido: transferencia y comprobante por WhatsApp solo para transferencia; Mercado Pago informa el pago por ese proveedor, sin datos bancarios. Incluye enlaces legales y de arrepentimiento. |

La confirmación por correo se refiere al registro del pedido. El estado del cobro de Mercado Pago se consulta en la pantalla del pedido o en el panel. Las constancias legales tienen su propio seguimiento y reenvío en Libro de quejas y Arrepentimientos; no usan el interruptor comercial del comprador.

![Aviso interno por un pedido nuevo](capturas/mail-aviso-nuevo-pedido.png)

![Correo de confirmación al comprador](capturas/mail-confirmacion-comprador.png)

## 6. Preguntas frecuentes del administrador

**¿Por qué un producto no aparece en la tienda?** Revisá que esté activo y publicado, y que la categoría esté habilitada. Si aparece pero no se puede comprar, revisá su disponibilidad y si la compra está pausada.

**¿Cómo oculto un producto por un tiempo?** Quitá la publicación para ocultarlo o apagá la disponibilidad para que se siga viendo sin opción de compra.

**¿Cambiar un precio o costo modifica pedidos anteriores?** Cada pedido conserva los datos y los importes del momento de compra. Si un pedido antiguo carece de costos guardados, su ganancia puede figurar como parcial o no calculable.

**¿Cómo verifico si un pedido ya está pago?** Abrí su detalle. En transferencia, cotejá la acreditación y usá **Confirmar pago**. En Mercado Pago, consultá el estado que verificó el sistema.

**¿Qué hago si llega un pedido por email pero todavía figura Nuevo?** El aviso informa que el pedido se registró. Seguí el circuito de verificación del medio de pago antes de preparar el retiro.

**¿Por qué no aparece un pedido en Pendientes de facturar?** Revisá el estado y la fecha de confirmación del pago. Una factura autorizada, una marca manual o un intento fiscal activo también puede dejarlo fuera de esa lista.

**¿Qué hago si no llegó un correo?** Buscá el pedido en el panel y revisá la casilla de destino, el remitente y, para el comprador, el interruptor de envío.

**¿Por qué un compañero no ve un botón o una sección?** Revisá el rol asignado y el permiso específico. Por ejemplo, ver pedidos permite consultar el detalle y confirmar transferencias requiere **Pedidos → Editar**.

**¿Se pierde el carrito si pausamos la compra?** El navegador conserva el carrito. Al reanudar, la tienda vuelve a validar precios y disponibilidad cuando el comprador confirma el pedido.

![Detalle de pedido para verificar medio y estado de pago](capturas/admin-consulta-estado-pago.png)

## Capturas

Archivos existentes dentro de `docs/capturas/`. Son referencias históricas: a confirmar su correspondencia visual con la versión actual, especialmente navegación mobile, cancelaciones y devoluciones. Usá pedidos, compradores y comprobantes de ejemplo al renovarlas.

- `capturas/vista-general-libreria-blanco.png`
- `capturas/tienda-navegacion.png`
- `capturas/tienda-inicio.png`
- `capturas/tienda-catalogo-filtros.png`
- `capturas/tienda-ficha-producto.png`
- `capturas/tienda-carrito.png`
- `capturas/tienda-checkout.png`
- `capturas/tienda-compra-transferencia.png`
- `capturas/tienda-estado-mercado-pago.png`
- `capturas/tienda-contacto.png`
- `capturas/tienda-preguntas-frecuentes.png`
- `capturas/tienda-formulario-arrepentimiento.png`
- `capturas/tienda-constancia-arrepentimiento.png`
- `capturas/tienda-compra-pausada.png`
- `capturas/admin-menu.png`
- `capturas/admin-ingreso.png`
- `capturas/admin-cambio-contrasena.png`
- `capturas/admin-inicio-indicadores.png`
- `capturas/admin-productos-lista.png`
- `capturas/admin-producto-edicion.png`
- `capturas/admin-historial-precios.png`
- `capturas/admin-planilla-vista-previa.png`
- `capturas/admin-categorias.png`
- `capturas/admin-pedidos-lista.png`
- `capturas/admin-pedido-detalle.png`
- `capturas/admin-pedido-mercado-pago.png`
- `capturas/admin-cliente-detalle.png`
- `capturas/admin-arrepentimientos.png`
- `capturas/admin-configuracion-comercio.png`
- `capturas/admin-configuracion-compra.png`
- `capturas/admin-configuracion-email.png`
- `capturas/admin-facturas-pendientes.png`
- `capturas/admin-factura-vista-previa.png`
- `capturas/admin-factura-comprobante-qr.png`
- `capturas/admin-usuarios.png`
- `capturas/admin-roles.png`
- `capturas/admin-matriz-permisos.png`
- `capturas/mail-aviso-nuevo-pedido.png`
- `capturas/mail-confirmacion-comprador.png`
- `capturas/admin-consulta-estado-pago.png`

## Pendientes para producción

Consultar la [lista de preparación de apertura](GUIA_DE_USO.md#12-pendientes-antes-de-abrir-al-público) y el [plan operativo](infraestructura.md#pendientes-para-producción): ARCA productivo con punto de venta web services propio, Mercado Pago real, Resend verificado y mail al cliente, migración de datos, revisión jurídica, Data Fiscal real, AAIP, aprobación contable y cotejo de feriados 2027.
