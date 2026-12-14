# Feature: Gestión del catálogo en el panel administrativo (admin-catalogo)

Estado: Aprobado por IA Maker  
Fecha de creación: 2026-12-05  
Última actualización: 2026-12-14

Fecha de aprobación: 2026-12-05

Estado de implementación (revisión 2026-12-14): Cerrada e integrada en `rehacer` el 2026-12-07 (`33969b5`).

El contenido aprobado se conserva como registro del alcance y del contexto de su relevamiento; las referencias a «hoy», borradores o pasos no iniciados describen ese momento. Esta cabecera no registra nuevas aprobaciones ni firmas del kit.

## Resumen

Segunda de tres features del backoffice (admin-acceso → **admin-catalogo** → admin-pedidos). Incorpora a `/admin` la
gestión del catálogo con los permisos ya sembrados por admin-acceso (Productos, Precios aparte, Categorías): productos
con variantes y disponibilidad Sí/No, hasta 5 fotos en el bucket `product-images`, categorías, precio, oferta y costo
con ganancia y margen, historial de precios, publicación, destacados y novedades, y carga masiva por planilla CSV.
Incluye los ajustes de la tienda pública que eso implica (galería de fotos, búsqueda por autor, editorial e ISBN) y los
pendientes heredados de las observaciones del responsable al probar admin-acceso (login, acciones de listas,
mostrar/ocultar contraseña, inicio con contexto y mensaje sin secciones).

## Problema

El catálogo de la tienda pública existe en Supabase pero solo se carga por seed en local: no hay forma de crear, editar,
publicar ni cambiar la disponibilidad o el precio de un producto desde el sistema, ni de administrar categorías o subir
fotos (el bucket no tiene políticas de escritura). Los permisos Productos, Precios y Categorías se guardan desde
admin-acceso pero ninguna pantalla los aplica. No se registra el costo, por lo que no se puede conocer la rentabilidad
(spec 16). Además, el responsable observó problemas de diseño y orientación en las pantallas de acceso y en el inicio.

## Objetivo

Que una administradora sin capacitación pueda cargar y mantener el catálogo desde `/admin`, en mobile y desktop
—alta y edición de productos con fotos y variantes, disponibilidad, precio, oferta y costo, publicación, destacados y
novedades, categorías y carga masiva—, con lo que vea y pueda hacer limitado por su rol y validado en servidor; que la
tienda pública refleje esos cambios; y que el panel oriente a cada usuario sobre lo que puede hacer.

## Actores involucrados

- Superadministrador: acceso total al catálogo.
- Usuario con permiso Productos (Ver / Crear / Editar / Eliminar-Anular): gestiona productos, fotos, variantes,
  disponibilidad, publicación, destacados y novedades.
- Usuario con permiso Precios (Ver / Crear / Editar): ve costo, ganancia, margen e historial; carga y cambia precio,
  oferta y costo (separado de Productos, D-03 de admin-acceso).
- Usuario con permiso Categorías (Ver / Crear / Editar / Eliminar-Anular): gestiona categorías.
- Comprador de la tienda pública: ve el resultado (sin login); nunca ve el costo.
- Servidor de la app: valida permisos y datos en cada página y acción; guarda en Supabase y Storage; registra auditoría
  e historial de precios.
- Responsable del ambiente: aplica migraciones y pasos manuales de `/build`.

## Estado actual verificado

- Esquema del catálogo (`supabase/migrations/20261202120000_tienda_catalogo.sql`): `categories` (slug, name, icon emoji,
  sort_order, is_active), `products` (slug, name, brand, description, sku —opcional, sin unicidad—, category_id
  obligatorio, price, promo_price, image_path —una sola imagen—, is_published, is_active, is_available, is_featured,
  featured_order, is_new, created_at, updated_at), `product_variants` (un atributo por producto: attribute_name, value,
  is_available, sort_order; únicos por producto, atributo y valor) y la vista `catalog_products` (precio efectivo, oferta
  si `promo_price < price`, disponibilidad: con variantes, disponible si alguna variante lo está; búsqueda por nombre,
  marca, SKU y categoría). RLS: solo lectura pública (publicado, activo y con categoría activa); sin políticas de escritura.
