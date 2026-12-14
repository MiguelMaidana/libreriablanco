# Feature: Carrito y checkout como invitado (carrito-checkout)

Estado: Aprobado por IA Maker  
Fecha de creación: 2026-12-03  
Última actualización: 2026-12-14

Fecha de aprobación: 2026-12-03

Estado de implementación (revisión 2026-12-14): Cerrada e integrada en `rehacer` el 2026-12-03 (`42d2e10`); ajustes posteriores integrados.

El contenido aprobado se conserva como registro del alcance y del contexto de su relevamiento; las referencias a «hoy», borradores o pasos no iniciados describen ese momento. Esta cabecera no registra nuevas aprobaciones ni firmas del kit.

## Resumen

Activar el carrito de la tienda pública (hoy visible e inactivo con "Próximamente") y la compra como invitado sin pago
online: carrito en el navegador, checkout con datos del cliente y retiro en el local, creación del pedido en Supabase
(cliente, pedido e items con snapshot) **antes** de abrir WhatsApp, y página de compra exitosa con los datos de
transferencia y el enlace de WhatsApp para enviar el comprobante. Incluye el botón de arrepentimiento (obligación legal)
y los pendientes heredados de `tienda-publica`.

## Problema

La tienda pública muestra el catálogo pero no permite comprar: "Agregar al carrito" (tarjeta y detalle) y el carrito del
encabezado solo muestran "Próximamente". El comercio no recibe pedidos registrados; todo queda en consultas sueltas por
WhatsApp, sin número de pedido ni historial que el admin (feature posterior) pueda consultar.

## Objetivo

Que un visitante, sin registrarse y desde mobile o desktop, pueda armar un carrito, completar sus datos, confirmar un
pedido que queda guardado en Supabase con número único, ver los datos de transferencia y abrir WhatsApp con el número de
pedido y el total precompletados, según la "Decisión de pago del MVP" y las secciones 7, 8, 20, 21, 22, 23, 43, 53 y 67
de la spec maestra.

## Actores involucrados

- Comprador invitado: arma el carrito, completa el checkout, transfiere y envía el comprobante por WhatsApp. Sin login.
- Librería Blanco (responsable / administradoras): recibe el comprobante por WhatsApp, valida a mano y coordina el
  retiro. En esta feature no hay admin: los pedidos quedan guardados para que el admin (feature posterior) los vea.
- Servidor de la app: recalcula precios, disponibilidad y totales, y crea cliente, pedido e items.
- Supabase: persistencia (customers, orders, order_items) con RLS; el público no lee pedidos ni clientes.
- WhatsApp: enlaces `wa.me` con mensaje prearmado (comprobante y consulta de envío).

## Estado actual verificado

- Rutas públicas existentes: `/`, `/tienda`, `/producto/[slug]`, `/contacto`, `/faq` (`app/(store)/`). No existen
  `/carrito`, `/checkout` ni `/compra-exitosa` (la spec sección 51 las define).
- Botones inactivos con `components/shared/BotonProximamente.tsx`, usados en `components/store/Encabezado.tsx` (carrito
  del encabezado), `components/store/TarjetaProducto.tsx` (botón de carrito de la tarjeta) y
  `components/store/PanelCompra.tsx` ("Agregar al carrito" del detalle).
- `PanelCompra.tsx` ya tiene selección de variante (un atributo por producto, `aria-pressed`), disponibilidad de la
  variante elegida y selector de cantidad 1 a 99 (`utils/cantidad.ts`), hoy solo de pantalla.
- Migración `supabase/migrations/20261202120000_tienda_catalogo.sql`: tablas `categories`, `products` (`price`,
  `promo_price`, `sku`, `is_published`, `is_active`, `is_available`), `product_variants` (`is_available` por variante),
  `settings` (fila única, lectura pública: nombre, sucursal, dirección, teléfono, email, horarios, redes, WhatsApp, hero) y
  vista `catalog_products` (`effective_price`, `is_offer`, `is_available` que considera variantes). Todas con RLS y solo
  lectura pública; no hay políticas de escritura.
