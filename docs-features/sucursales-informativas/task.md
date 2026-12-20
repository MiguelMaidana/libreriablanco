# Feature: Sucursales informativas

Estado: Aprobado por IA Maker  
Fecha de creación: 2026-12-20  
Última actualización: 2026-12-20  
Fecha de aprobación: 2026-12-20

## Resumen

Mostrar en la tienda pública las dos sucursales físicas de Librería Blanco (Murguiondo y Chilavert) con sus datos de
contacto y acceso a Google Maps, dejando claro que **Murguiondo es la sucursal central y el único punto de retiro de
pedidos online**. Chilavert es solo informativa: no participa en la compra, el retiro, los pedidos ni los mails.

## Problema

La web muestra un solo local (Murguiondo) y los clientes no saben que existe Chilavert. Al mostrarlo, hay que evitar que
el comprador piense que puede retirar ahí sus pedidos online.

## Objetivo

- En `/contacto` se ven las dos sucursales, cada una con nombre, dirección, teléfono, horarios, WhatsApp (opcional) y
  acceso a Google Maps; Murguiondo marcada como "sucursal central · retiro de pedidos online".
- Donde se informa el retiro de un pedido online, el texto dice claramente que el retiro es en Murguiondo, con su
  dirección.
- Los datos de Chilavert se cargan y editan en `/admin/configuracion`, sin un módulo de sucursales.

## Actores involucrados

- **Visitante / comprador** de la tienda pública: consulta las sucursales y ve dónde retirar su pedido.
- **Usuario administrativo** con permiso sobre la configuración: carga y edita los datos de ambas sucursales en
  `/admin/configuracion` (permisos actuales, sin cambios).

## Estado actual verificado

- **Una sola sucursal en el sistema.** `settings` es una tabla de fila única (`id = 1`) con `store_name`, `branch_name`,
  `address`, `phone`, `email`, `opening_hours`, `whatsapp_number`, `pickup_text`, entre otros
  (`supabase/migrations/20261202120000_tienda_catalogo.sql`; lectura pública en `services/configuracion.ts`). La fila
  inicial usa `branch_name = 'Sucursal Murguiondo'`. No hay campo de enlace a Google Maps.
- **Edición:** `/admin/configuracion` (`components/admin/FormularioConfiguracion.tsx`), con validación en
  `lib/validations/admin-pedidos.ts` y escritura versionada en la función de
  `supabase/migrations/20261211120000_admin_pedidos.sql` (claves `branchName`, `address`, `openingHours`, etc.).
- **`/contacto`** (`app/(store)/contacto/page.tsx`) muestra dirección, teléfono, horarios y email de esa única
  configuración, más el botón de WhatsApp.
- **Pie de página** (`components/store/PieDePagina.tsx`): muestra `branch_name`, dirección, teléfono y horarios de la
  única sucursal, y el copyright "© <año> <store_name> — <branch_name>".
- **Dónde se informa hoy el retiro** (ninguno nombra la sucursal en el bloque de retiro; muestran dirección y horarios):
  - checkout: sección "Retiro en el local" con `address`, `opening_hours` y `pickup_text`
    (`components/store/FormularioCheckout.tsx`);
  - compra exitosa: sección "Retiro en el local" con los mismos datos (`app/(store)/compra-exitosa/page.tsx`);
  - mails al cliente: bloque "Comprobante y retiro" (transferencia) o líneas de retiro (Mercado Pago) con `address` y
    `opening_hours`; el encabezado del mail muestra `store_name · branch_name` (`lib/notificaciones-mail/plantillas.ts`).
- **Envíos:** no existe una modalidad de envío en el checkout; solo un enlace "¿Necesitás envío?" que abre una consulta
  por WhatsApp (`components/store/FormularioCheckout.tsx`, `components/store/ContenidoCarrito.tsx`).
- **Desarrollos multisucursal previos (sección 4.3 del relevamiento):** no se encontraron en el repositorio. Búsqueda de
  `sucursal`, `chilavert`, `branch_id`, `branches` y `multisucursal` en código, migraciones, tests, `docs-features/` y
  `tsoft-dev/`, y de ramas y commits de git con "sucursal": la única dimensión de sucursal es el campo de texto
  `settings.branch_name`. No hay tablas, permisos, endpoints ni pruebas por sucursal.
- **Encabezados de seguridad:** no se encontró una Content-Security-Policy ni `X-Frame-Options` en `next.config.ts` ni en
  `proxy.ts` (relevante si se embebe un mapa).