- No existen columnas de costo, ISBN, código de barras, autor ni editorial, ni imágenes adicionales.
- `order_items` (`20261203120000_carrito_checkout.sql`, líneas 144-163): snapshots de nombre, SKU, variante y precio;
  `product_id` y `variant_id` con `on delete set null`; `unit_cost_snapshot` existe y no se completa ("el costo del
  producto lo agrega la feature de admin").
- `price > 0` y `promo_price > 0` desde admin-acceso (D-07 de esa feature, migración `20261204120100_correcciones_carrito_checkout.sql`).
- Bucket `product-images` (`20261202120100_storage_product_images.sql`): público, 5 MB, JPEG/PNG/WebP, sin políticas
  sobre `storage.objects` ("la escritura queda denegada hasta la feature de admin").
- Permisos (`20261204120000_admin_acceso.sql`): módulos `PRODUCTS`, `PRICES`, `CATEGORIES` (y `ORDERS`, `CUSTOMERS`,
  `SETTINGS`, `USERS_ROLES`) × Ver / Crear / Editar / Eliminar-Anular; función `admin_require_actor` y `audit_logs`.
- Panel: `app/admin/(panel)/` con inicio, usuarios y roles; `app/admin/(panel)/[...ruta]/page.tsx` para rutas
  inexistentes. Inicio (`app/admin/(panel)/page.tsx`): "Hola, <nombre>" y tarjetas de módulos visibles, o
  `MENSAJE_SIN_SECCIONES` ("Todavía no hay secciones habilitadas para tu rol", `lib/content/admin.ts:23`).
- Login: `app/admin/(acceso)/layout.tsx` muestra "Librería Blanco" arriba en mayúsculas y `login/page.tsx` repite el
  título `TITULO_LOGIN` ("Panel de Administración — Librería Blanco", `lib/content/admin.ts:5`) en la tarjeta. El logo de
  la diana existe como ícono en `components/shared/Iconos.tsx` (línea 87). Listas con acciones: `components/admin/ListaRoles.tsx`,
  `AccionesRol.tsx`, `ListaUsuarios.tsx`, `AccionesUsuario.tsx`. Formularios con contraseña: `FormularioLogin.tsx`,
  `FormularioCambioContrasena.tsx`, `FormularioUsuario.tsx`.
- Decisiones de tienda-publica vigentes: variantes como opciones de un producto con disponibilidad Sí/No, sin stock
  numérico; lo no disponible se muestra "Sin disponibilidad" (no se oculta); "Destacados" de curación manual.
- Spec: 12 (curación manual: destacado y prioridad 1, 2, 3), 13 (campos de producto), 14 (CRUD, baja lógica si tiene
  ventas), 15 (categorías en base), 16 (costo, ganancia, margen sobre venta), 17 (historial de precios), 18-19 (sin
  stock numérico), 48 (auditoría), 60 (importación CSV), 90 (inicio como centro de trabajo), 91 (lista de productos con
  filtros, acciones rápidas, cards en mobile), 92 (formulario orientado a una librera, "Más datos" colapsable), 93
  (disponibilidad rápida desde la lista), 98 (estados vacíos), 99 (mensajes), 100 (prevención de errores).

## Conocimiento aportado por el IA Maker

- Alcance pedido: productos con variantes y disponibilidad Sí/No, fotos en el bucket existente, categorías, precio y
  oferta (permiso Precios aparte), publicación/destacados/novedades, historial de precios, carga masiva por planilla.
  Sin stock numérico.
- Decisiones D-01 a D-09 (sección "Decisiones aprobadas").
- Pendientes heredados (observaciones del responsable al probar admin-acceso): rediseño del login, acciones de las
  listas, mostrar/ocultar contraseña, inicio con contexto y mensaje sin secciones (RF-40 a RF-44).

## Flujo principal

1. Una administradora con permiso entra a "Productos": ve la lista con buscador, filtros y acciones rápidas.
2. Toca "+ Agregar producto", completa nombre, categoría, precio (y opcionalmente costo, oferta, descripción, fotos,
   variantes y "Más datos"), marca si se muestra en la tienda, si está disponible, si es destacado o novedad, y guarda.
3. Desde la lista cambia en un toque la disponibilidad, la publicación, el destacado o el precio, sin abrir el producto.
4. Edita un producto: cambia datos, fotos (agregar, ordenar, quitar) y variantes; consulta el historial de precios.
5. Deshabilita o rehabilita productos; elimina solo los que nunca estuvieron en un pedido.
6. En "Categorías" crea, edita, ordena, deshabilita, rehabilita o elimina categorías.
7. En "Carga por planilla" descarga la plantilla, la completa en Excel, la guarda como CSV, la sube, revisa la vista
   previa con errores por fila y confirma.
8. La tienda pública muestra los cambios: productos publicados, disponibilidad, precios, ofertas, fotos, destacados y
   novedades.

## Requerimientos funcionales

### Lista de productos (spec 91 y 93)

- RF-01: `/admin/productos` (permiso Productos → Ver) lista los productos con foto principal (o imagen genérica),
  nombre, categoría, precio vigente (con la oferta si la tiene), disponible (Sí/No), estado (Publicado / No publicado /
  Deshabilitado) y marcas de Destacado y Novedad. En celular se presenta como cards legibles, sin tabla ancha.
- RF-02: Buscador por nombre, SKU, marca, autor, editorial e ISBN (sin distinguir mayúsculas ni acentos), filtro por
  categoría y filtros rápidos: Todos | Publicados | No publicados | No disponibles | Destacados | Deshabilitados.
  "Todos" no incluye los deshabilitados. La lista es paginada y el estado de búsqueda y filtros queda en la URL.
- RF-03: Acciones rápidas por producto, cada una según su permiso: Editar; Disponible / No disponible, Publicar /
  Despublicar, Destacar / Quitar destacado (Productos → Editar); Cambiar precio (Precios → Editar: precio y oferta en
  un diálogo, con el aviso de costo de RF-17). En un producto con variantes, la disponibilidad rápida no aplica: se
  ofrece "Elegir variantes disponibles", que lleva a la edición.
- RF-04: Estado vacío: "Todavía no cargaste productos. Agregá el primero para empezar a armar tu tienda." con
  "+ Agregar producto" (spec 98); sin resultados de búsqueda: mensaje que lo explica y permite limpiar filtros.

### Alta y edición de producto (spec 92)

- RF-05: Formulario en una columna con secciones: "Información principal" (nombre*, categoría* —solo categorías
  activas—, descripción), "Fotos", "Precio", "Variantes", "Tienda online" y "Más datos" (colapsable). Guardar con
  "Guardar producto"; mensaje "Producto guardado." (spec 99).
- RF-06: "Precio": "¿Cuánto te cuesta?" (costo, opcional), "¿A cuánto lo vendés?" (precio*, mayor a 0), "Precio de
  oferta" (opcional, mayor a 0 y menor al precio). Si hay costo se muestran en vivo "Ganás por unidad: $X" y "Eso
  representa: N % del precio" (margen sobre venta = ganancia / precio × 100, spec 16).
- RF-07: "Tienda online": casillas "Disponible en la tienda", "Mostrar en la tienda" (publicado), "Destacar en la
  página principal" y "Mostrar como novedad". Al marcar destacado se ofrece "Prioridad" (1, 2, 3…; menor número aparece
  primero; sin prioridad, al final) (spec 12).