- El comentario de la tabla `settings` dice: "Los datos privados (CBU/alias) irán en otra tabla." No existen tablas
  `customers`, `orders` ni `order_items`, ni datos de transferencia.
- `products` no tiene costo (`unit_cost_snapshot` de la spec sección 22 no tiene fuente hoy).
- Footer (`components/store/PieDePagina.tsx`): marca, navegación, contacto y redes. No tiene botón de arrepentimiento,
  términos y condiciones ni datos fiscales del vendedor.
- Contenedor de las páginas de la tienda: `max-w-6xl` (~960–1150 px) en encabezado, barra, hero, bloques, tienda,
  producto y footer; la referencia mide ~1250 px (`max-w-7xl`) según QA de `tienda-publica` (observación visual a).
- No existe `app/not-found.tsx` global: una ruta no definida muestra el 404 por defecto de Next.js sin encabezado ni
  footer (QA `tienda-publica`, falla 3). Existe `app/(store)/producto/[slug]/not-found.tsx`.
- `/tienda?q=%00` pasa un `\u0000` a la búsqueda (`utils/busqueda.ts`) (QA `tienda-publica`, falla 2, baja, hipótesis
  sin ejecutar).
- `build/2026-12-02-tienda-publica/01-aplicar-migraciones.md` paso 3 ya dice "No correr `supabase/seed.sql` ni
  `supabase db reset --linked`" y que `db push` no ejecuta el seed.
- `AGENTS.md`, sección "Quality gate": "No configurado"; sección "Estructura": no lista `/supabase/tests`; no menciona
  `corepack pnpm` (que `tsoft-dev/tienda-publica/feature-doc.md` documenta como vía verificada cuando `pnpm` no está en
  el PATH).

## Conocimiento aportado por el IA Maker

- Alcance: activar carrito y compra como invitado sin pago online, según la "Decisión de pago del MVP" (spec línea 84) y
  las secciones 7, 8, 20 y 21–23 de la spec. Look del carrito según `docs/referencia/sitio-referencia-blanco-shelf.md`.
- Mercado Pago, ARCA y el panel de admin no entran. El pedido tiene que quedar guardado en Supabase para que el admin lo
  vea después.
- El botón de arrepentimiento es obligatorio (estudio de mercado, sección 6.3).
- Entran los pendientes registrados en `tienda-publica` (`tsoft-dev/tienda-publica/orquestador-estado.md`, decisiones del
  2026-12-03): byte nulo en `?q=`, `app/not-found.tsx` global con encabezado y footer, ancho del contenedor como la
  referencia (~`max-w-7xl`), propuestas 1–3 del documentador para `AGENTS.md` (quality gate pendiente de decisión,
  `corepack pnpm` si `pnpm` no está en el PATH, `/supabase/tests` en la estructura) y la prohibición del seed en el paso
  01 de `/build`.

## Flujo principal

1. El comprador agrega un producto (con variante, si tiene) desde el detalle o la tarjeta; ve el aviso "… agregado al
   carrito" y el contador del encabezado se actualiza.
2. Abre `/carrito`: líneas con producto, variante, precio unitario, cantidad editable y subtotal; puede eliminar líneas,
   "Seguir comprando" o "Finalizar compra". Ve el resumen (subtotal y total, sin línea de envío) y "Retiro en el local.
   ¿Necesitás envío? Consultanos por WhatsApp."
3. En `/checkout` completa sus datos (y, si quiere, "¿Necesitás factura?"), ve la información de retiro y confirma.
4. El servidor revalida cada producto (`is_published` y disponible) y sus precios; si algo cambió, no crea el pedido y
   pide reconfirmar (RF-07b). Si todo coincide, busca el cliente por email o lo crea (sin modificar uno existente), crea
   el pedido (`NEW`, `BANK_TRANSFER`) con copia de los datos ingresados y sus items con snapshots, y devuelve el número
   de pedido.
