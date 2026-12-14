# Documentación técnica — Librería Blanco

Este documento describe el sistema reconstruido de la rama `rehacer`, contrastado al 14 de diciembre de 2026 contra `bd308ad` y sus 19 migraciones. Consolida las decisiones técnicas de las funcionalidades implementadas para que puedan consultarse desde el repositorio, sin depender de documentación local no versionada. Excluye los cambios en curso de `fix/devoluciones-ui` y el alcance pendiente de `factura-a-control-fiscal`.

La presencia de una integración en el código no acredita su habilitación en un ambiente. Mercado Pago está limitado a pruebas; ARCA apunta a homologación; la entrega de correos depende de la configuración y verificación del proveedor. Producción todavía corresponde a la versión anterior, según el estado registrado en [Infraestructura](infraestructura.md).

## Índice

1. [Visión general y alcance](#1-visión-general-y-alcance)
2. [Arquitectura y organización](#2-arquitectura-y-organización)
3. [Modelo de datos](#3-modelo-de-datos)
4. [Seguridad y permisos](#4-seguridad-y-permisos)
5. [Flujos técnicos](#5-flujos-técnicos)
6. [Integraciones y configuración](#6-integraciones-y-configuración)
7. [Pruebas y validación](#7-pruebas-y-validación)
8. [Despliegue y migraciones](#8-despliegue-y-migraciones)
9. [Decisiones y limitaciones](#9-decisiones-y-limitaciones)
10. [Glosario](#10-glosario)
11. [Fuentes y mantenimiento](#11-fuentes-y-mantenimiento)

## 1. Visión general y alcance

Librería Blanco reúne comercio electrónico y administración en una única aplicación web. La tienda permite buscar productos, elegir variantes, armar un carrito y comprar como invitado. El panel privado permite operar catálogo, pedidos, clientes, solicitudes de arrepentimiento, usuarios, roles, configuración y facturación opcional.

El comprador no crea una cuenta. Supabase Auth se utiliza para el personal administrativo; los compradores se registran como clientes comerciales en PostgreSQL. El retiro se coordina por WhatsApp. El pago operativo de base es la transferencia bancaria con envío manual del comprobante por WhatsApp; también está implementado Checkout Pro de Mercado Pago para pruebas.

| Área | Capacidades implementadas |
|---|---|
| Tienda | Inicio, categorías, búsqueda, filtros, orden, paginación, detalle y galería, contacto y preguntas frecuentes. |
| Compra | Carrito persistente en navegador, checkout como invitado, datos fiscales opcionales, creación idempotente, confirmación por token y botón de arrepentimiento. |
| Catálogo administrativo | Productos, categorías, variantes de un atributo, fotos, precios, ofertas, costos privados, historial e importación CSV. |
| Operación | Estados e historial de pedidos, clientes, atención de arrepentimientos, devoluciones, métricas y pausa de compras. |
| Administración | Login, contraseñas temporales, usuarios, roles, permisos y auditoría transaccional. |
| Facturación | Previsualización, reserva, emisión y conciliación ARCA en homologación; representación privada imprimible con QR. |
| Pagos y avisos | Intentos y webhook de Mercado Pago de prueba; avisos de pedido nuevo con Resend. |

Quedan fuera el stock cuantitativo, el registro de compradores, el cálculo y contratación de envíos, las variantes de múltiples atributos, las notas de crédito y la habilitación de cobros reales de Mercado Pago. Las devoluciones de dinero se realizan manualmente; Mercado Pago puede confirmar y cerrar el registro administrativo cuando aporta evidencia completa del reintegro del pago principal.

## 2. Arquitectura y organización

### 2.1. Plataforma

La aplicación usa Next.js 16 con App Router, React 19, TypeScript estricto y Tailwind CSS v4. Node 22 es el entorno documentado para desarrollo. pnpm administra dependencias y scripts; [package.json](../package.json) declara los rangos de versiones y [pnpm-lock.yaml](../pnpm-lock.yaml) fija su resolución.

Supabase aporta PostgreSQL, Auth y Storage. La aplicación accede mediante `@supabase/supabase-js` y `@supabase/ssr`; no utiliza un ORM. Las validaciones compartidas son funciones propias sobre entradas `unknown`, sin biblioteca de esquemas adicional.

```mermaid
flowchart TD
    visitante[Comprador] --> tienda[Next.js: tienda pública]
    personal[Personal administrativo] --> proxy[proxy.ts: refresco de sesión]
    proxy --> panel[Next.js: páginas y acciones privadas]
    tienda --> carrito[Carrito: localStorage]
    tienda --> casos[services: casos de uso y validación]
    panel --> guardas[lib/auth: sesión y permisos]
    guardas --> casos
    casos --> publico[Cliente Supabase con clave pública y RLS]
    casos --> privado[Cliente de servicio: solo servidor]
    publico --> postgres[(PostgreSQL)]
    privado --> postgres
    guardas --> auth[Supabase Auth]
    privado --> storage[Supabase Storage]
    tienda --> wa[Enlaces de WhatsApp]
    casos --> mp[Mercado Pago de prueba]
    mp --> webhook[POST /api/mercado-pago/webhook]
    webhook --> casos
    casos --> arca[WSAA y WSFEv1: homologación]
    casos --> despues[after: aviso de pedido nuevo]
    despues --> resend[Resend]
```

La separación por capas permite validar y probar reglas sin depender del navegador ni del framework. Las operaciones que necesitan atomicidad o control de concurrencia terminan en funciones de PostgreSQL.

| Ubicación | Responsabilidad |
|---|---|
| `app/(store)/` | Rutas públicas, composición de páginas, metadatos y acciones de compra. El grupo no forma parte de la URL. |
| `app/admin/` | Acceso y panel privado; cada página y acción exige autorización. |
| `app/api/` | Route handlers; actualmente contiene el receptor del webhook de Mercado Pago. |
| `components/store/`, `components/admin/`, `components/shared/` | Presentación e interacción; reciben proyecciones de datos acordes con cada permiso. |
| `services/` | Casos de uso, consultas y adaptadores de persistencia. Algunos servicios puros reciben dependencias para probar reglas sin conexiones reales. |
| `lib/auth/`, `lib/supabase/` | Sesión, autorización y clientes de acceso a Supabase. |
| `lib/validations/`, `types/`, `utils/` | Validación compartida, contratos tipados y cálculos o transformaciones puras. |
| `lib/arca/`, `lib/mercado-pago/`, `lib/notificaciones-mail/` | Protocolos, firma, cálculo fiscal, QR y plantillas de integraciones. |
| `supabase/migrations/` | Definición SQL versionada: tablas, restricciones, RLS, vistas, funciones y triggers. |
| `build/` | Procedimientos y configuración por ambiente, referenciados desde su manifiesto. |

### 2.2. Renderizado, acciones y sesión

Las páginas son Server Components por defecto. Los Client Components resuelven formularios interactivos, carrito, galería, navegación y consulta del estado de pago. Las Server Actions reciben entradas no confiables, vuelven a validarlas y devuelven resultados serializables. El checkout no se implementa como una API REST separada.

El cliente de servidor de Supabase lee `cookies()` de forma asíncrona. Las lecturas de la tienda se realizan por petición; el panel declara `force-dynamic`. `params` y `searchParams` se resuelven como promesas donde corresponde. La configuración actual no habilita `cacheComponents` ni una caché persistente del catálogo. `cache()` de React evita lecturas repetidas dentro de una misma petición, por ejemplo para compartir producto entre página y metadatos.

`proxy.ts` actúa sobre `/admin/:path*`: refresca la sesión con Supabase y puede redirigir al login si no hay cookie. La autorización efectiva sucede después, en `lib/auth/sesion.ts`, mediante `getUser()` y la lectura vigente de perfil, rol y permisos. Un layout o un menú oculto no reemplaza esa verificación.

Los datos faltantes o los errores esperados se traducen a estados amigables. Los límites `error.tsx` cubren errores no controlados. Las señales internas de navegación/renderizado de Next se propagan con `unstable_rethrow` donde corresponde para no convertirlas en errores de acceso.

### 2.3. Rutas y estado

| Ruta o grupo | Uso técnico |
|---|---|
| `/`, `/tienda`, `/producto/[slug]`, `/contacto`, `/faq` | Lecturas públicas sujetas a RLS. |
| `/tienda?q=...&categoria=...&orden=...&pagina=...` | Estado de búsqueda y filtros en URL; no existe `/categoria/[slug]`. |
| `/carrito`, `/checkout` | Carrito local y confirmación mediante Server Actions. |
| `/compra-exitosa?token=...` | Proyección mínima del pedido y pago; no permite consultar por número correlativo. |
| `/arrepentimiento` | Registro de solicitud y entrega de constancia. |
| `/manifest.webmanifest` | Manifest de instalación de la tienda. El Route Handler responde el JSON; el enlace se declara únicamente en metadata del layout `(store)`. |
| `/admin/login`, `/admin/cambiar-contrasena`, `/admin/salir` | Autenticación y ciclo de contraseña administrativa. |
| `/admin/productos`, `/admin/categorias`, `/admin/productos/planilla` | Gestión de catálogo, precios, fotos e importación. |
| `/admin/pedidos`, `/admin/clientes`, `/admin/arrepentimientos`, `/admin/devoluciones`, `/admin/configuracion` | Operación comercial. |
| `/admin/usuarios`, `/admin/roles` | Gestión del acceso. |
| `/admin/facturas`, `/admin/facturas/[pedidoId]`, `/admin/facturas/[pedidoId]/imprimir` | Consulta, emisión y representación fiscal privada. |
| `/api/mercado-pago/webhook` | POST de notificaciones firmado; runtime Node.js. |

El servidor no conserva el carrito en memoria ni exige afinidad entre instancias. El navegador usa `localStorage` con la clave `lb-carrito-v1`, valida su contenido al recuperarlo y sincroniza cambios entre pestañas. Los datos personales del checkout no forman parte de las líneas del carrito.

Los tokens visuales se concentran en `app/globals.css`. Las fuentes se descargan durante el build con `next/font/google` y se autoalojan. Las imágenes de producto usan `next/image` sin optimización del proveedor (`unoptimized`).

## 3. Modelo de datos

### 3.1. Convenciones y catálogo

Las tablas de negocio viven en `public`, con nombres en inglés y `snake_case`. Predominan claves UUID; historiales y catálogos de permisos también emplean identidades numéricas. Los importes comerciales se guardan en `numeric(12,2)`; los cálculos monetarios de aplicación usan centavos enteros cuando corresponde. Las fechas operativas son `timestamptz`; los períodos comerciales y la fecha fiscal se interpretan en `America/Argentina/Buenos_Aires`.

| Tabla | Propósito y relaciones |
|---|---|
| `categories` | Categorías con slug único, emoji, orden y estado activo. Una categoría agrupa productos. |
| `products` | Identidad, categoría, textos, SKU, precio, oferta, foto principal, publicación, disponibilidad, destacados y novedades. Incluye autor, editorial, ISBN, código de barras e IVA. |
| `product_variants` | Opciones de un único atributo por producto, con disponibilidad y orden propios. Referencia a `products` con borrado en cascada. |
| `product_images` | Galería ordenada, path y texto alternativo. `products.image_path` conserva la primera foto como imagen principal. |
| `product_image_uploads` | Reservas de subida por administrador/sesión, path generado, verificación del objeto y cola de descarte. Estados `PENDING` y `DELETE`. |
| `product_costs` | Un costo interno por producto; separado físicamente de la tabla pública de productos. |
| `product_price_history` | Cambios por campo de precio, oferta y costo, con valor anterior, nuevo, responsable y fecha. |
| `settings` | Fila única `id = 1`: identidad y contacto del comercio, portada, textos de WhatsApp/retiro, transferencia, pausa de compra y versión. Su contenido es de lectura pública. |

SKU y nombre de categoría tienen índices únicos normalizados. Las alícuotas admitidas son `21`, `10.5` y `0`, con `21` como valor predeterminado. La tienda no muestra el IVA del producto. El costo nunca se agrega a `products`: esa tabla admite lectura anónima directa y no sería suficiente omitir una columna en la interfaz.

### 3.2. Compra y operación

| Tabla | Propósito y relaciones |
|---|---|
| `customers` | Compradores invitados, únicos por email normalizado. Contacto, datos fiscales y versión. `auth_user_id` es opcional y no se usa para exigir registro al comprador. |
| `orders` | Pedido de un cliente, número correlativo, token público aleatorio, clave idempotente única, totales, medio de pago, estado, fechas, motivo de cancelación y versión. Guarda contacto y datos fiscales propios de esa compra. |
| `order_items` | Líneas del pedido con referencias opcionales al catálogo y snapshots de nombre, SKU, variante, precio, costo e IVA. Cantidad entre 1 y 99; subtotal coherente con precio y cantidad. |
| `order_status_history` | Transiciones con estado anterior/nuevo, fecha, motivo y origen. Las manuales tienen actor; las automáticas de Mercado Pago tienen referencia del proveedor. |
| `order_refunds` | Una devolución total por pedido pagado cancelado. Conserva importe y medio del pedido, estado `PENDING`/`DONE`, creador y evidencia de cierre manual o de Mercado Pago. RLS habilitada, sin acceso de cliente. |
| `withdrawal_requests` | Número ingresado, email, motivo y constancia. La atención agrega nota, responsable, fecha y vínculo al pedido cotejado en servidor. |

`order_number_seq` genera números `LB-...` desde 1001. El correlativo no es una credencial de consulta y no debe interpretarse como numeración fiscal ni como una secuencia sin huecos.

Una compra nueva inserta el cliente si su email no existe; no sobrescribe un cliente existente. Cada pedido conserva el contacto y la información fiscal ingresados en ese momento. Una edición administrativa posterior del cliente no reescribe los snapshots históricos.

Las referencias de `order_items` al producto y variante se anulan si esos objetos se eliminan, pero los snapshots permanecen. El flujo administrativo impide eliminar productos con pedidos. `unit_cost_snapshot = null` significa costo desconocido; `0` es un costo conocido igual a cero.

### 3.3. Acceso y auditoría

| Tabla | Propósito y relaciones |
|---|---|
| `roles` | Roles con código, nombre y estado. `SUPER_ADMIN` es un rol de sistema protegido. |
| `permissions` | Catálogo de permisos por módulo y acción. Actualmente contiene 31 combinaciones válidas, incluida `ORDERS:REFUND`. |
| `role_permissions` | Relación entre roles y permisos. |
| `admin_profiles` | Perfil vinculado por ID a `auth.users`, con rol, estado y marca de cambio obligatorio de contraseña. |
| `audit_logs` | Acción, entidad, responsable y datos acotados del cambio; forma parte de las transacciones administrativas auditadas. |

Las contraseñas pertenecen a Supabase Auth, no a tablas de negocio. Los roles y usuarios administrativos se deshabilitan; no se eliminan desde el panel.

### 3.4. Integraciones

| Tabla | Propósito y relaciones |
|---|---|
| `arca_invoices` | Una factura lógica por pedido, emisor, punto de venta, tipo/número, estado, payload fiscal persistido, CAE, vencimiento y total. |
| `arca_invoice_items` | Detalle por ítem del pedido: alícuota original/aplicada, neto, IVA, exento y subtotal. |
| `arca_invoice_attempts` | Intentos de emisión con numeración reservada, payload, resolución y confirmación previa a un reintento. |
| `arca_access_tickets` | Ticket WSAA por emisor, servicio y huella del certificado: token, firma, vencimiento, obtención y reserva de renovación con propietario, versión y plazo. RLS y acceso exclusivo de servidor; la clave privada no se persiste. Token y firma no tienen cifrado adicional de aplicación. |
| `mp_payment_attempts` | Intentos numerados por pedido, preferencia, enlace de sandbox, pago asociado, estado y fechas. Un índice parcial impide más de un intento abierto por pedido. |
| `mp_webhook_events` | Eventos deduplicados por `event_key`, recurso, estado del proveedor, resultado de procesamiento y relaciones que pueden completarse al conciliar. |
| `mp_payment_incidents` | Aprobación tardía, devolución, contracargo, reclamo, diferencias de importe/moneda, pago real, pendiente sobre cancelado, pago adicional o evidencia de reintegro insuficiente/ausente. Conserva referencia al pedido/intento, importe y moneda cuando están disponibles. |
| `mail_notification_settings` | Fila privada de configuración de correo: casilla interna, remitente, activación del correo al cliente y versión independiente de `settings`. |

No hay una tabla de cola, historial de entrega ni bandeja de reenvío de correo. Los eventos de Mercado Pago y los intentos ARCA sí se persisten porque participan en la conciliación de operaciones externas.

### 3.5. Relaciones principales

El diagrama resume cardinalidades; no reemplaza las restricciones completas de las migraciones. `auth_users` representa `auth.users`. Los archivos físicos viven en Storage y se relacionan por path con el catálogo.

```mermaid
erDiagram
    categories ||--o{ products : agrupa
    products ||--o{ product_variants : ofrece
    products ||--o{ product_images : muestra
    products ||--o| product_costs : tiene
    products ||--o{ product_price_history : registra
    admin_profiles ||--o{ product_image_uploads : reserva
    admin_profiles o|--o{ product_price_history : cambia
    customers ||--o{ orders : realiza
    auth_users o|--o{ customers : vinculo_opcional
    orders ||--|{ order_items : contiene
    products o|--o{ order_items : referencia_historica
    product_variants o|--o{ order_items : referencia_opcional
    orders ||--o{ order_status_history : transiciona
    admin_profiles o|--o{ order_status_history : actor_manual
    orders o|--o{ withdrawal_requests : cotejo
    admin_profiles o|--o{ withdrawal_requests : atiende
    auth_users ||--o| admin_profiles : identifica
    roles ||--o{ admin_profiles : asigna
    roles ||--o{ role_permissions : contiene
    permissions ||--o{ role_permissions : integra
    admin_profiles o|--o{ audit_logs : ejecuta
    orders ||--o| order_refunds : reintegra
    mp_payment_attempts o|--o{ order_refunds : pago_principal
    admin_profiles ||--o{ order_refunds : registra
    orders ||--o| arca_invoices : factura
    arca_invoices ||--o{ arca_invoice_items : detalla
    order_items ||--o{ arca_invoice_items : origina
    arca_invoices ||--o{ arca_invoice_attempts : intenta
    admin_profiles ||--o{ arca_invoices : crea
    admin_profiles ||--o{ arca_invoice_attempts : solicita
    orders ||--o{ mp_payment_attempts : cobra
    orders o|--o{ mp_webhook_events : identifica
    mp_payment_attempts o|--o{ mp_webhook_events : concilia
    orders ||--o{ mp_payment_incidents : registra
    mp_payment_attempts o|--o{ mp_payment_incidents : relaciona
    settings {
        smallint id PK
        boolean purchase_enabled
        integer version
    }
    mail_notification_settings {
        smallint id PK
        boolean customer_email_enabled
        integer version
    }
```

### 3.6. Vistas y exposición pública

`catalog_products` es una vista con `security_invoker = true`: consulta con los privilegios del llamador y conserva la RLS de las tablas subyacentes. Une producto y categoría y calcula precio efectivo, oferta válida, disponibilidad según variantes, búsqueda sin acentos y nombre para ordenar. Incluye autor, editorial e ISBN; la búsqueda los contempla. La vista también tiene `vat_rate`, aunque la proyección de la tienda no lo solicita. No contiene costo ni historial de precios.

`admin_products_view` usa el mismo modo de seguridad, pero sus privilegios están restringidos a `service_role`. Facilita búsquedas y filtros del panel sin incluir el costo; este se consulta por separado cuando el permiso lo permite.

La RLS pública permite leer categorías activas y productos publicados, activos y con categoría activa. Las variantes y las filas de galería dependen de la visibilidad del producto. Un producto visible sin disponibilidad puede seguir apareciendo para consulta.

`settings` admite lectura pública de toda su fila, incluidos los datos de transferencia. Aunque la interfaz los presenta en la confirmación de compra, no son información privada de base. La casilla interna de notificaciones se guarda en una tabla diferente justamente para evitar su exposición. La vista pública tampoco es la única vía de lectura: `products` tiene permiso `SELECT` directo sujeto a RLS; omitir un campo en una vista no lo vuelve confidencial.

## 4. Seguridad y permisos

### 4.1. Límites de confianza

El navegador aporta datos de contacto, identificadores y cantidades; no decide precio vigente, disponibilidad, total ni autorización. Las mismas funciones de validación pueden ejecutarse en cliente para informar errores, pero el servidor siempre las repite.

Los clientes de Supabase se separan por capacidad:

| Cliente | Credencial y alcance |
|---|---|
| `lib/supabase/client.ts` | Cliente de navegador con clave pública; sujeto a RLS. Se usa, entre otros casos, para Auth y subidas firmadas. |
| `lib/supabase/server.ts` | Cliente SSR con clave pública y cookies; sujeto a RLS. Lee catálogo/configuración y verifica Auth. |
| `lib/supabase/admin.ts` | Cliente de servicio sin persistencia ni refresco de sesión; omite RLS. Solo servidor, protegido con `import "server-only"`. |

`SUPABASE_SERVICE_ROLE_KEY` se lee exclusivamente en el último módulo. Los servicios de compra, administración, facturación, pagos y notificaciones lo consumen sin entregar la credencial ni sus objetos de cliente al navegador. Dado que la clave omite RLS, las guardas de aplicación, los privilegios SQL y las verificaciones del actor en RPC son esenciales.

Las tablas privadas de clientes, pedidos, RBAC, auditoría, costos, reservas, facturación, pagos y configuración de correo tienen RLS habilitada y privilegios públicos revocados. Iniciar sesión administrativa no concede acceso directo a esas tablas desde `authenticated`: la gestión pasa por el servidor.

### 4.2. Sesión y ciclo de acceso

Cada página y Server Action administrativa comprueba usuario de Auth, perfil activo, rol activo, cambio de contraseña pendiente y permisos actuales. La verificación se comparte dentro de la petición mediante `cache()` de React. Una falla transitoria se muestra como error recuperable; no se confunde con una sesión inexistente ni provoca por sí sola su cierre.

Las contraseñas temporales obligan a completar el cambio antes de operar. Si Auth invalida una sesión al restablecerla, el usuario debe ingresar nuevamente. Un formulario abierto antes del cambio vuelve a pasar por las guardas y no puede mutar datos con un contexto obsoleto.

El registro público de Auth debe estar deshabilitado y la contraseña mínima configurada en ocho caracteres. El primer superadministrador se crea mediante el [procedimiento de inicialización](../build/2026-12-04-admin-acceso/03-crear-primer-superadministrador.md). Las operaciones que combinan Auth y PostgreSQL tienen orden y compensaciones en el servicio; no forman una transacción distribuida única.

### 4.3. RBAC

El catálogo vigente contiene siete módulos con `VIEW`, `CREATE`, `EDIT`, `DELETE` (28 combinaciones), Pedidos agrega `REFUND` y Facturación contiene `VIEW`, `CREATE`: 31 permisos. Las acciones distintas de Ver implican Ver dentro del mismo módulo. La existencia de una celda en el catálogo no significa que haya una pantalla para todas sus acciones. `ORDERS:REFUND` se etiqueta «Cancelar pedidos pagados y registrar devoluciones» y se asigna inicialmente solo a `SUPER_ADMIN`.

| Módulo | Código | Uso efectivo principal |
|---|---|---|
| Productos | `PRODUCTS` | Ver, crear, editar, deshabilitar/rehabilitar y eliminar productos según la acción autorizada. |
| Precios | `PRICES` | Consultar costos, rentabilidad e historial; autorizar precios/costo en altas y modificaciones. |
| Categorías | `CATEGORIES` | Lectura, alta, edición/orden y gestión de estado o eliminación. |
| Pedidos | `ORDERS` | `VIEW`: pedidos, arrepentimientos y devoluciones; `EDIT`: confirmar transferencia, finalizar y atender; `DELETE`: cancelar pedidos sin pago; `REFUND`: cancelar pedidos pagados y registrar devoluciones. |
| Clientes | `CUSTOMERS` | Consultar resumen/historial acotado y editar contacto/datos fiscales con `EDIT`. |
| Configuración | `SETTINGS` | Ver y editar secciones comerciales y de correo con `VIEW`/`EDIT`. |
| Usuarios y roles | `USERS_ROLES` | Gestión administrativa sujeta a límites de escalamiento. |
| Facturación | `INVOICES` | `VIEW`: consultar, previsualizar e imprimir; `CREATE`: emitir y conciliar. No existen Editar/Eliminar fiscal. |

Reglas que requieren especial atención:

- Un alta de producto exige Productos Crear y Precios Crear. En una actualización, los cambios de precio/oferta requieren Precios Editar; enviar una clave de costo exige ese permiso aunque el valor coincida, para evitar inferir costos mediante la respuesta.
- Costos y ganancia de pedidos requieren simultáneamente `ORDERS:VIEW` y `PRICES:VIEW`. El servidor evita consultar o serializar esas columnas para quien no los posee.
- `ORDERS:VIEW` permite ver los snapshots fiscales del comprador y la alícuota histórica de los ítems; no permite acceder a facturas, emitirlas ni imprimirlas.
- `CUSTOMERS:VIEW` alcanza para resumen e historial acotado del cliente. Abrir el detalle completo del pedido requiere `ORDERS:VIEW`.
- Facturación funciona con `INVOICES:VIEW` aun sin `ORDERS:VIEW`. Sus proyecciones excluyen costos y contacto no necesario; payloads e intentos crudos no se entregan a componentes cliente.
- Un administrador no puede asignar permisos fuera de su alcance ni gestionar usuarios con atribuciones que lo excedan. `SUPER_ADMIN` es inmutable y no puede dejarse al sistema sin el último superadministrador activo.

### 4.4. Funciones SQL y auditoría

Las RPC de acceso, catálogo, operación, correo y facturación ARCA usan `SECURITY INVOKER` con `search_path` vacío y ejecución limitada a `service_role`. En particular, la migración de correcciones deja `admin_cancel_order`, `admin_refund_complete` y `admin_order_transition` como invoker. Las RPC de ticket ARCA y las funciones principales de registro/estado de Mercado Pago son `SECURITY DEFINER`; `mp_pagos_abiertos_por_email`, `mp_vencer_intento_sin_pago` y `mp_registrar_pago_real` son invoker. También se restringe su ejecución a servidor y se fija `search_path` vacío. El estado final debe evaluarse después de todas las migraciones y por firma: no todas las funciones de una integración comparten modo de seguridad.

RPC relevantes del circuito actual (el SQL y las firmas completas viven únicamente en las migraciones):

| Funciones | Contrato y alcance |
|---|---|
| `admin_cancel_order` | Actor, pedido, versión, código/motivo, confirmación, solicitud opcional y snapshot de intentos MP. Bloquea pedido, coordina fiscal/pagos y persiste cancelación, devolución y atención vinculada. |
| `admin_refund_complete` | Actor, devolución y referencia de 1 a 200 caracteres; cierre manual de `PENDING` a `DONE`, con `ORDERS:REFUND`. |
| `order_refund_mp_close` | Cierre automático con pedido, intento, pago principal, importe, moneda y referencia verificados; uso interno del procesamiento de MP. |
| `mp_registrar_pago` | Firma vigente de ocho argumentos: evento, pago, referencia externa, estado, importe, moneda, detalle y monto reintegrado. La firma anterior de seis argumentos fue eliminada. |
| `mp_registrar_incidencia` | Firma vigente de siete argumentos: evento, tópico, incidencia, pago, estado, importe y moneda; sin sobrecarga anterior de cinco argumentos. |
| `mp_pagos_abiertos_por_email`, `mp_vencer_intento_sin_pago` | Consulta privada de abiertos por email; liberación con comparación de `updated_at`, sin pago asociado y con antigüedad suficiente o pedido cancelado. |
| `mp_estado_publico` | Lectura de proyección acotada por token, invocada desde servidor; no concede acceso directo al navegador. |
| `arca_ticket_reservar`, `arca_ticket_guardar`, `arca_ticket_liberar` | Renovación coordinada por identidad, propietario y versión. La lectura del ticket la hace el servidor sobre la tabla privada. |

Las funciones administrativas reciben el actor obtenido de la sesión verificada y vuelven a comprobar sus atribuciones. Las escrituras auditadas insertan `audit_logs` en la misma transacción: si falla esa auditoría, se revierte el cambio. La auditoría usa datos acotados; no registra contraseñas, secretos ni costo en el JSON general de cambios del producto. El cierre de una devolución confirmado por Mercado Pago permite actor nulo únicamente en la acción específica de sistema. El historial de precios y costos es privado y separado.

La confirmación automática de Mercado Pago se registra en `order_status_history` con origen `MERCADO_PAGO`, referencia de pago y sin actor humano. Los eventos e incidencias del proveedor se conservan en sus tablas específicas. No existe una pantalla general de auditoría ni un historial persistente de envíos de correo. Las reservas y limpiezas de fotos no generan por sí mismas una entrada en `audit_logs`.

### 4.5. Datos sensibles, enlaces y archivos

La confirmación pública entrega número, importe y estado acotado según el medio; no expone contacto, datos fiscales, CAE, costos ni filas completas. El token UUID aleatorio es una capacidad de consulta por posesión del enlace: no vence actualmente. La página declara `noindex` y política `no-referrer`.

Las URLs configurables se validan: enlaces internos para la portada, HTTPS para enlaces externos que lo requieren y números normalizados para WhatsApp. Las plantillas de correo escapan texto. El QR fiscal se genera localmente, sin enviar datos a un servicio generador externo.

Los errores visibles son amigables. `utils/errores.ts` registra contexto y mensaje con `console.error`, no el objeto completo; los llamadores deben evitar incluir secretos o información personal en esos mensajes. Correo usa códigos constantes de error. No hay una plataforma adicional de observabilidad ni garantía de registro ante terminación abrupta del proceso.

El bucket `product-images` es público: conocer el path permite acceder al archivo. La RLS de las filas del catálogo no convierte en privado un objeto de ese bucket. No corresponde almacenar allí comprobantes de transferencia ni documentación de clientes.

## 5. Flujos técnicos

### 5.1. Consulta de catálogo

`services/catalogo.ts` aplica filtros y orden en PostgreSQL sobre `catalog_products`. Cada palabra de búsqueda genera una condición `ilike`; se normalizan acentos y mayúsculas y se escapan los comodines del usuario. Se realiza un conteo exacto y luego una consulta de página con los mismos filtros, a razón de 24 productos por página. El slug sirve como desempate estable.

El precio efectivo es la oferta si existe y es menor que el precio de lista. En productos con variantes, la disponibilidad efectiva depende de que haya alguna variante disponible; en productos simples se toma `products.is_available`. La lectura de producto oculto o inexistente termina en 404. La página de detalle evita iniciar streaming con un fallback antes de resolver esa condición.

### 5.2. Checkout idempotente

1. El navegador genera una `claveSolicitud` UUID para el checkout y la reutiliza en reintentos. Envía contacto, datos fiscales opcionales y líneas con producto, variante, cantidad y precio visto.
2. La Server Action valida el formulario y el campo trampa, limita el carrito a 50 líneas distintas y exige cantidades enteras entre 1 y 99. Comprueba pausa y WhatsApp configurado.
3. El servicio relee productos y variantes con el cliente público sujeto a RLS. Verifica que la variante corresponda al producto y recalcula disponibilidad, precio, subtotales y total.
4. Si hay faltantes o cambios de precio, devuelve `cambios` con las líneas actualizadas y no crea el pedido. El comprador revisa y reconfirma.
5. `services/compra-datos.ts` invoca `create_order` con los datos ya validados y calculados por el servidor.
6. La RPC resuelve cliente, pedido e ítems en una transacción, conserva snapshots y verifica suma de líneas, subtotal y total. Devuelve `order_number`, `public_token`, `total` y `ya_existia`.
7. La acción programa correo solo si `ya_existia = false`. Para transferencia devuelve el token; para Mercado Pago inicia o recupera la preferencia del intento persistido.

La firma histórica de seis argumentos crea transferencias. La sobrecarga de siete incorpora `p_payment_method` y reserva el primer intento de Mercado Pago en la misma transacción. Reutilizar una clave con otro medio de pago se rechaza.

La unicidad de `orders.client_request_id` y `ON CONFLICT` evitan pedidos duplicados por solicitudes concurrentes. Solo la solicitud que inserta devuelve `ya_existia = false`. Los clientes se resuelven por email normalizado sin sobrescribir sus datos anteriores.

La RPC no vuelve a obtener el precio público: confía en el servicio de servidor que lo calculó, comprueba coherencia y obtiene costo/IVA para los snapshots desde las tablas. Por eso no puede concederse su ejecución al navegador. Existe una ventana entre la lectura del catálogo y la inserción: no se mantiene un bloqueo de catálogo durante todo el checkout.

Para transferencia, `/compra-exitosa` presenta datos bancarios, retiro y el enlace de WhatsApp para adjuntar manualmente el comprobante. La aplicación no sube ni verifica ese comprobante. Abrir el enlace de confirmación no vacía por sí mismo un carrito nuevo.

### 5.3. Pedidos, concurrencia y métricas

```mermaid
stateDiagram-v2
    [*] --> NEW: creación
    NEW --> CONFIRMED: transferencia manual o webhook aprobado
    CONFIRMED --> COMPLETED: finalización administrativa
    NEW --> CANCELLED: cancelación con motivo
    CONFIRMED --> CANCELLED: cancelación con motivo
    COMPLETED --> [*]
    CANCELLED --> [*]
```

`admin_order_transition` bloquea la fila, compara la versión recibida y valida la transición. Si otra operación la modificó, responde conflicto. Confirmar fija `payment_confirmed_at`; finalizar fija `completed_at`; cancelar requiere entre 1 y 1000 caracteres de motivo. Los estados terminales no se reabren. La confirmación manual se limita a transferencia.

El cambio de estado, el incremento de versión y el historial se guardan de forma atómica. Mercado Pago incrementa la versión y agrega historial con triggers al confirmar automáticamente. La cancelación se realiza con `admin_cancel_order`; la antigua `admin_order_transition` rechaza cancelaciones pagadas y pedidos de Mercado Pago que requieren conciliación. La función exige una confirmación, motivo enumerado, versión vigente y permisos comprobados en servidor y base. Las facturas reservadas, inciertas, en revisión o autorizadas siguen bloqueando la cancelación.

Un pedido pagado crea una única fila privada en `order_refunds`, con estado `PENDING`, importe y medio leídos del pedido. `ORDERS:REFUND` inicialmente se asigna solo a `SUPER_ADMIN`; puede asignarse a otros roles desde Roles. El cierre manual guarda responsable, fecha y referencia, y no altera los intentos ni incidencias de Mercado Pago.

Para cancelar un pedido de Mercado Pago, el servidor consulta de nuevo todos sus pagos. Si la API falla o deja intentos abiertos, la operación se bloquea. La RPC compara bajo bloqueo la huella de intentos observada con la persistida y determina el pago principal mediante la referencia de la transición que confirmó el pedido. Si la referencia falta o es ambigua, requiere revisión. Un pago adicional no puede cerrar la devolución asociada al principal.

El cierre automático de Mercado Pago exige pago e intento principal coincidentes, moneda ARS, referencia e importe reintegrado verificado mayor o igual al importe registrado. En la respuesta de pago se toma `transaction_amount_refunded`; `transaction_amount` solo representa el cobro original. Un reintegro parcial genera `refund_shortfall`; la evidencia ausente/incorrecta genera `refund_evidence_missing`. El adaptador actual de reclamos/contracargos envía importe y moneda nulos: aunque SQL contempla `reimbursed` sobre el principal en `charged_back`, ese canal no cierra automáticamente una devolución en la integración actual. Un contracargo en `in_process` o `settled` tampoco la cierra. El detalle del pedido conserva el cierre; `/admin/devoluciones` lista únicamente pendientes, con paginación. Los pedidos pagados cancelados antes de esta migración no reciben filas retroactivas.

El despliegue requiere aplicar en orden `20261215130000_cancelaciones_devoluciones.sql` y `20261215140000_cancelaciones_correcciones.sql`. Ambos pasos y sus verificaciones por ambiente se describen en [infraestructura](infraestructura.md) y en el [manifiesto de build](../build/manifest.md). Las migraciones no se aplican desde la aplicación.

Clientes y configuración usan también control optimista por versión; las RPC devuelven la nueva versión directamente. La configuración de correo tiene su propio contador.

Las métricas asignan ventas por fecha de pago en Buenos Aires, considerando pedidos confirmados/finalizados y excluyendo cancelados. El ranking agrega variantes por producto. La ganancia usa costo histórico por ítem y distingue cobertura completa, parcial o no calculable; no reemplaza costos desconocidos por cero. Los históricos sin fecha de pago se identifican para no atribuirles una fecha inventada.

### 5.4. Arrepentimiento

La acción pública valida número de pedido, email y motivo opcional, guarda la solicitud y genera una constancia `ARR-XXXXXXXX` con azar criptográfico y reintento acotado ante colisión. La respuesta pública es equivalente exista o no el pedido, para evitar enumerar compras.

En el panel, la atención permite únicamente `PENDING → ATTENDED`. El vínculo se coteja con número y email. Desde una solicitud coincidente se puede abrir el pedido con el motivo de arrepentimiento preseleccionado. Al cancelar desde esa ruta, la cancelación, la devolución y la atención se guardan juntas; un fallo mantiene la solicitud pendiente. También se puede atender con nota sin cancelar, guardando el vínculo si el cotejo sigue vigente.

### 5.5. Catálogo, fotos e importación

Las escrituras de catálogo pasan por funciones `admin_catalog_*`, que verifican permisos, restricciones y auditoría. Precio bajo costo requiere confirmación explícita sobre el precio efectivo. El historial registra cambios por campo. Los slugs se generan en SQL; las variantes existentes conservan su ID al editarse.

Las fotos siguen un circuito específico:

1. El servidor valida permiso, tipo y tamaño y reserva un path canónico generado en base.
2. Emite una URL firmada con `upsert: false`; el navegador sube directamente a Storage.
3. El servidor resuelve la reserva del mismo actor y verifica la firma de los primeros bytes JPEG/PNG/WebP, tamaño y etag.
4. Al asociar la foto, la función SQL comprueba que el objeto no haya cambiado respecto de lo verificado. No acepta un path arbitrario como autoridad.
5. Las fotos descartadas pasan a una cola de borrado. La limpieza oportunista usa `after()`; las reservas pendientes de más de tres horas pueden barrerse en acciones posteriores.

El límite es de cinco fotos por producto, cinco reservas por sesión y diez pendientes por persona; cada archivo admite hasta 5 MB. La vigencia efectiva de la URL firmada debe confirmarse por ambiente; el umbral de limpieza no define esa vigencia.

La importación admite CSV UTF-8 con separador `;` o `,`, hasta 500 filas y 512 KB. Vista previa y aplicación vuelven a interpretar el archivo y comparar contra el catálogo; no conservan una sesión de importación en memoria. El SKU identifica actualizaciones; los repetidos dentro del archivo se marcan como error en todas sus apariciones. Se aplican lotes de 50 con subtransacción por fila: los errores no revierten otras filas válidas.

Los permisos se comprueban por fila y por lote. Confirmar la importación acepta las advertencias de pérdida mostradas en la vista previa. Repetir un archivo idéntico informa filas sin cambios. No se importan fotos, variantes ni archivos XLSX.

### 5.6. Facturación ARCA opcional

`services/arca-facturacion.ts` coordina cálculo, persistencia y servicios SOAP. La emisión es manual, independiente del éxito de checkout y del pago. Se consideran pedidos `CONFIRMED` o `COMPLETED` con fecha de pago, datos fiscales y snapshots válidos.

La selección implementada usa factura A para receptores responsables inscriptos o monotributistas cuando el emisor es responsable inscripto, B para consumidor final/exento y C como alternativa con emisor monotributista. Son reglas del módulo implementado; su validación operativa se realiza en homologación. Los ajustes de alícuota quedan en el detalle fiscal y no reescriben el catálogo ni el snapshot original del pedido.

El flujo de emisión es:

1. Verificar `INVOICES:CREATE`, configuración del emisor y datos del pedido; recalcular importes en centavos y comprobar que el total fiscal coincida con el pedido.
2. Obtener un ticket WSAA mediante TRA firmado como CMS con certificado y clave privada. El ticket se persiste en `public.arca_access_tickets`, identificado por CUIT, servicio `wsfe` y huella SHA-256 del certificado. La clave privada no se almacena. El acceso está limitado al servidor mediante `service_role`.
3. Consultar `FECompUltimoAutorizado` en WSFEv1.
4. Reservar numeración e intento en PostgreSQL, con bloqueo por serie emisor/punto de venta/tipo y sobre el pedido. No se mantiene una transacción SQL abierta durante la llamada de red.
5. Solicitar CAE con `FECAESolicitar`. Persistir autorización, CAE, vencimiento y detalle, o conservar un resultado rechazado/incierto según la respuesta y su consulta.
6. Ante ambigüedad, consultar `FECompConsultar` y comparar tipo, punto, número, fecha, documento e importes con el payload persistido antes de dar por autorizado el comprobante.

La solicitud `FECAEDetRequest` incluye `CondicionIVAReceptorId`, obtenido de la condición fiscal guardada para el receptor. El mapeo implementado en `lib/arca/comprobante.ts` es responsable inscripto `1`, exento `4`, consumidor final `5` y monotributista `6`; un dato nulo/ausente toma consumidor final. Una condición sin código reconocido se rechaza antes de llamar a WSFE. `consultarCondicionesIvaReceptor(ticket, cuit, fetcher)` consulta `FEParamGetCondicionIvaReceptor` para comprobar el catálogo disponible en homologación; es una operación de diagnóstico y no participa en la emisión.

Cuando WSFE rechaza un comprobante, la resolución conserva tanto `Errors` como `Observaciones` con sus códigos y mensajes. El servidor registra `[arca.emitir] ARCA rechazó el comprobante:` con el motivo sanitizado, sin token, firma ni datos personales del receptor. El historial integrado (`86ce89b`, `9f91a68`, merge `42264d7`) registra que el 12/12/2026, después de agregar `CondicionIVAReceptorId`, una factura B obtuvo autorización en homologación y el ticket persistido se reutilizó desde otro despliegue. Es evidencia histórica informada, no una nueva ejecución ni una habilitación productiva.

Los estados persistidos de factura son `reserved`, `uncertain`, `authorized`, `rejected`, `requires_review` y `absent`. Los intentos también distinguen `occupied`. Un timeout no equivale a rechazo ni autoriza otra emisión. Una ausencia solo se registra con evidencia concluyente del mismo intento y numeración; un reintento posterior a ausencia o numeración ocupada exige nueva confirmación. Una resolución tardía no puede liberar una reserva posterior.

Cancelación y reserva fiscal bloquean primero la misma fila de pedido. No se cancela si hay factura o intento activo reservado, incierto o en revisión, ni con factura autorizada. Si la cancelación gana la carrera, la reserva ve el pedido cancelado y falla; si la reserva gana, la cancelación encuentra el bloqueo fiscal. Una factura autorizada requiere el futuro circuito de nota de crédito.

La persistencia de tickets permite reutilizarlos entre procesos y despliegues. PostgreSQL coordina la renovación con una reserva de 30 segundos y control de propietario y versión. Cada llamada HTTP a WSAA tiene timeout de 15 segundos; se intenta renovar cuando quedan diez minutos o menos de vigencia. Si WSAA devuelve HTTP 500 con `faultcode` `coe.alreadyAuthenticated`, se relee la fila y se reutiliza el ticket aún vigente. La aceptación de un ticket nuevo antes del vencimiento anterior depende de WSAA. Si no hay un ticket vigente recuperable, el resultado fiscal es `ticket_arca_ya_vigente`. Los logs de solicitud y fallo omiten token, firma, certificado, CUIT y huella.

Los clientes WSAA/WSFE actuales usan endpoints de homologación y plazos de 15 segundos por llamada. Se rechazan XML con declaraciones de entidades/DOCTYPE y se validan respuestas WSFE. No existe selección automática de endpoints productivos por cargar credenciales distintas.

La lista de pendientes de facturar es informativa y no activa emisión: filtra pedidos pagados confirmados/finalizados sin autorización ni estados fiscales activos, y pagina después de determinar elegibilidad. Puede consultarse sin configuración ARCA. La preparación o emisión sin CUIT/punto de venta devuelve un estado específico de falta de configuración.

Para imprimir o guardar PDF desde el navegador, la ruta privada verifica sesión, permiso, autorización completa y QR. `lib/arca/qr-comprobante.ts` construye el JSON v1 desde datos fiscales persistidos, lo codifica en Base64 y genera la imagen localmente con `qrcode`. Valida concordancia de numeración, total, documento y CAE. Si falla, no se entrega una representación fiscal incompleta. No hay PDF público ni envío automático de factura por WhatsApp.

### 5.7. Mercado Pago Checkout Pro de prueba

La integración mantiene transferencia. El panel de Mercado Pago puede emitir credenciales de prueba con prefijo `APP_USR-`. El servidor admite los tokens `TEST-` y exige `MP_MODO_PRUEBA=true` para admitir `APP_USR-`. Antes de crear una preferencia consulta `GET /users/me` y exige la etiqueta `test_user` en la cuenta vendedora. Comparte el resultado por token durante cinco minutos en cada proceso. Si falta la etiqueta o la consulta falla, bloquea la creación.

El cliente HTTP de servidor crea una preferencia en ARS por el total persistido del pedido y usa el ID del intento como `external_reference` y `X-Idempotency-Key`. Entrega el enlace HTTPS validado de Mercado Pago que corresponde a la credencial, `sandbox_init_point` con `TEST-` e `init_point` con `APP_USR-` de un vendedor de prueba verificado. Al reintentar con `APP_USR-`, vuelve a consultar la preferencia guardada por ID y actualiza cualquier enlace anterior.

Antes de crear otra preferencia, busca una existente por referencia. Si hay más de una coincidencia o la búsqueda es incompleta, conserva incertidumbre. Los intentos abiertos `creating`, `pending` y `uncertain` se reutilizan; un reintento elegible después de rechazo/fallo pertenece al mismo pedido. No se crea a ciegas otra preferencia para resolver un resultado ambiguo.

La creación del primer intento ocurre junto con el pedido. Un bloqueo por email y las verificaciones de servidor impiden abrir otra compra mientras haya un pago Mercado Pago abierto para ese contacto. Con cualquiera de los dos medios, el checkout muestra el número de pedido y un enlace para retomarlo solo cuando coincide el email normalizado. La respuesta contiene únicamente el número y el token público del pedido.

Al consultar el estado del pedido o comprobar si el email tiene un pago abierto, el servidor puede liberar intentos `creating`, `pending` o `uncertain` que tengan al menos 30 minutos y carezcan de pago asociado. Primero busca por referencia externa y procesa los pagos encontrados con las reglas del webhook. Solo con una búsqueda exitosa y vacía pasa el intento a `failed`. La RPC verifica nuevamente la antigüedad y que el intento no haya cambiado durante la consulta. La operación se hace a demanda, sin cron. Un pedido nuevo queda reintentable y el vencimiento local no cancela una preferencia que ya exista en Mercado Pago.

En pedidos cancelados, el checkout concilia de inmediato por email, incluso si el pago ya figura como aprobado. Si falta el webhook, la conciliación puede detectar una devolución o un contracargo y retirar ese bloqueo. Un pago aprobado sigue bloqueando ante una búsqueda vacía, fallida o incompleta y nunca vence por antigüedad. El pedido sigue cancelado.

La RPC de consulta también registra incidencias por pago y tipo (`late_approval` o `cancelled_pending`) sin duplicarlas. Se conserva `live_payment` para revisar pagos reales. El responsable debe consultar la referencia en el detalle administrativo y verificar el estado en Mercado Pago antes de resolver el reclamo.

En ambos medios de compra, el resultado `pago-pendiente` incluye `pedidoCancelado: true` solo para un pedido cancelado con pago asociado pendiente o aprobado. El aviso enlaza al pedido y abre WhatsApp con la plantilla general del comercio y el número de pedido. Si falta un número válido, enlaza a `/contacto`.

El webhook implementa esta secuencia:

1. Resolver tema e ID del recurso. Los temas soportados son `payment`, `topic_claims_integration_wh` y `topic_chargebacks_wh`; los demás se acusan sin procesar.
2. Verificar `x-signature` y `x-request-id` con HMAC-SHA256 sobre el manifiesto canónico y comparación de tiempo constante. Una firma inválida devuelve 401.
3. Consultar el recurso en la API de Mercado Pago con la credencial privada. El cuerpo recibido no es autoridad para importe ni aprobación.
   Si el recurso trae `live_mode: true`, solo se permite la confirmación con un vendedor de prueba verificado. En los demás casos se registra una incidencia `live_payment` para revisión manual. Si el intento no se puede asociar, queda un evento `live_payment_unmatched`.
4. Procesar la RPC bajo bloqueos de pago, pedido e intento; deduplicar el evento, comprobar referencia, moneda ARS e importe exacto.
5. Si el pago está aprobado y el pedido sigue `NEW`, confirmar una sola vez con fecha de pago, versión e historial de origen Mercado Pago. Un error de procesamiento devuelve 503 para permitir reentrega del proveedor.

Los estados de intento son `creating`, `pending`, `uncertain`, `rejected`, `approved`, `refunded`, `charged_back` y `failed`. El procesamiento evita retroceder estados por notificaciones obsoletas. El timestamp forma parte de la firma; el verificador actual no aplica una ventana adicional de antigüedad, por lo que la deduplicación persistente también es relevante.

Si el comprador cambia de medio dentro del mismo checkout, Mercado Pago puede devolver varios IDs para la misma `external_reference`. Tras un rechazo o cancelación del pago, o con el intento en `failed`, otro ID aprobado, pendiente o en proceso puede reemplazar al anterior. Un pendiente del mismo ID rechazado sigue siendo obsoleto. Los estados `pending`, `approved`, `refunded` y `charged_back` protegen al principal frente a otros IDs. La devolución sigue vinculada al pago que confirmó el pedido.

Si el reemplazo pendiente encuentra otro intento abierto sin pago, la RPC cierra ese otro intento como `failed` para respetar el índice de un solo abierto. Si ese otro intento ya tiene pago, conserva el nuevo como `additional_payment`; una aprobación posterior puede procesarse. El resumen público (`mp_estado_publico`) y el administrativo (`intentoEfectivoMercadoPago`) priorizan un intento con pago en `approved`/`refunded`/`charged_back`, luego uno abierto y finalmente el de mayor número: un rechazo posterior no oculta el cobro principal.

Para recuperar pedidos que quedaron en `NEW`, abrir la página pública de estado después de aplicar `20261215150000_mp_pago_tras_rechazo.sql`. La conciliación consulta la API por intento y vuelve a procesar cada pago. Si la misma clave quedó como `additional_payment`, la RPC comprueba pago, estado, intento, importe y moneda bajo bloqueo antes de admitir el reemplazo. Marca la incidencia como `resolved` y, al confirmar, registra `confirmed` en el evento original. Las reentregas posteriores de esa clave no duplican el historial. Un pedido cancelado conserva su estado y genera `late_approval`.

Aprobaciones tardías, pagos adicionales, devoluciones, contracargos, reclamos y diferencias de importe/moneda se registran como incidencias. No reabren ni cancelan automáticamente el pedido. Las incidencias recibidas antes de poder asociar el pago quedan como eventos sin vincular y pueden conciliarse cuando llega su relación.

El retorno de Checkout Pro conserva el token de pedido y consulta estado al servidor. Los parámetros de retorno o el éxito mostrado por el navegador no confirman el pago. La página del pedido de Mercado Pago indica que el retiro se coordina una vez aprobado el pago. El detalle administrativo presenta medio, estado, intentos, historial e incidencias con permiso de pedidos.

### 5.8. Avisos por email

El envoltorio de persistencia del checkout programa `notificarPedidoNuevo(token)` con `after()` solo para una inserción nueva. El correo representa la creación del pedido, no la confirmación de su pago. Esto aplica también al pedido de Mercado Pago antes de completarse su cobro.

El servicio relee snapshots y configuración. Prioriza la casilla interna privada; si está vacía, utiliza `settings.email`. Si la casilla elegida es inválida o el envío falla, no prueba otro destinatario. El correo al comprador se envía únicamente con su interruptor habilitado, apagado por defecto.

Las audiencias habilitadas se ejecutan independientemente y en paralelo con un plazo de cinco segundos cada una. Se produce HTML y texto plano, sin costos internos. `SITE_URL` valida el origen de enlaces administrativos; no se toma del encabezado `Host` del comprador. Un origen inválido omite el enlace absoluto y registra un código, sin impedir por sí solo el aviso.

Sin `RESEND_API_KEY` no se crea el cliente ni se intenta el envío. Los fallos detectados no alteran el pedido ni la respuesta de compra. La idempotencia evita reprogramación por repetir el checkout, pero no ofrece entrega exactamente una vez: no hay cola durable, reenvíos ni recuperación. El timeout tampoco asegura cancelar una solicitud que Resend ya haya aceptado. Una terminación abrupta puede perder aviso y log. No se envía correo adicional por pago aprobado.

### 5.9. Pausa de compra

`settings.purchase_enabled`, inicialmente `true`, controla nuevas compras. La disponibilidad efectiva además requiere WhatsApp válido. La UI conserva el carrito y muestra la pausa; el servicio vuelve a comprobarla y `create_order` bloquea la fila de configuración antes de insertar.

En SQL, la búsqueda de una clave idempotente existente precede al control de pausa, para poder resolver una operación ya persistida sin crear otra. La acción de checkout también tiene comprobaciones previas de pausa y catálogo: esa garantía de la RPC no equivale a un endpoint público de recuperación que omita las validaciones del servicio. La pausa no revierte pedidos ni pagos ya iniciados.

### 5.10. Experiencia mobile

Por debajo de 768 px, `NavegacionInferior` ofrece Inicio, Tienda, Carrito, WhatsApp configurado y Más; oculta pie y botón flotante. Más es un diálogo con gestión de foco y cierre. Los filtros de categoría son deslizables y producto, carrito y checkout tienen acciones inferiores. `app/globals.css` reserva espacio para las barras, áreas seguras y campos/avisos; `visualViewport` ajusta el desplazamiento al teclado. La comprobación del teclado y la instalación en dispositivos reales sigue siendo complementaria a Playwright.

`/manifest.webmanifest` declara inicio `/`, modo `standalone` e iconos de 192/512 px; el layout de tienda enlaza el manifest. No hay service worker ni funcionamiento offline implementado. La posibilidad de agregar a inicio depende del navegador y del dispositivo.

## 6. Integraciones y configuración

Los nombres siguientes describen el contrato del código; los valores se cargan por ambiente fuera del repositorio. [Infraestructura](infraestructura.md) registra responsables, separación entre Production/Preview/local y pendientes operativos. No se deben copiar claves, certificados, contraseñas ni valores reales a documentación o logs.

| Variable | Visibilidad | Uso |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Pública | Origen de Supabase correspondiente al ambiente. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Pública | Acceso sujeto a RLS y Auth. |
| `SUPABASE_SERVICE_ROLE_KEY` | Servidor, secreta | Operaciones privadas mediante `lib/supabase/admin.ts`. |
| `RESEND_API_KEY` | Servidor, secreta | Envío de avisos por Resend. |
| `SITE_URL` | Servidor | Origen canónico de enlaces del correo; HTTPS salvo loopback local. |
| `ARCA_CUIT` | Servidor | Identidad fiscal del emisor. |
| `ARCA_PUNTO_VENTA` | Servidor | Punto de venta usado al reservar y emitir. |
| `ARCA_EMISOR_CONDICION` | Servidor | Responsable inscripto o monotributista; el código usa responsable inscripto por defecto. |
| `ARCA_CERTIFICATE_PEM` | Servidor, material de credencial | Certificado de homologación WSAA. |
| `ARCA_PRIVATE_KEY_PEM` | Servidor, secreta | Clave privada para firmar el TRA. |
| `MP_TEST_ACCESS_TOKEN` | Servidor, secreta | Credencial de prueba para API de Mercado Pago. |
| `MP_MODO_PRUEBA` | Servidor | Habilita el prefijo `APP_USR-` con el valor exacto `true`. |
| `MP_WEBHOOK_SECRET` | Servidor, secreta | Validación HMAC de notificaciones. |
| `MP_WEBHOOK_URL` | Servidor | Dirección HTTPS pública del receptor de notificaciones. |
| `MP_RETURN_URL_BASE` | Servidor | Base HTTPS para formar el retorno con token del pedido. |

`NEXT_PUBLIC_WHATSAPP_NUMBER` no se usa como fuente de datos de la tienda. WhatsApp, alias/CBU, textos, datos comerciales y portada se administran en `settings`. Remitente, destinatario interno e interruptor de correo al cliente viven en `mail_notification_settings` y se editan desde Configuración.

Las integraciones se realizan desde servidor salvo los enlaces de WhatsApp y la subida directa mediante firma. WhatsApp no tiene API conectada: abrir un enlace no acredita que el mensaje o comprobante se haya enviado. No se procesan tarjetas en la aplicación; Checkout Pro las recibe en su entorno externo.

La validación de variables de Supabase ocurre al pedir el cliente. Esto permite compilar sin conexión configurada y mostrar estados amigables al consultar rutas sin configuración. Una variable modificada en Vercel necesita un nuevo deployment; en desarrollo requiere reiniciar el proceso cuando corresponda.

## 7. Pruebas y validación

### 7.1. Capas de pruebas

| Suite | Ubicación y alcance | Ejecución |
|---|---|---|
| Vitest | `tests/unit/`: validación, cálculo, permisos, servicios con dependencias simuladas, firma, plantillas, QR y guardas documentales/SQL. | `pnpm test` |
| pgTAP | `supabase/tests/database/`: RLS, grants, restricciones, funciones, auditoría, snapshots, concurrencia lógica y estados. | `pnpm supabase:test` |
| Playwright | `tests/e2e/`: flujos públicos y administrativos, datos locales, privacidad, acciones forzadas y comportamiento en distintas resoluciones. | Tandas con `--workers=1`, según Desarrollo local. |
| Playwright mobile | `mobile-chromium`: ejecuta únicamente `experiencia-mobile.spec.ts` en viewport de 360 × 800 px. | `corepack pnpm test:e2e --project=mobile-chromium --no-deps --workers=1` |
| TypeScript | Contratos y tipos estrictos de toda la aplicación. | `pnpm typecheck` |
| Build | Compilación de producción y resolución de rutas/componentes. | `pnpm build` |

Los conteos de pruebas de entregas anteriores son históricos y no certifican `bd308ad`. En esta actualización documental no se ejecutaron suites de aplicación ni llamadas a proveedores; el total vigente y el resultado de una regresión completa quedan **a confirmar** con su revisión y selección de proyectos. Las correcciones recientes tienen casos en Vitest, pgTAP y Playwright, incluidos cancelaciones/devoluciones y pagos posteriores a rechazo.

Vitest utiliza entorno Node, alias `@` y un reemplazo de `server-only` exclusivo de pruebas. Los casos de ARCA y Mercado Pago simulan servicios externos; aprobarlos no acredita conectividad, credenciales ni un cobro/emisión real. El QR se comprueba también con decodificación independiente en pruebas.

### 7.2. Preparación y ejecución local

Los requisitos completos y el arranque están en [Desarrollo local](desarrollo.md). Se necesitan Node 22, pnpm, Docker Desktop y Supabase local. La persona responsable configura las variables sin versionar sus valores.

En una base local descartable, el reset aplica migraciones y carga `supabase/seed.sql`. Elimina datos y usuarios de Auth locales, incluido el primer superadministrador; debe coordinarse antes de ejecutarlo. El seed contiene ocho categorías, 29 productos visibles y tres ocultos para pruebas, variantes y configuración ficticia, sin clientes ni pedidos iniciales.

Una secuencia de verificación, con dependencias ya instaladas y Supabase local iniciado, es:

```powershell
pnpm supabase:reset
pnpm typecheck
pnpm test
pnpm supabase:test
pnpm test:e2e --project=chromium --workers=1
pnpm build
```

Chromium se instala una vez con `pnpm exec playwright install chromium`. Si pnpm no está en PATH se usa `corepack pnpm`. El build necesita red para descargar las fuentes; pgTAP y E2E requieren servicios locales disponibles.

El proyecto `mobile-chromium` valida navegación y flujos públicos en viewport mobile y excluye ese spec de `chromium` para no duplicarlo. El corte funcional responsive es menor de 768 px; la comparación desde ese ancho se cubre en la regresión de escritorio. Para pruebas visuales con poco consumo de memoria, correr mobile por separado y usar `--workers=1`.

El comando de arriba cubre la primera tanda de E2E. Para completar la regresión, ejecutar después mobile y cada proyecto de mutaciones, secuencialmente con `--no-deps --workers=1`, según la cadena completa y los comandos de [Desarrollo local](desarrollo.md). Sin `--no-deps`, seleccionar un proyecto posterior vuelve a ejecutar sus dependencias.

### 7.3. Aislamiento y cadena de E2E

`playwright.config.ts` comprueba el hostname de `NEXT_PUBLIC_SUPABASE_URL` antes de levantar el servidor: solo admite exactamente `localhost` o `127.0.0.1`. Falta de URL, formato inválido o base remota abortan sin imprimir el valor. Los helpers de datos también protegen sus accesos locales.

El proyecto `chromium` cubre la navegación general. Los proyectos de mutación establecen dependencias sucesivas: cambios en base, pedidos, arrepentimientos, envíos forzados, acceso/gestión/seguridad administrativa, catálogo, backoffice, facturas, Mercado Pago y notificaciones. Este encadenamiento es necesario porque `fullyParallel: false` dentro de un archivo no serializa por sí solo archivos distintos con múltiples workers. Al cambiar la selección de specs, debe conservarse el aislamiento entre casos que alteran los mismos datos.

Los fixtures crean recursos ficticios propios, usan emails de prueba y limpian sus IDs o restauran los datos modificados. Los casos administrativos incluyen usuarios y roles temporales; los de pagos generan intentos e incidencias ficticias. No utilizan credenciales de ARCA ni tarjetas reales.

| Variable de prueba | Efecto |
|---|---|
| `E2E_PORT` | Selecciona el puerto del servidor. |
| `E2E_FRESH_SERVER=1` | Evita reutilizar un proceso ya abierto. |
| `E2E_SIN_CONFIG=1` | Selecciona la suite sin configuración, servida con `next start`; requiere copia limpia sin variables de Supabase ni archivos de entorno locales. |

La prueba sin configuración debe realizarse en una copia aislada para no retirar configuración del entorno habitual. La revisión visual y de teclado de los flujos afectados complementa las suites, especialmente tienda móvil/escritorio, tablas administrativas y representación fiscal.

## 8. Despliegue y migraciones

### 8.1. Ambientes

La topología registrada en [Infraestructura](infraestructura.md) separa producción desde `main`, Preview de la reconstrucción y Supabase local. Preview debe usar staging; producción conserva una base con el esquema anterior. El pase de `rehacer` a producción requiere un plan de migración de datos y configuración propio: desplegar código no transforma automáticamente la base anterior.

Las variables de Supabase deben pertenecer al ámbito correcto de Vercel. La configuración local vinculada a staging tampoco autoriza operar sobre producción. Esta documentación describe el procedimiento y no certifica que los pendientes de infraestructura hayan sido completados.

### 8.2. Secuencia SQL vigente

El orden válido lo determinan los nombres de las migraciones y sus dependencias, no las fechas de las carpetas de build. Actualmente hay 19 archivos:

| Orden | Migración | Cambio principal |
|---|---|---|
| 1 | `20261202120000_tienda_catalogo.sql` | Catálogo, configuración, RLS, `unaccent` y vista pública. |
| 2 | `20261202120100_storage_product_images.sql` | Bucket de imágenes. |
| 3 | `20261203120000_carrito_checkout.sql` | Clientes, pedidos, ítems, arrepentimientos y creación transaccional. |
| 4 | `20261204120000_admin_acceso.sql` | RBAC, perfiles, auditoría y funciones de administración. |
| 5 | `20261204120100_correcciones_carrito_checkout.sql` | Restricciones de documentos y precios. |
| 6 | `20261205120000_admin_catalogo_esquema.sql` | Costos, historial, fotos, metadatos e IVA. |
| 7 | `20261205120100_admin_catalogo_funciones.sql` | Mutaciones de catálogo, subidas e importación. |
| 8 | `20261205120200_create_order_snapshots.sql` | Snapshots de costo e IVA. |
| 9 | `20261210120000_arca_facturacion.sql` | Persistencia y RPC fiscal, permisos de Facturación. |
| 10 | `20261211120000_admin_pedidos.sql` | Operación, versiones, historial, pausa y coordinación fiscal. |
| 11 | `20261212120000_notificaciones_mail.sql` | Configuración privada y RPC de correo. |
| 12 | `20261215120000_mercado_pago.sql` | Intentos/eventos/incidencias, webhook y extensión del checkout. |
| 13 | `20261215121000_mercado_pago_modo_prueba.sql` | Restricciones para Mercado Pago en modo de prueba. |
| 14 | `20261215122000_mercado_pago_ajustes_preview.sql` | Funciones privadas para consultas y vencimiento de intentos en Preview. |
| 15 | `20261215123000_arca_ticket_acceso.sql` | Persistencia privada de tickets WSAA y coordinación de renovación. |
| 16 | `20261215124000_mp_intentos_abiertos.sql` | Consulta/conciliación de cancelados e intentos sin pago que pueden liberarse. |
| 17 | `20261215130000_cancelaciones_devoluciones.sql` | Permiso REFUND, devoluciones, cancelación vinculada y evidencia MP. |
| 18 | `20261215140000_cancelaciones_correcciones.sql` | Seguridad de RPC, bloqueo por pedido y correcciones de conciliación. |
| 19 | `20261215150000_mp_pago_tras_rechazo.sql` | Reemplazo de pago rechazado, recuperación y prioridad del intento efectivo. |

El SQL vive únicamente en [supabase/migrations](../supabase/migrations). [build/manifest.md](../build/manifest.md) referencia archivos, orden, verificaciones y pasos manuales de Auth, Storage, configuración e integraciones. No se deben copiar migraciones a `/build` ni modificar una migración ya aplicada como método de actualización de ambientes; los cambios posteriores requieren una migración correctiva revisada.

El responsable revisa el destino y las migraciones pendientes, inspecciona el dry-run del procedimiento de infraestructura, aplica sin seed y verifica estructura, RLS y privilegios. Después configura variables, despliega la versión compatible y realiza los recorridos de validación del paquete correspondiente. Solo el responsable registra las ejecuciones por ambiente en el manifiesto.

### 8.3. Precauciones y discrepancias documentales

El seed es exclusivamente local. No se debe usar `supabase db push --include-seed`, `supabase db reset --linked` ni cargar manualmente el seed en bases remotas. Una carga histórica de ejemplo en staging no constituye autorización para repetirla.

La sesión de actualización del IA Maker informa 19 migraciones aplicadas en staging hasta `20261215150000_mp_pago_tras_rechazo`; no se consultó el remoto en esta revisión. Las casillas de build y las fichas históricas no prueban por sí solas el estado remoto y pueden conservar pendientes anteriores. Antes de operar hay que verificar el registro real de migraciones del ambiente. Los timestamps de archivos SQL identifican su secuencia y no acreditan la fecha de un despliegue.

Con datos reales, una reversión no consiste en borrar tablas, pedidos, intentos o auditoría. Se debe conservar la trazabilidad y preparar una corrección compatible. Los ejemplos de rollback destructivo de entregas iniciales solo describen ambientes vacíos sin actividad; no son una estrategia de recuperación productiva.

## 9. Decisiones y limitaciones

| Decisión o límite | Consecuencia técnica y operativa |
|---|---|
| Una única aplicación full-stack | Tienda y panel comparten despliegue y servicios; no hay microservicios ni backend separado. |
| Comprador sin cuenta | La recuperación pública se limita al enlace con token y a los canales de atención. No hay área de cliente autenticada. |
| Disponibilidad booleana | No se reservan unidades ni se descuenta stock numérico; la operación física se coordina fuera del sistema. |
| Snapshot por pedido | Cambios posteriores del catálogo o cliente no alteran compras anteriores. Costos/IVA faltantes no se reconstruyen con valores actuales. |
| Lectura dinámica | Los cambios aparecen en la siguiente consulta; no hay caché persistente ni búsqueda externa. La base recibe las consultas de catálogo. |
| Concurrencia por dominio | Pedidos, clientes y configuración usan versiones; dos ediciones de producto conservan el criterio de último guardado. Catálogo relee permisos por llamada/lote, con una ventana aceptada ante cambios de rol concurrentes. |
| Revalidación previa al pedido | Hay una ventana entre lectura de catálogo y escritura; una eliminación concurrente puede generar error y requerir reintento. |
| Reglas de oferta en servicios/RPC | No hay un CHECK que obligue oferta menor al precio para todos los datos históricos. Una escritura directa fuera del circuito puede eludir esa regla. |
| CSV con aplicación parcial | Las filas válidas pueden persistir aunque otras fallen. Vista previa/aplicación consultan el catálogo completo con SKU; su costo crece con el volumen. |
| Historial de precio ligado al producto | Eliminar un producto nunca vendido borra su historial por cascada. La auditoría de eliminación conserva datos acotados, sin costo. |
| Limpieza de fotos oportunista | Un archivo abandonado puede permanecer hasta otra acción posterior al umbral; no hay tarea programada de limpieza. La vigencia de la firma sigue sujeta a verificación por ambiente. |
| Mercado Pago limitado a pruebas | No habilita cobros reales. Existe Preview desde `rehacer` y conciliación activa; el resultado vigente de la matriz manual completa, incluidos reintegros, está a confirmar por ambiente. |
| ARCA en homologación | Endpoints fijados a homologación. El historial registra factura B autorizada y ticket reutilizado el 12/12; resta preparar producción y validar los demás casos fiscales por ambiente. |
| Factura opcional y manual | No se emite al comprar o pagar. No existen notas de crédito ni cancelación de factura autorizada. PDF e intercambio por WhatsApp son manuales. |
| Resend sin dominio propio verificado | El estado operativo documentado restringe las pruebas a destinatarios permitidos por la cuenta. Mantener apagado el correo al cliente hasta verificar dominio/remitente. |
| `after()` sin cola durable | Puede perderse el correo y su log. No hay garantía de entrega ni reenvío y no se avisa por pago confirmado. |
| Token público sin vencimiento | La posesión del enlace permite consultar la proyección acotada. No debe ampliarse con datos privados. |
| Supabase Free | Capacidad, pausas y recuperación dependen del plan. El pase productivo necesita una estrategia explícita de respaldo/recuperación; el código no implementa backups propios. |
| Observabilidad y gate | Hay logs de servidor y suites de pruebas. No está configurado un quality gate de formato/análisis/hooks ni una consola general de auditoría o entrega de correos. |

## 10. Glosario

| Término | Significado en este sistema |
|---|---|
| RLS | Row Level Security: políticas PostgreSQL que limitan filas según el rol de conexión. |
| RBAC | Autorización por roles y permisos de módulo/acción. |
| Service role | Credencial de servidor con capacidad de omitir RLS; requiere aislamiento y controles propios. |
| RPC | Función PostgreSQL invocada a través de Supabase. |
| Idempotencia | Repetir una solicitud con la misma clave resuelve el mismo pedido sin duplicar su creación. |
| CAS | Compare-and-swap: guardar solo si la versión enviada coincide con la actual. |
| Snapshot | Copia histórica del dato al realizar la compra o emisión. |
| Conciliación | Comparar una operación persistida con el proveedor para resolver su estado con evidencia. |
| WSAA / TRA | Servicio de autenticación de ARCA y solicitud firmada para obtener el ticket de acceso. |
| WSFEv1 / CAE | Servicio de factura electrónica y código de autorización de un comprobante. |
| Preferencia | Configuración del checkout externo asociada a un intento de Mercado Pago. |
| Webhook | Solicitud del proveedor al servidor para notificar un recurso; debe verificarse antes de aplicar cambios. |
| `after()` | Ejecución posterior a la respuesta dentro del ciclo de vida disponible de Next.js; no es una cola durable. |

## 11. Fuentes y mantenimiento

La descripción se contrastó con servicios, tipos, rutas, configuración de pruebas, las 19 migraciones y el historial integrado en `rehacer` hasta `bd308ad`. El estado remoto de staging proviene del parte operativo de la sesión del IA Maker; no se usaron credenciales ni conexiones remotas. Las tasks conservan sus requisitos aprobados como historia del alcance y agregan un estado de implementación separado.

Referencias versionadas para continuar el mantenimiento:

- [AGENTS.md](../AGENTS.md): convenciones del proyecto y límites de operación.
- [Desarrollo local](desarrollo.md): preparación, scripts, fixtures y pruebas.
- [Infraestructura](infraestructura.md): ambientes, separación de bases, variables y pendientes de despliegue.
- [Manifiesto de build](../build/manifest.md): secuencia y pasos por ambiente.
- [Migraciones SQL](../supabase/migrations): definición efectiva del esquema y seguridad acumulada.
- [Servicios](../services) y [tipos](../types): contratos y reglas implementadas.
- [Especificación de referencia](referencia/LIBRERIA_BLANCO_MASTER_SPEC_v0.4.md): alcance funcional y decisiones de producto; las entregas evolutivas implementadas deben interpretarse junto con el código vigente.

Al modificar un contrato, permiso, tabla o integración, actualizar esta documentación y el procedimiento ambiental afectado. Diferenciar siempre implementación, prueba automatizada y validación real del proveedor; registrar las cifras de pruebas junto con su corte de revisión y evidencia de ejecución.