- RF-08: "Más datos": SKU, marca, ISBN, código de barras, autor y editorial, todos opcionales (D-05).
- RF-09: El slug de la URL del producto se genera solo a partir del nombre al crearlo (único; si existe se le agrega un
  sufijo) y no cambia al editar el nombre, para no romper enlaces.
- RF-10: Si se intenta salir del formulario con cambios sin guardar, se advierte antes de perderlos (spec 100).

### Fotos (D-04)

- RF-11: Hasta 5 fotos por producto, JPG, PNG o WebP de hasta 5 MB cada una; se pueden agregar, reordenar y quitar.
  La primera es la principal (card de la tienda, carrito y lista del admin). Quitar una foto borra el archivo de Storage.
- RF-12: Cada foto tiene texto alternativo; si no se carga, se usa el nombre del producto.
- RF-13: Archivo de otro formato o de más de 5 MB, o una sexta foto: mensaje claro junto al campo; no se sube nada.

### Variantes

- RF-14: Un producto puede tener variantes de **un** atributo (por ejemplo "Tipo": Rayado / Cuadriculado / Liso), como
  definió tienda-publica: nombre del atributo y lista de valores, cada uno con "Disponible" Sí/No y orden. Se pueden
  agregar, renombrar, reordenar y quitar valores; los valores no se repiten dentro del producto.
- RF-15: Con variantes, la disponibilidad del producto se calcula a partir de ellas (disponible si alguna lo está, como
  hoy en `catalog_products`); el precio es el del producto (no hay precio por variante).
- RF-16: Quitar una variante que figura en pedidos no altera esos pedidos (guardan snapshot).

### Precios, costo e historial (D-01, D-02, D-07)

- RF-17: Si al guardar el precio de venta (o el de oferta) queda por debajo del costo, se muestra "⚠ El precio de venta
  es menor al costo. Vas a perder $X por unidad. ¿Querés guardar igualmente?" y solo se guarda si se confirma (spec 100).