5. `/compra-exitosa` muestra número de pedido, total, datos de transferencia, información de retiro y el botón para abrir
   WhatsApp con el mensaje precompletado (número de pedido y total). El carrito se vacía.
6. El comprador transfiere y envía el comprobante por WhatsApp; la librería coordina el retiro fuera del sistema.

## Requerimientos funcionales

- RF-01: "Agregar al carrito" del detalle agrega el producto con la variante y la cantidad elegidas; no se puede agregar
  una variante o producto sin disponibilidad.
- RF-01b: El botón de carrito de la tarjeta: en productos sin variantes agrega 1 unidad y muestra el aviso; en productos
  con variantes lleva al detalle (`/producto/<slug>`) para elegir la variante; en productos sin disponibilidad no agrega.
- RF-02: El carrito del encabezado muestra un contador rojo con la suma de unidades (2 cuadernos + 1 lapicera = 3; sin
  contador con el carrito vacío) y lleva a `/carrito`. Su nombre accesible incluye la cantidad.
- RF-03: `/carrito` (look de la referencia: "Seguir comprando", líneas con producto, precio, cantidad y subtotal, resumen y
  botón "Finalizar compra") permite cambiar cantidad (1 a 99), eliminar líneas y ver precio unitario, subtotal por
  línea, subtotal y total. El resumen **no** tiene la línea "Envío: A calcular" de la referencia: en su lugar muestra
  "Retiro en el local. ¿Necesitás envío? Consultanos por WhatsApp." (spec 20), con el enlace de consulta de envío. Con el
  carrito vacío muestra un estado vacío con enlace a `/tienda`.
- RF-04: El carrito persiste en el navegador entre recargas y pestañas del mismo navegador; no requiere login.
- RF-05: `/checkout` pide nombre, apellido, email y teléfono (obligatorios), no pide dirección y muestra dirección,
  horarios e instrucciones de retiro y la acción "¿Necesitás envío? Consultanos por WhatsApp".
- RF-05b: `/checkout` tiene una sección opcional y plegada "¿Necesitás factura?" con tipo de documento, DNI/CUIT,
  condición fiscal y razón social. Plegada o vacía, no se exige nada fiscal. Si el comprador la abre para completarla,
  tipo y número de documento pasan a ser obligatorios; condición fiscal y razón social son opcionales (no se
  inventan reglas fiscales). Los datos se guardan en el cliente (`document_type`,
  `document_number`, `tax_condition` y razón social). Motivo: habilitar la venta a empresas (factura A) que marca el
  estudio de mercado; la emisión de la factura sigue fuera de alcance.
- RF-06: Validación de los datos en navegador (UX) y en servidor (seguridad) con el mismo esquema; mensajes de error en
  español junto a cada campo.
- RF-07: Al confirmar, el servidor revalida publicación y disponibilidad de cada item, toma precios de la base y calcula
  subtotales y total; nunca usa precio, total ni disponibilidad del navegador.
- RF-07b: Si al confirmar algún item ya no está disponible o su precio cambió respecto del que vio el comprador, **no se
  crea el pedido**: el carrito se actualiza (se quitan los no disponibles y se toman los precios vigentes), se muestra
  qué cambió ("X ya no está disponible", "El precio de Y cambió") y el comprador vuelve a confirmar con el total nuevo.
  Nunca se guarda un pedido con un total que el comprador no vio. Si no queda ningún item, se muestra el carrito vacío
  con la explicación.
- RF-07c: Cliente por email: si ya existe un cliente con el mismo email (normalizado), el pedido se asocia a ese cliente
  **sin modificar sus datos**; si no existe, se crea. El pedido guarda una copia de los datos de contacto y fiscales
  ingresados en esa compra.