- **Spec maestra:** pone "Múltiples sucursales" fuera del MVP y en "Fase posterior → Operación", junto a stock,
  inventario y POS (`docs/referencia/LIBRERIA_BLANCO_MASTER_SPEC_v0.4.md`, secciones 55 y 56).

## Conocimiento aportado por el IA Maker

- Hoy son dos sucursales físicas: **Murguiondo** (central) y **Chilavert**.
- Murguiondo es el único punto de retiro y de despacho de la tienda online. Chilavert solo se informa como local físico.
- El problema es que la web muestra un solo local; la gente no sabe que existe Chilavert, y no debe pensar que puede
  retirar ahí.
- Material de la feature: `resources/libreria-blanco-relevamiento-v2.md`, **secciones 3 y 4**. La sección 5
  (facturación con múltiples entidades fiscales) queda **fuera** de esta feature.

## Flujo principal

1. El visitante entra a `/contacto`.
2. Ve dos bloques de sucursal: Murguiondo primero, con la marca "sucursal central · retiro de pedidos online", y
   Chilavert.
3. En cada bloque ve nombre, dirección, teléfono, horarios, WhatsApp (si está cargado) y el acceso a Google Maps.
4. Cuando compra, en el checkout, en la compra exitosa y en los mails ve que el retiro es en Murguiondo, con su dirección.
5. El administrador carga o corrige los datos de Chilavert (y el enlace de mapa) en `/admin/configuracion`; los cambios se
   ven en la tienda.

## Requerimientos funcionales

- RF-01: `/contacto` muestra las dos sucursales, Murguiondo primero y marcada como "sucursal central · retiro de pedidos
  online".
- RF-02: Cada sucursal muestra nombre, dirección, teléfono, horarios, WhatsApp (opcional) y acceso a Google Maps.
- RF-03: Murguiondo sigue tomando sus datos de los campos actuales de `settings` (`branch_name`, `address`, `phone`,
  `opening_hours`, `whatsapp_number`).
- RF-04: Chilavert se configura con campos nuevos en la misma configuración (`settings`), editables en
  `/admin/configuracion`.
- RF-05: El texto de retiro de pedidos online indica claramente que el retiro es en Murguiondo, con su dirección.
- RF-06: Ningún paso de la compra permite elegir sucursal, y Chilavert no aparece como lugar de retiro ni de despacho.
- RF-07: Diseño mobile-first y accesible (escritorio y móvil).

## Reglas de negocio

- RN-01: Murguiondo es la sucursal central y el único punto de retiro y despacho de la tienda online.
- RN-02: Chilavert es solo informativa: no participa en checkout, pedidos, retiro, envíos ni mails.
- RN-03: El comprador nunca elige sucursal.
- RN-04: Los datos de las sucursales son configuración administrable, no texto fijo en el código.
- RN-05: Datos reales (direcciones, teléfonos) solo en la configuración del ambiente; en código, tests y documentación van
  datos de ejemplo marcados "(ejemplo)".

## Contratos y datos conocidos

- `settings` sigue siendo la fuente de datos del comercio; los campos actuales de Murguiondo no cambian de nombre ni de
  significado.
- Se agregan campos para Chilavert en `settings` mediante una migración chica (la definición exacta es del Planificador).
- Se conservan el panel administrativo único y los permisos actuales; no hay permisos ni vistas por sucursal.
- Se conservan el modelo de pedidos, catálogo y el circuito de compra; los pedidos no guardan sucursal.

## Casos borde y manejo de errores

- CB-01: Chilavert sin datos cargados → pendiente de definir (pregunta 3).
- CB-02: Una sucursal sin teléfono, horarios o WhatsApp → se muestran solo los datos cargados, sin huecos ni etiquetas
  vacías (mismo criterio que `/contacto` hoy).
- CB-03: Enlace de Google Maps con formato inválido → pendiente de definir (pregunta 2).
- CB-04: Error al leer la configuración → se mantiene el comportamiento actual de `/contacto` (pantalla de datos no
  disponibles, sin errores técnicos).

## Restricciones técnicas ya decididas

- Sin ABM de sucursales (sin crear, ordenar ni ocultar sucursales): Murguiondo usa los campos actuales de `settings` y
  Chilavert campos nuevos en la misma configuración, editables en `/admin/configuracion` (decisión del IA Maker,
  2026-12-20).