- RF-18: El costo nunca se expone en la tienda pública ni a usuarios sin Precios → Ver.
- RF-19: Al crear un pedido desde el checkout se guarda el costo vigente del producto en `order_items.unit_cost_snapshot`
  (nulo si no tiene costo). El contrato público del checkout no cambia.
- RF-20: Cada cambio de precio, oferta o costo (formulario, acción rápida o planilla) registra quién, cuándo, campo,
  valor anterior y valor nuevo. El alta registra los valores iniciales.
- RF-21: La edición del producto tiene una sección colapsable "Historial de precios" (Precios → Ver) con esos cambios,
  del más reciente al más antiguo, con fecha, persona, campo, antes y después.
- RF-22: Permisos (D-07): crear producto exige Productos → Crear y Precios → Crear. Precios → Ver muestra costo,
  ganancia, margen e historial; sin él se ven precio y oferta pero no costo, ganancia, margen ni historial. Precios →
  Editar permite cambiar precio, oferta y costo. Con Productos → Editar sin Precios → Editar se edita todo lo demás y el
  precio se ve como solo lectura. El servidor rechaza cualquier cambio de precio, oferta o costo sin el permiso.

### Baja y eliminación (D-06)

- RF-23: Con Productos → Eliminar/Anular: "Deshabilitar" (con confirmación) saca el producto de la tienda y lo deja en el
  admin bajo "Deshabilitados"; "Rehabilitar" lo restituye con su estado de publicación anterior.
- RF-24: "Eliminar definitivamente" solo para productos que nunca estuvieron en un pedido, con confirmación; borra el
  producto, sus variantes y sus fotos de Storage. Si tiene pedidos: "Este producto tiene ventas registradas. Podés
  ocultarlo de la tienda, pero no eliminar su historial."

### Categorías (D-09)

- RF-25: `/admin/categorias` (Categorías → Ver) lista nombre, emoji, cantidad de productos, estado (Activa /
  Deshabilitada) y orden; en celular, cards. Estado vacío con "+ Agregar categoría".
- RF-26: Crear y editar (Categorías → Crear / Editar): nombre (obligatorio, único sin distinguir mayúsculas ni espacios
  de los extremos) y emoji opcional (sin emoji la tienda usa el ícono genérico). El slug (`/tienda?categoria=<slug>`) se
  genera al crear y no cambia al renombrar. El orden se cambia con "Subir" / "Bajar" (Categorías → Editar) y se refleja
  en la tienda.
- RF-27: Deshabilitar (Categorías → Eliminar/Anular) con confirmación que avisa "N productos dejarán de verse en la
  tienda"; se puede rehabilitar y sus productos vuelven a verse. Una categoría deshabilitada no se ofrece al crear o
  editar productos ni en la planilla.
- RF-28: Eliminar solo si la categoría no tiene productos (incluidos los deshabilitados); si tiene, se explica que
  primero hay que mover esos productos o deshabilitarla.

### Carga masiva por planilla (D-03, D-08)

- RF-29: `/admin/productos/planilla` (Productos → Crear o Editar) ofrece descargar la plantilla CSV (con encabezados en
  español y una fila de ejemplo) y subir un archivo.
- RF-30: Se acepta CSV con separador `;` o `,` (detectado automáticamente) y codificación UTF-8 con o sin BOM. Los
  números se aceptan como los escribe Excel en español (coma decimal; punto de miles opcional); un valor ambiguo o
  inválido es un error de esa fila.
- RF-31: Columnas: sku*, nombre, categoría (nombre de una categoría activa), precio, oferta, costo, disponible (Sí/No),
  publicado (Sí/No), destacado (Sí/No), novedad (Sí/No), marca, descripción, isbn, código de barras, autor, editorial.
  Cada fila se identifica por SKU (D-08): si el SKU existe se actualiza ese producto; si no, se da de alta y entonces
  nombre, categoría y precio son obligatorios. En una actualización, una celda vacía deja el dato como está; para
  quitar la oferta se escribe `sin oferta`.
- RF-32: Antes de aplicar se muestra una vista previa: cantidad de altas, de actualizaciones (con los cambios) y de
  filas con error (número de fila y motivo en lenguaje simple). Nada se aplica hasta "Confirmar"; solo se aplican las
  filas válidas y las filas con error se pueden descargar o copiar para corregirlas.
- RF-33: Una fila que crea o cambia precio, oferta o costo sin el permiso Precios correspondiente es un error de esa
  fila; una alta sin Productos → Crear también. Los cambios de precio por planilla quedan en el historial (RF-20) y el
  aviso de precio menor al costo se muestra en la vista previa como advertencia de la fila.