- RF-08: El pedido se crea en Supabase antes de mostrar el enlace de WhatsApp, con número único `LB-<correlativo>`
  (empieza en `LB-1001`; único aunque haya compras simultáneas), estado `NEW`
  ("Nuevo"), método `BANK_TRANSFER` y `payment_confirmed_at` nulo; los items guardan snapshot de nombre, SKU, variante,
  precio unitario, cantidad y subtotal.
- RF-09: `/compra-exitosa` muestra número de pedido, total, datos de transferencia (alias, CBU/CVU, titular,
  banco/billetera e instrucciones; solo los configurados), información de retiro y botón de WhatsApp con mensaje
  precompletado (número de pedido y total, sin datos personales sensibles). Los datos de transferencia se muestran solo
  ahí, no en el resto de la tienda.
- RF-09a: `/compra-exitosa` se abre con un enlace no adivinable (no con el número de pedido) y no muestra datos
  personales del comprador; un enlace inválido muestra un estado amigable con enlace a `/tienda`.
- RF-09b: Si los datos de transferencia no están configurados, el checkout funciona igual y `/compra-exitosa` muestra
  "Te enviamos los datos de transferencia por WhatsApp" en lugar de los datos.
- RF-09c: Textos configurables en `settings`, con valor por defecto cargado por la migración y modificables por
  `/build` (hasta que exista el admin):
  - Plantilla de comprobante: "Hola, hice el pedido {pedido} por {total}. Te envío el comprobante de la transferencia."
  - Plantilla de consulta de envío: "Hola, quisiera consultar si pueden enviar mi compra." Cuando ya hay número de
    pedido (en `/compra-exitosa`) agrega " (pedido {pedido})".
  - Texto de retiro: "Retirás en el local una vez confirmada la transferencia. Te avisamos por WhatsApp cuándo podés
    acercarte." Se muestra junto con la dirección y los horarios de `settings`.
  `{pedido}` y `{total}` se reemplazan por el número de pedido y el total formateado en ARS.
- RF-09d: Si `settings.whatsapp_number` no está configurado, el carrito funciona pero "Finalizar compra" queda
  deshabilitado con "La compra online no está disponible por el momento. Consultanos por teléfono o email." (con el
  teléfono y el email de `settings` que existan); `/checkout` tampoco permite confirmar y el servidor rechaza crear
  pedidos.
- RF-10: El footer de todas las páginas públicas tiene el enlace "Botón de arrepentimiento" a `/arrepentimiento`, visible
  sin registro. La página tiene un formulario con número de pedido, email y motivo (opcional). Al enviarlo, la solicitud
  se guarda en Supabase y se muestra en pantalla un código de constancia (es la constancia, porque el MVP no envía
  emails) y un enlace a WhatsApp con el código precompletado. El formulario no revela si el pedido existe ni datos del
  pedido (no permite enumerar pedidos); valida en navegador y servidor.
- RF-11: Pendientes heredados de `tienda-publica`:
  - Búsqueda: `?q=` filtra caracteres de control (incluido `\u0000`) y `/tienda?q=%00` responde como una búsqueda
    normal; con test.
  - `app/not-found.tsx` global con encabezado, footer y botón flotante de la tienda, mensaje amigable y enlace a
    `/tienda`.
  - Contenedor de todas las páginas de la tienda (encabezado, barra, hero, bloques, tienda, producto, carrito, checkout,
    footer) a ~`max-w-7xl` (~1250 px, como la referencia); las páginas de texto (contacto, FAQ) pueden mantener su
    ancho de lectura.
  - `AGENTS.md`: (1) "Quality gate" dice "pendiente de decisión del IA Maker"; (2) si `pnpm` no está en el PATH, usar
    `corepack pnpm <script>`; (3) `/supabase/tests` en la estructura de carpetas (pgTAP).
  - `/build`: el paso 01 de `tienda-publica` agrega la prohibición explícita de `supabase db push --include-seed`; la
    misma advertencia va en el paso de migraciones de esta feature y como regla general al principio de
    `build/manifest.md`.

## Reglas de negocio