- Google Maps sin API paga.
- Las del proyecto (`AGENTS.md`): RLS, validación en navegador y servidor, cambios de esquema solo por migración.

## Criterios de aceptación

- [ ] CA-01: En `/contacto` se ven Murguiondo y Chilavert, Murguiondo primero y marcada "sucursal central · retiro de
  pedidos online", en escritorio y móvil.
- [ ] CA-02: Cada sucursal muestra nombre, dirección, teléfono y horarios cargados, el WhatsApp si existe y el acceso a
  Google Maps.
- [ ] CA-03: Un administrador con permiso edita los datos de Chilavert en `/admin/configuracion` y el cambio se ve en
  `/contacto`.
- [ ] CA-04: En checkout, compra exitosa y mails al cliente, el retiro dice que es en Murguiondo, con su dirección.
- [ ] CA-05: Chilavert no aparece en checkout, compra exitosa, mails ni pedidos, y no hay forma de elegir sucursal.
- [ ] CA-06: Los datos actuales de Murguiondo, los pedidos, el panel y los permisos se comportan igual que antes.
- [ ] CA-07: Si Chilavert no tiene datos cargados, su bloque no aparece en `/contacto` ni en el pie de página.
- [ ] CA-08: El pie de página muestra las dos direcciones, con Murguiondo marcada como central.
- [ ] CA-09: Cada sucursal muestra un mapa embebido sin clave de API y un enlace "Cómo llegar"; si se cargó el enlace
  manual, se usa ese en lugar del armado con la dirección.

## Fuera de alcance

- Sección 5 del relevamiento: facturación con múltiples entidades fiscales.
- ABM o módulo administrativo de sucursales; más de dos sucursales.
- Selección de sucursal por el comprador; retiro o despacho en Chilavert.
- Stock, precios, promociones, pedidos, ventas o reportes por sucursal; transferencias entre locales.
- Usuarios, permisos o vistas restringidos por sucursal; rediseño de roles.
- Nuevas modalidades de envío.
- API paga de Google Maps.

## Dependencias y recursos

- `resources/libreria-blanco-relevamiento-v2.md` — relevamiento v2 de la evolución de la tienda; para esta feature valen
  las secciones 3 y 4 (y la 6 en lo que corresponde a sucursales). La sección 5 está fuera de alcance.
- Datos reales de ambas sucursales (direcciones, enlaces de Google Maps, horarios, contactos): los carga el administrador
  en cada ambiente; no son necesarios para desarrollar.

## Preguntas pendientes

Ninguna

## Decisiones aprobadas

- 2026-12-20 — Alcance solo informativo: checkout, pedidos y mails siguen con Murguiondo; el texto de retiro debe decir
  que el retiro es en Murguiondo, con su dirección.
- 2026-12-20 — Datos por sucursal: nombre, dirección, teléfono, horarios, WhatsApp opcional y Google Maps (mapa embebido
  sin API paga o enlace "cómo llegar").
- 2026-12-20 — Sin ABM de sucursales: Murguiondo con los campos actuales de `settings`; Chilavert con campos nuevos en la
  misma configuración, editables en `/admin/configuracion`. Se muestran las dos en `/contacto`.
- 2026-12-20 — **Decisión del IA Maker sobre la spec maestra:** esta feature no contradice las secciones 55 y 56
  ("Múltiples sucursales" fuera del MVP), porque no es multisucursal operativo (sin stock, pedidos ni retiro por
  sucursal): solo informa un segundo local.
- 2026-12-20 — La sección 5 del relevamiento (facturación con múltiples entidades fiscales) queda fuera de esta feature.
- 2026-12-20 — Google Maps: cada sucursal muestra un mapa embebido sin clave ni API paga y un enlace "Cómo llegar".
- 2026-12-20 — El enlace de mapa se arma a partir de la dirección; hay un campo opcional para cargarlo a mano cuando la
  dirección no ubica bien el local.
- 2026-12-20 — Si Chilavert no tiene datos cargados, su bloque no se muestra (nunca una sucursal vacía).
- 2026-12-20 — Texto de retiro en checkout, compra exitosa y mails: "Retiro en Sucursal Murguiondo — <dirección>".
- 2026-12-20 — Pie de página: muestra las dos direcciones, con Murguiondo marcada como central.
- 2026-12-20 — Envíos: no se agrega nada; siguen coordinándose por WhatsApp como hoy.