- RF-34: SKU repetido dentro del mismo archivo: error en las filas repetidas. Encabezados desconocidos o faltantes
  obligatorios: se rechaza el archivo con un mensaje que indica cuáles. Fotos y variantes no se cargan por planilla.
- RF-35: Límite de tamaño o cantidad de filas del archivo: lo propone el Planificador y se informa en pantalla.

### SKU (D-08)

- RF-36: El SKU es opcional en el formulario y único cuando se carga (sin distinguir mayúsculas ni espacios de los
  extremos): "Ya existe un producto con ese SKU". Un producto sin SKU solo se edita desde el formulario.

### Auditoría

- RF-37: Se registran en `audit_logs` (spec 48) alta, edición, deshabilitación, rehabilitación y eliminación de
  productos y de categorías, cambios de publicación, disponibilidad, destacado y novedad, y cada carga por planilla
  (quién, cuándo, cantidad de altas y actualizaciones). Sin pantalla de consulta.

### Tienda pública

- RF-38: El detalle del producto muestra todas sus fotos con miniaturas para cambiar la imagen grande (accesible con
  teclado y con texto alternativo), y autor, editorial e ISBN cuando estén cargados. Las cards y el carrito siguen
  usando la foto principal.
- RF-39: La búsqueda pública suma autor, editorial e ISBN a los campos actuales (D-05).

### Pendientes heredados de admin-acceso

- RF-40 (login): `/admin/login` rediseñado: tarjeta centrada vertical y horizontalmente en mobile y desktop, con el
  logo de la diana, "Librería Blanco" una sola vez y "Panel de administración" como subtítulo, con los tokens de marca y
  una jerarquía clara (marca → título → campos → "Ingresar"). La pantalla de cambio de contraseña usa el mismo estilo.
  Reemplaza el título de RF-01/CA-01 de admin-acceso; los tests que lo verifican se actualizan.
- RF-41 (acciones de listas): en Usuarios y Roles las acciones de cada fila (Editar, Deshabilitar, Rehabilitar, etc.)
  tienen el mismo estilo de botón, la misma altura y quedan alineadas, con tamaño táctil; las listas nuevas del catálogo
  usan el mismo estilo.
- RF-42 (mostrar/ocultar contraseña): cada campo de contraseña del login, del cambio de contraseña y de la contraseña
  temporal (alta de usuario y asignación de nueva temporal) tiene un botón con ícono de ojo, operable con teclado, con
  nombre accesible "Mostrar contraseña" / "Ocultar contraseña" que refleja su estado, y que no envía el formulario.
- RF-43 (inicio con contexto): el inicio muestra "Hola, <nombre>", el nombre de su rol y, para el superadministrador,
  "Acceso total". Accesos con contexto solo a los módulos visibles: Productos (publicados y no disponibles, spec 90),
  Categorías (activas), Usuarios (activos) y Roles (activos), cada cifra solo si el rol puede ver ese módulo. Botón
  "+ Agregar producto" si el rol puede crear productos (RF-22).
- RF-44 (sin secciones): el mensaje pasa a "Todavía no tenés secciones habilitadas. Pedile acceso a quien administra el
  sistema (un superadministrador)."

### Documentación

- RF-45: `AGENTS.md` ("Estado"), `docs/desarrollo.md` y `/build` (migraciones nuevas, políticas de Storage y
  `build/manifest.md`) reflejan la gestión del catálogo.

## Reglas de negocio

- RN-01: Sin stock numérico: disponibilidad Sí/No por producto y por variante (spec 18-19, tienda-publica).
- RN-02: Categorías administradas en base, nunca en código (spec 15).
- RN-03: Permisos validados en servidor en cada página y acción, no solo ocultando botones (spec 11).
- RN-04: Precio y oferta mayores a 0; la oferta, menor al precio (D-07 de admin-acceso y vista actual).
- RN-05: Editar, deshabilitar o eliminar productos o variantes no altera el historial de pedidos (snapshots).
- RN-06: Un producto con pedidos no se elimina, solo se deshabilita (spec 14 y 100).
- RN-07: El costo es dato interno: nunca llega a la tienda pública (D-01).
- RN-08: La tienda muestra solo productos publicados, activos y de categoría activa (comportamiento actual).
- RN-09: Los slugs de productos y categorías no cambian después del alta.
- RN-10: Precio, oferta y costo solo con el permiso Precios correspondiente (D-07).
- RN-11: Ganancia = precio − costo; margen sobre venta = ganancia / precio × 100 (spec 16).