- RN-01: Única modalidad de entrega: retiro en el local. No se calcula envío ni se pide dirección.
- RN-02: Sin stock cuantitativo: solo `is_published = true` y disponible (producto o variante). Lo no disponible se
  excluye y se explica al cliente (spec 20 y 43).
- RN-03: Precio de cada item = precio efectivo vigente en servidor al confirmar (`promo_price` si es menor que `price`).
- RN-04: Estados del pedido: `NEW`, `COMPLETED`, `CANCELLED` (UI: Nuevo, Finalizado, Cancelado). Esta feature solo crea
  pedidos en `NEW`.
- RN-05: Cliente ≠ usuario: el cliente se guarda en `customers` con `auth_user_id` nulo.
- RN-06: Datos del comercio (transferencia, WhatsApp, textos de retiro) en configuración, no hardcodeados.
- RN-07: Ninguna página pública expone pedidos o datos de clientes de terceros.

## Contratos y datos conocidos

- Spec sección 8 (`customers`): `id`, `first_name`, `last_name`, `email`, `phone`, `document_type`, `document_number`,
  `tax_condition`, `auth_user_id` nullable, `created_at`, `updated_at`.
- Spec sección 21 (`orders`): `id`, `order_number`, `customer_id`, `status`, `subtotal`, `total`, `payment_method`,
  `payment_confirmed_at` nullable, `created_at`, `updated_at`.
- Spec sección 22 (`order_items`): `id`, `order_id`, `product_id`, `product_name_snapshot`, `sku_snapshot`,
  `unit_cost_snapshot`, `unit_price`, `quantity`, `subtotal`. Además, snapshot de la variante elegida (atributo y
  valor, si el producto tiene variantes). `unit_cost_snapshot` existe pero queda nulo (decisión 11A): `products` no
  tiene costo y no se le agrega en esta feature, porque `products` es de lectura pública completa y el costo quedaría
  expuesto; lo agrega la feature de admin con lectura protegida.
- Spec sección 34 (configuración): Transferencia (alias, CBU/CVU, titular, banco/billetera, texto de instrucciones);
  WhatsApp (plantilla de comprobante, plantilla de consulta de envío); Tienda (compra habilitada, texto de retiro).
- Datos de transferencia: columnas nuevas en la fila única de `settings` (decisión 2A), nulas por defecto; los valores
  reales los carga el responsable por ambiente con un paso de `/build` (hasta que exista el admin). Como `settings` es de
  lectura pública, estos datos quedan públicos: se acepta, porque cualquier comprador los ve. Esto deja sin efecto el
  comentario de la migración "Los datos privados (CBU/alias) irán en otra tabla" para estos campos.
- Customers: además de los campos de la sección 8, razón social (opcional) para la sección "¿Necesitás factura?".
- Orders: además de los campos de la sección 21, copia de los datos ingresados en el checkout (nombre, apellido, email,
  teléfono y, si se cargaron, tipo y número de documento, condición fiscal y razón social), porque el cliente existente
  no se actualiza (decisión 4B). Nombres de columnas: los define el plan.
- Solicitudes de arrepentimiento: se guardan en Supabase con número de pedido informado, email, motivo, código de
  constancia y fecha; el público no las puede leer. Nombre de tabla y columnas: los define el plan.
- No se modifican las tablas ni la vista del catálogo salvo lo que requiera el plan sin romper la tienda actual.

## Casos borde y manejo de errores

- Producto o variante despublicado / no disponible entre el carrito y la confirmación: no se crea el pedido, se quita
  del carrito y se explica; el comprador reconfirma (RF-07b).
- Precio cambiado entre el carrito y la confirmación: no se crea el pedido, se actualiza el precio, se avisa y el
  comprador reconfirma con el total nuevo (RF-07b).
- Ningún item disponible al confirmar: carrito vacío con la explicación y enlace a `/tienda`.
- Email de un cliente existente con otro nombre o teléfono: el pedido se asocia al cliente existente, sus datos no
  cambian y el pedido guarda lo ingresado (RF-07c).