## Contratos y datos conocidos

- La tienda pública lee `catalog_products`, `categories` y `product_variants`; sus rutas (`/tienda`,
  `/producto/<slug>`, `?categoria=<slug>`) no cambian. Si se amplía `catalog_products`, no expone el costo.
- El contrato público de `/checkout` no cambia; solo se completa `unit_cost_snapshot` al crear el pedido.
- `products.image_path` es hoy la foto principal; el Planificador decide cómo convive con las fotos adicionales sin
  romper la tienda ni los pedidos existentes.
- Migraciones existentes no se editan; todo cambio de esquema va en migraciones nuevas, con RLS en toda tabla nueva.
  Tablas y columnas en snake_case en inglés.

## Casos borde y manejo de errores

- Nombre de categoría o SKU repetido: mensaje junto al campo; no se guarda.
- Precio o oferta 0, negativo o no numérico; oferta mayor o igual al precio: mensaje junto al campo.
- Precio menor al costo: aviso con confirmación (RF-17).
- Producto sin foto: se usa la imagen genérica existente.
- Subida de foto fallida a mitad de camino: no queda un archivo huérfano asociado ni el producto a medias; mensaje amigable.
- Categoría deshabilitada mientras alguien edita un producto de esa categoría: al guardar se pide elegir una activa.
- Intento de eliminar un producto con pedidos o una categoría con productos: se rechaza con el mensaje de RF-24 / RF-28.
- Dos personas editan el mismo producto: gana el último guardado (sin bloqueo); comportamiento No definido más allá de eso.
- Planilla vacía, sin encabezados, con encabezados desconocidos, codificación no UTF-8 o separador no reconocido:
  mensaje claro, no se aplica nada.
- Petición forjada sin permiso (por ejemplo, cambio de precio sin Precios → Editar): el servidor la rechaza, no cambia
  nada y no muestra detalles técnicos.
- Supabase o Storage no disponibles: mensaje amigable en español; el detalle técnico al log sin datos sensibles.

## Restricciones técnicas ya decididas

- Una sola app; el admin vive en `/admin`.
- `SUPABASE_SERVICE_ROLE_KEY` solo en servidor y solo nombrada en `lib/supabase/admin.ts`.
- Fotos en el bucket existente `product-images` (público, 5 MB, JPEG/PNG/WebP).
- Carga masiva solo CSV, sin dependencias nuevas (D-03).
- Cambios de esquema solo por migración nueva; RLS en toda tabla nueva.
- Sin dependencias nuevas sin aprobación del IA Maker.

## Criterios de aceptación

- [ ] CA-01: Con Productos → Ver, `/admin/productos` lista productos con foto, nombre, categoría, precio, disponible,
  estado y marcas; en 375 px se ve como cards. Sin el permiso, el menú no muestra Productos y la URL muestra "No tenés
  permiso para ver esta sección".
- [ ] CA-02: Buscador y filtros (RF-02) funcionan sin mayúsculas ni acentos y quedan en la URL; "Todos" excluye
  deshabilitados.
- [ ] CA-03: Las acciones rápidas cambian disponibilidad, publicación, destacado y precio sin abrir el producto, y la
  tienda pública refleja el cambio.
- [ ] CA-04: Un usuario con Productos → Crear y Precios → Crear da de alta un producto con nombre, categoría, precio,
  costo, 3 fotos, variantes y "Más datos"; aparece en la tienda si está publicado, con la galería en el detalle.
- [ ] CA-05: Con costo 1000 y precio 1500 se muestra "Ganás por unidad: $500" y "33 % del precio" (redondeo a definir
  por el Planificador); con precio 800 aparece el aviso de pérdida de $200 y solo guarda si se confirma.
- [ ] CA-06: El costo no aparece en ninguna respuesta ni página de la tienda pública ni para un rol sin Precios → Ver.
- [ ] CA-07: Un pedido creado desde el checkout guarda `unit_cost_snapshot` con el costo del producto (nulo si no tiene).
- [ ] CA-08: Cambiar precio, oferta o costo desde el formulario, la acción rápida y la planilla genera entradas en
  "Historial de precios" con persona, fecha, campo, antes y después.
- [ ] CA-09: Un rol con Productos → Editar sin Precios → Editar ve el precio como solo lectura y el servidor rechaza un
  cambio de precio enviado directamente; sin Precios → Ver no ve costo, margen ni historial; sin Precios → Crear no
  puede crear productos.