- Carrito con un producto que ya no existe o tiene datos corruptos en el navegador: se descarta la línea sin romper la página.
- Carrito vacío en `/checkout` o acceso directo a `/compra-exitosa` sin pedido: redirige o muestra estado vacío amigable.
- Doble clic en "Confirmar pedido": no crea dos pedidos.
- Error de base al crear el pedido: mensaje amigable ("No pudimos completar la operación. Intentá nuevamente."), detalle
  en el log del servidor sin datos personales, y el carrito se conserva.
- Datos de transferencia sin configurar: el pedido se crea igual y `/compra-exitosa` muestra "Te enviamos los datos de
  transferencia por WhatsApp" (RF-09b).
- Solo algunos datos de transferencia configurados: se muestran los que hay, sin filas vacías.
- WhatsApp sin configurar: "Finalizar compra" deshabilitado con el mensaje de RF-09d; un envío forzado al servidor no
  crea pedido y devuelve el mismo mensaje.
- Enlace de `/compra-exitosa` inválido o de otro pedido inexistente: estado amigable, sin datos de ningún pedido.
- Arrepentimiento con número de pedido inexistente o email que no coincide: la solicitud se registra igual y se muestra
  el código (la librería la revisa a mano); la pantalla no confirma ni niega que el pedido exista.
- Arrepentimiento con campos inválidos: errores por campo en español; el servidor rechaza el mismo envío forzado.
- Arrepentimiento con WhatsApp sin configurar: se registra igual y se muestra el código, sin enlace a WhatsApp.
- Cantidad fuera de 1–99 o no numérica en el carrito guardado o en el envío al servidor: se ajusta al rango en el
  navegador y el servidor la rechaza.

## Restricciones técnicas ya decididas

- Una sola app Next.js; creación del pedido y cálculos en servidor; `SUPABASE_SERVICE_ROLE_KEY` solo en servidor.
- Migraciones nuevas en `supabase/migrations/`, RLS en todas las tablas nuevas, pgTAP para las políticas; datos de
  ejemplo solo en `supabase/seed.sql` local.
- Sin dependencias nuevas sin aprobación del IA Maker.
- Pasos por ambiente (migraciones, carga de datos de transferencia) documentados en `/build`, sin ejecutarlos.

## Criterios de aceptación

- [ ] CA-01 (RF-01, RF-02): Desde el detalle, agregar un producto con variante y cantidad 2 muestra el aviso "… agregado
  al carrito" y el contador del encabezado suma 2; una variante sin disponibilidad no se puede agregar.
- [ ] CA-02 (RF-01b): En la grilla, el botón de carrito de un producto sin variantes agrega 1 unidad; el de un producto
  con variantes lleva al detalle.
- [ ] CA-03 (RF-03, RF-04): `/carrito` permite cambiar cantidad, eliminar y ver subtotal y total correctos; no muestra
  "Envío: A calcular" sino el mensaje de retiro y envío por WhatsApp; el carrito sobrevive a una recarga; vacío, muestra
  el estado vacío.
- [ ] CA-04 (RF-05, RF-06): `/checkout` no pide dirección y muestra dirección, horarios, texto de retiro y el enlace de
  consulta de envío; con datos inválidos muestra errores por campo y el servidor rechaza el mismo envío forzado.
- [ ] CA-05 (RF-05b): Con "¿Necesitás factura?" plegada se confirma sin datos fiscales; abierta y sin número de
  documento no se puede confirmar; los datos fiscales cargados quedan en el cliente y en la copia del pedido.
- [ ] CA-06 (RF-07, RF-08): Al confirmar, existen en Supabase el cliente (`auth_user_id` nulo), el pedido (`NEW`,
  `BANK_TRANSFER`, `payment_confirmed_at` nulo) con la copia de los datos y sus items con snapshots (nombre, SKU,
  variante, precio, cantidad, subtotal; `unit_cost_snapshot` nulo); el total lo calculó el servidor (un precio adulterado
  en el navegador no cambia el total guardado). Doble clic en confirmar crea un solo pedido.
- [ ] CA-07 (RF-07b): Si un producto se despublica, deja de estar disponible o cambia de precio antes de confirmar, no se
  crea el pedido, el carrito se actualiza y el comprador ve qué cambió; al reconfirmar se crea el pedido sin ese item y
  con el total nuevo.
- [ ] CA-08 (RF-07c): Dos compras con el mismo email y distinto teléfono generan un solo cliente (con los datos de la
  primera) y dos pedidos, cada uno con la copia de lo ingresado.
- [ ] CA-09 (RF-08): El número de pedido tiene formato `LB-<n>` (el primero `LB-1001`) y dos pedidos simultáneos reciben
  números distintos.
- [ ] CA-10 (RF-09, RF-09a): `/compra-exitosa` muestra número, total, datos de transferencia, retiro y el enlace `wa.me`;
  el carrito queda vacío; no se puede abrir con el número de pedido ni con un enlace inventado (estado amigable, sin
  datos de ningún pedido) y no muestra datos personales.
- [ ] CA-11 (RF-09b): Sin datos de transferencia configurados, `/compra-exitosa` muestra "Te enviamos los datos de
  transferencia por WhatsApp"; con algunos configurados, muestra solo esos.
- [ ] CA-12 (RF-09c): El mensaje de WhatsApp sale de la plantilla de `settings` con `{pedido}` y `{total}` reemplazados;
  cambiar la plantilla o el texto de retiro en `settings` cambia lo que se ve sin tocar código.
- [ ] CA-13 (RF-09d): Con `whatsapp_number` vacío, "Finalizar compra" está deshabilitado con el mensaje de RF-09d y un
  envío forzado al servidor no crea pedidos.
- [ ] CA-14 (RF-10): El enlace "Botón de arrepentimiento" está en el footer de todas las páginas públicas; en
  `/arrepentimiento`, enviar el formulario válido guarda la solicitud y muestra un código de constancia y un enlace a
  WhatsApp con ese código; con un pedido inexistente la respuesta es la misma; con campos inválidos, errores por campo.
- [ ] CA-15 (seguridad): Con la clave anónima no se pueden leer ni escribir `customers`, `orders`, `order_items` ni las
  solicitudes de arrepentimiento (pgTAP); las columnas nuevas de `settings` no cambian sus permisos (solo lectura).
- [ ] CA-16 (RF-11): `/tienda?q=%00` responde normalmente (test unitario); una ruta inexistente muestra el 404 con
  encabezado y footer; el contenedor de la tienda mide ~`max-w-7xl` en desktop.
- [ ] CA-17 (RF-11): `AGENTS.md` tiene las propuestas 1–3; el paso 01 de `tienda-publica`, el paso de migraciones de esta
  feature y `build/manifest.md` prohíben `supabase db push --include-seed`.
- [ ] CA-18 (accesibilidad y responsive): carrito, checkout, compra exitosa y arrepentimiento son usables en 375 px y
  1280 px, con teclado, labels en los campos y errores anunciados.
- [ ] CA-19 (build): `/build` tiene la migración nueva y el paso para cargar datos de transferencia y textos por
  ambiente, sin ejecutarlos; los botones "Próximamente" ya no existen.
- [ ] CA-20 (validación): `pnpm typecheck`, `pnpm test`, `pnpm build`, pgTAP y e2e en verde.

## Fuera de alcance

- Mercado Pago, webhooks, pagos online y confirmación bancaria automática.
- ARCA / facturación electrónica.
- Panel de admin (ver/gestionar pedidos, clientes, configuración); los datos se cargan por `/build` hasta que exista.
- Envíos, cálculo de envío, direcciones, tracking, seguimiento público del pedido.
- Stock cuantitativo y reservas.
- Cuenta de cliente / login de compradores.
- Emails transaccionales (spec 59).
- Descuentos y promociones (incluido el descuento por transferencia del estudio de mercado).
- Listas de útiles por colegio, kits y "mandanos la lista" como carrito armado.
- Términos y condiciones, política de privacidad y datos fiscales del vendedor (razón social, CUIT): pendiente legal
  propio, en otra feature.