- [ ] CA-10: Se rechazan foto de 6 MB, archivo PDF y sexta foto; reordenar cambia la principal en la tienda; quitar una
  foto borra el archivo del bucket.
- [ ] CA-11: Variantes: se agregan, reordenan y marcan no disponibles; si todas están no disponibles el producto se
  muestra "Sin disponibilidad"; no se aceptan valores repetidos.
- [ ] CA-12: Deshabilitar saca el producto de la tienda y lo muestra en "Deshabilitados"; rehabilitar lo restituye.
  Un producto sin pedidos se elimina definitivamente (con sus fotos); uno con pedidos muestra el mensaje de RF-24.
- [ ] CA-13: SKU repetido (con otras mayúsculas o espacios) se rechaza con "Ya existe un producto con ese SKU".
- [ ] CA-14: Categorías: alta con emoji, renombrar sin cambiar el slug, subir/bajar cambia el orden en la tienda,
  deshabilitar avisa la cantidad de productos y los oculta, rehabilitar los muestra, eliminar con productos se rechaza.
- [ ] CA-15: Planilla con separador `;` y UTF-8 con BOM (guardada por Excel en español) y otra con `,` sin BOM se
  procesan igual; números "12.500,50" y "12500" se interpretan bien.
- [ ] CA-16: La vista previa muestra altas, actualizaciones y errores por fila; nada cambia hasta confirmar; se aplican
  solo las filas válidas; celda vacía no modifica el dato; `sin oferta` quita la oferta; SKU repetido en el archivo y
  categoría inexistente son errores de fila.
- [ ] CA-17: Las filas con cambios de precio de un usuario sin Precios → Editar se marcan como error y no se aplican.
- [ ] CA-18: Cada operación de RF-37 deja registro en `audit_logs`.
- [ ] CA-19: RLS habilitado en las tablas nuevas; el rol anónimo no puede escribir en catálogo ni Storage ni leer el
  costo o el historial de precios (pgTAP).
- [ ] CA-20: La búsqueda pública encuentra productos por autor, editorial e ISBN.
- [ ] CA-21: `/admin/login` muestra la tarjeta centrada en 375 px y 1280 px, con el logo de la diana y "Librería Blanco"
  una sola vez.
- [ ] CA-22: En Usuarios y Roles las acciones de cada fila tienen la misma altura, estilo y alineación.
- [ ] CA-23: Los campos de contraseña de RF-42 tienen el botón de ojo operable con teclado, con nombre accesible que
  cambia entre "Mostrar contraseña" y "Ocultar contraseña", sin enviar el formulario.
- [ ] CA-24: El inicio del superadministrador muestra su rol, "Acceso total", cantidades de usuarios y roles activos y
  accesos con contexto; un rol con solo Productos → Ver ve únicamente el acceso a Productos con sus cifras.
- [ ] CA-25: Un rol sin módulos ve el mensaje de RF-44.
- [ ] CA-26: Formularios usables en celular (una columna, botones táctiles), navegables con teclado, con etiquetas en
  todos los campos; advertencia al salir con cambios sin guardar.
- [ ] CA-27: `/build` y `build/manifest.md` con las migraciones y pasos nuevos; `AGENTS.md` y `docs/desarrollo.md`
  actualizados.
- [ ] CA-28: `pnpm typecheck`, `pnpm test`, `pnpm build`, pgTAP y `pnpm test:e2e` en verde; la tienda pública, la
  compra como invitado y el acceso administrativo siguen funcionando.

## Fuera de alcance

- Stock numérico, stock mínimo, movimientos de inventario, alertas (spec 18-19).
- Tags, subcategorías, precio por variante y variantes de más de un atributo.
- Fotos y variantes por planilla; importación en formato .xlsx; exportación del catálogo.
- Pantalla de consulta de la auditoría.
- Señales automáticas (más vistos, más buscados, más vendidos) y bloques nuevos de la home (spec 12, 82).
- Promociones y descuentos más allá del precio de oferta (spec 32).
- Pedidos, clientes, configuración del comercio y dashboard de ventas (admin-pedidos).
- Mercado Pago, ARCA.

## Dependencias y recursos

- `resources/` — Sin recursos adjuntos.
- `docs/referencia/LIBRERIA_BLANCO_MASTER_SPEC_v0.4.md` secciones 12-19, 48, 60, 72, 89-93, 98-100.
- `docs-features/tienda-publica/task.md` y `docs-features/admin-acceso/task.md` (decisiones vigentes).
- Requiere Supabase local (Docker) para pgTAP y e2e.

## Preguntas pendientes