- Gestión de las solicitudes de arrepentimiento (verlas, responderlas): admin, feature posterior.
- Emisión de factura (A, B o C): los datos fiscales solo se guardan.
- Interruptor "Compra habilitada" de la spec sección 34: la compra solo se deshabilita por falta de WhatsApp (RF-09d);
  el interruptor llega con el admin.
- Costo de producto (columna en `products`): feature de admin.
- Revisión manual con teclado y lector de pantalla de CA-08/CA-17 de `tienda-publica`: sigue como pendiente manual del
  responsable, no entra.

## Dependencias y recursos

- `docs/referencia/LIBRERIA_BLANCO_MASTER_SPEC_v0.4.md` — fuente de verdad (secciones citadas).
- `docs/referencia/sitio-referencia-blanco-shelf.md` — look del carrito (sección "Carrito") y toast al agregar.
- `docs/referencia/estudio-de-mercado.md` — sección 6.3, botón de arrepentimiento y requisitos legales.
- `tsoft-dev/tienda-publica/qa.md` y `orquestador-estado.md` — origen de los pendientes heredados.
- `resources/` — sin recursos adjuntos.

## Preguntas pendientes

Ninguna

## Decisiones aprobadas

- 2026-12-03 · Arrepentimiento (1A): enlace en el footer a `/arrepentimiento`, formulario (número de pedido, email,
  motivo opcional), solicitud guardada en Supabase, código de constancia en pantalla y enlace a WhatsApp.
- 2026-12-03 · Términos y condiciones, privacidad y datos del vendedor: pendiente legal propio, fuera de esta feature.
- 2026-12-03 · Datos de transferencia (2A): columnas nuevas en `settings`, cargadas por el responsable en cada ambiente
  vía `/build`; se muestran solo en `/compra-exitosa`; si faltan, el checkout sigue y se avisa que se envían por WhatsApp.
- 2026-12-03 · Datos fiscales (3B): sección opcional y plegada "¿Necesitás factura?"; abierta, tipo y número de documento
  obligatorios. Motivo: venta a empresas (factura A) del estudio de mercado.
- 2026-12-03 · El formulario de arrepentimiento no revela si el pedido existe; los datos de transferencia en `settings`
  quedan públicos (aceptado).
- 2026-12-03 · Cliente existente (4B): se reutiliza por email sin pisar sus datos; el pedido guarda copia de lo ingresado.
- 2026-12-03 · Cambios al confirmar (5A): no se crea el pedido; se actualiza el carrito, se explica y se reconfirma.
- 2026-12-03 · Tarjeta con variantes (6A): lleva al detalle; sin variantes agrega 1 unidad.
- 2026-12-03 · Número de pedido (7A): `LB-1001`, `LB-1002`…; `/compra-exitosa` se abre con enlace no adivinable.
- 2026-12-03 · Textos (8A): plantillas de comprobante y consulta de envío y texto de retiro en `settings`, con los
  valores por defecto de RF-09c, modificables por `/build`.
- 2026-12-03 · WhatsApp sin configurar (9A): "Finalizar compra" deshabilitado y no se crean pedidos.
- 2026-12-03 · Seed (10A): prohibición explícita de `db push --include-seed` en el paso 01 de `tienda-publica`, en el
  paso de migraciones de esta feature y como regla general en `build/manifest.md`.
- 2026-12-03 · Costo (11A): `order_items.unit_cost_snapshot` existe y queda nulo; el costo del producto lo agrega el admin.
- 2026-12-03 · Carrito (12A): contador por unidades; resumen sin línea "Envío", con el mensaje de retiro y envío por
  WhatsApp de la spec.