Ninguna.

Puntos completados durante el relevamiento a partir de la spec y las decisiones vigentes, aprobados por el
responsable (D-10): filtros de la lista (RF-02), prioridad de destacados (RF-07), slug fijo de productos (RF-09), variantes y
disponibilidad rápida (RF-03, RF-14, RF-15), rehabilitar con el estado de publicación anterior (RF-23), columnas de la
planilla, celda vacía y `sin oferta` (RF-31), aplicación parcial de filas válidas (RF-32), auditoría del catálogo
(RF-37), autor/editorial/ISBN en el detalle público (RF-38), cifras del inicio (RF-43) y texto del mensaje sin
secciones (RF-44).

## Decisiones aprobadas

- 2026-12-05 · D-01 (1A): costo opcional, cargado con el permiso Precios; la pantalla calcula ganancia y margen sobre
  venta; aviso al guardar si el precio de venta es menor al costo ("Vas a perder $X por unidad. ¿Guardar igual?",
  spec 100); el costo nunca se expone en la tienda pública; el pedido guarda el costo en `order_items.unit_cost_snapshot`
  para la rentabilidad de admin-pedidos.
- 2026-12-05 · D-02 (2A): historial de cambios de precio, oferta y costo (quién, cuándo, valor anterior y nuevo),
  incluidos los de la carga masiva; sección colapsable "Historial de precios" en la edición del producto.
- 2026-12-05 · D-03 (3A + condición): carga masiva por CSV con plantilla descargable; alta de productos nuevos y
  actualización de existentes identificados por SKU; vista previa con errores por fila y nada se aplica hasta confirmar;
  sin fotos ni variantes por planilla; sin dependencias nuevas. El CSV acepta separador `;` y `,` y codificación UTF-8
  con o sin BOM (Excel en español guarda con `;`).
- 2026-12-05 · D-04 (1A): hasta 5 fotos por producto, ordenables; la primera es la principal (card y carrito); el
  detalle del producto en la tienda muestra todas con miniaturas; límites del bucket (5 MB, JPG/PNG/WebP); quitar una
  foto borra el archivo de Storage.
- 2026-12-05 · D-05 (2A): campos opcionales nuevos ISBN, código de barras, autor y editorial en "Más datos" (marca y
  SKU ya existen); sin tags ni subcategorías; la búsqueda pública suma autor, editorial e ISBN.
- 2026-12-05 · D-06 (3A): con Productos → Eliminar/Anular se deshabilita y rehabilita (el deshabilitado sale de la
  tienda y queda en el admin bajo el filtro "Deshabilitados"); eliminación definitiva solo si el producto nunca estuvo
  en un pedido, con confirmación, borrando también sus fotos; si tiene pedidos se muestra "Este producto tiene ventas
  registradas. Podés ocultarlo de la tienda, pero no eliminar su historial." Publicado (`is_published`) y deshabilitado
  (`is_active = false`) son estados distintos.
- 2026-12-05 · D-07 (1A): crear producto exige Productos → Crear y Precios → Crear; Precios → Ver muestra costo,
  ganancia, margen e historial (sin él se ven precio y oferta, que son públicos); Precios → Editar cambia precio, oferta
  y costo (incluida la acción rápida y las columnas de precio de la planilla); con Productos → Editar sin Precios →
  Editar el precio es de solo lectura; filas de planilla con cambios de precio sin permiso se rechazan.
- 2026-12-05 · D-08 (2A): SKU opcional en el formulario y único cuando se carga (sin distinguir mayúsculas ni espacios
  de los extremos); la planilla exige SKU en cada fila; un producto sin SKU solo se edita desde el formulario.
- 2026-12-05 · D-09 (3A): categorías con nombre, emoji opcional y orden (subir/bajar); slug generado al crear y fijo;
  se puede deshabilitar con productos, avisando "N productos dejarán de verse en la tienda", y rehabilitar; eliminar
  solo si no tiene productos.
- 2026-12-05 · D-10 (aprobación del responsable): task aprobada tal cual, incluidos los puntos completados desde la
  spec (RF-02, RF-03, RF-07, RF-09, RF-14, RF-15, RF-23, RF-31, RF-32, RF-37, RF-38, RF-43 y RF-44).

## Aprobación

Relevado con el IA Maker el 2026-12-05 y aprobado tal cual por el responsable del proyecto el 2026-12-05.
La firma del input (`node tsoft-kit/scripts/estado.mjs firmar admin-catalogo input`) la registra el responsable en su
terminal; sin esa firma el Orquestador no arranca.
