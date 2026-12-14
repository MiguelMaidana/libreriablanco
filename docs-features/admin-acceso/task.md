# Feature: Acceso al panel administrativo, usuarios y roles (admin-acceso)

Estado: Aprobado por IA Maker  
Fecha de creación: 2026-12-04  
Última actualización: 2026-12-14

Fecha de aprobación: 2026-12-04

Estado de implementación (revisión 2026-12-14): Cerrada e integrada en `rehacer` el 2026-12-05 (`2107991`); ajustes posteriores integrados.

El contenido aprobado se conserva como registro del alcance y del contexto de su relevamiento; las referencias a «hoy», borradores o pasos no iniciados describen ese momento. Esta cabecera no registra nuevas aprobaciones ni firmas del kit.

## Resumen

Primera de tres features del backoffice (admin-acceso → admin-catalogo → admin-pedidos). Crea el ingreso al panel
`/admin` con Supabase Auth, el alta del primer superadministrador sin contraseñas en el código ni en el repo, los roles
dinámicos con permisos por módulo (spec secciones 10 y 11), la gestión de usuarios administrativos, el registro de
auditoría de esa gestión y el armazón del panel (layout, navegación por módulos e inicio mínimo). Incluye además los
pendientes heredados de `carrito-checkout` (tres fallas de QA y cuatro pendientes de documentación) y los ajustes de
Supabase Auth pendientes desde `base-nextjs`.

## Problema

La tienda pública y la compra como invitado existen, pero no hay backoffice: nadie puede ingresar a `/admin`, no hay
usuarios administrativos, roles ni permisos, y las features de catálogo y pedidos del admin no tienen dónde apoyarse
(sesión, autorización en servidor, layout, navegación y auditoría). Además, el proyecto local de Supabase permite el
registro público de cuentas (`enable_signup: true`), lo que no corresponde a un sistema donde solo existen administradores.

## Objetivo

Que el superadministrador pueda ingresar a `/admin`, crear roles con permisos por módulo, crear, editar y deshabilitar
usuarios administrativos y asignarles un rol; que cada usuario vea y pueda hacer solo lo que su rol permite, validado en
servidor; que nadie pueda autocrearse una cuenta; y que todo se aprenda por uso (spec sección 10, "cero capacitación"),
en mobile y desktop.

## Actores involucrados

- Superadministrador (rol `SUPER_ADMIN`, en pantalla "Superadministrador"): gestiona roles, permisos y usuarios,
  incluidos otros superadministradores. El sistema nunca queda sin un superadministrador activo.
- Usuario administrativo con permiso "Usuarios y roles": gestiona roles y usuarios que no son superadministradores,
  según las acciones que su rol permita.
- Usuario administrativo (administradora, vendedora, solo lectura, etc.): ingresa al panel y ve solo los módulos
  existentes que su rol permite.
- Responsable del ambiente: aplica las migraciones, apaga el registro público y crea el primer superadministrador
  siguiendo los pasos manuales de `/build`.
- Servidor de la app: verifica sesión, estado del usuario y permisos en cada página y acción de `/admin`; crea usuarios
  y asigna contraseñas temporales.
- Supabase Auth: autenticación de administradores. Los compradores no tienen login.

## Estado actual verificado

- No existe nada bajo `app/admin` ni proxy/middleware de sesión (`app/` solo tiene `(store)`, `layout.tsx` y `not-found.tsx`).
- Clientes de Supabase en `lib/supabase/` (`client.ts`, `server.ts`, `env.ts`) y `lib/supabase/admin.ts` (service role,
  solo servidor, usado por `services/compra-datos.ts`).
- `tsoft-dev/base-nextjs/feature-doc.md` (líneas 126 y 273): falta el proxy de refresco de sesión, "lo necesita el admin".
- `supabase/config.jsonc`: `auth.enable_signup: true` (línea 206), `additional_redirect_urls: ["https://127.0.0.1:3000"]`
  (línea 193) con el sitio local en `http` y TLS deshabilitado, `minimum_password_length: 6` (línea 212), confirmación de
  email deshabilitada, sin SMTP propio. Pendiente desde `base-nextjs` (feature-doc, decisión 5).
- Migraciones existentes: `20261202120000_tienda_catalogo.sql` (`price numeric(12,2) not null check (price >= 0)`,
  `promo_price ... check (promo_price >= 0)`, líneas 38-39), `20261202120100_storage_product_images.sql`,
  `20261203120000_carrito_checkout.sql`. No hay tablas de usuarios administrativos, roles, permisos ni auditoría.
- Sitio de referencia (`docs/referencia/sitio-referencia-blanco-shelf.md`, "Administración"): login centrado
  "Panel de Administración — Librería Blanco", email y contraseña, botón rojo "Ingresar". El panel no se relevó.
- Spec maestra: sección 10 (auth obligatoria con Supabase Auth, cero capacitación, regla de simplicidad), 11 (SUPER_ADMIN,
  roles dinámicos, permisos Ver/Crear/Editar/Eliminar-Anular por módulo, solo lectura, validación en servidor, no
  eliminar ni dejar sin acceso al último SUPER_ADMIN), 37 "Administrador" (sidebar colapsable en celular, formularios en
  una columna, botones táctiles), 38 y 89 (sidebar simple; no mostrar funcionalidades no disponibles), 48 (auditoría,
  modelo `audit_logs`), 49 (entidades `admin_profiles`, `roles`, `permissions`, `role_permissions`, `audit_logs`), 52
  (rutas `/admin/login`, `/admin`, `/admin/usuarios`, `/admin/roles`), 90 (inicio del admin), 96 (pantallas de usuarios y roles).
- Pendientes heredados (`tsoft-dev/carrito-checkout/orquestador-estado.md`, decisiones 15:34 y 20:18; `qa.md` problemas 1-4 y 6):
  1. El motivo de arrepentimiento pierde los saltos de línea (`eliminarCaracteresDeControl` borra `\n` sin dejar espacio;
     hay un `it.fails` en `tests/unit/qa-carrito-checkout.test.ts`; `tests/unit/texto.test.ts` fija que esa función
     quita `\n` y `\t` para los demás campos).
  2. `customers` y `orders` aceptan `document_type` sin `document_number` (el CHECK da NULL; 2 pruebas `todo` en
     `supabase/tests/database/pedidos-restricciones.test.sql`).
  3. Producto con precio efectivo 0: se muestra "agregado" pero el carrito lo descarta (`utils/carrito.ts:72`,
     `lib/validations/carrito.ts:33`).
  4. Orden de los pasos 02/03 de `build/2026-12-03-carrito-checkout/`: el 02 se valida con una compra que requiere el 03.
     Los nombres de esos archivos están referenciados en `build/manifest.md`, `tests/unit/migraciones-y-build.test.ts` y
     `tests/unit/qa-carrito-checkout.test.ts`.
  5. Regla "nunca `supabase db push --include-seed`" en la sección "Paquete de build" de `AGENTS.md` (ya está en
     `build/manifest.md`).
  6. Aclarar en el paso 03 que `SUPABASE_SERVICE_ROLE_KEY` no lleva prefijo `NEXT_PUBLIC_` (según el QA el paso ya dice
     "Nunca con prefijo `NEXT_PUBLIC_`").
  7. `tsoft-dev/tienda-publica/feature-doc.md` todavía no refleja que carrito y checkout existen.

## Conocimiento aportado por el IA Maker

- Alcance: login de `/admin`, primer superadministrador sin contraseñas en código ni repo, roles dinámicos y permisos,
  gestión de usuarios administrativos y armazón del panel (layout, navegación por módulos, inicio mínimo).
- Productos, categorías, pedidos, clientes, configuración y dashboard con datos quedan para admin-catalogo y admin-pedidos.
- Look: login del sitio de referencia y los tokens de diseño existentes (`app/globals.css`).
- Entran los pendientes 1-7 y la revisión de `enable_signup` y redirect de `supabase/config.jsonc`.
- Decisiones D-01 a D-10 (sección "Decisiones aprobadas"), varias de ellas tomadas por el responsable del proyecto.

## Flujo principal

1. Una persona entra a cualquier ruta `/admin` sin sesión → se la lleva a `/admin/login`.
2. Ingresa email y contraseña y toca "Ingresar". Si los datos son correctos y su usuario administrativo está activo:
   - si tiene contraseña temporal, se la lleva a la pantalla de cambio obligatorio de contraseña;
   - si no, entra al inicio del panel.
3. Ve el panel: menú con los módulos existentes que su rol permite, su nombre y "Cerrar sesión".
4. Quien tiene permiso gestiona roles (crear, editar nombre y permisos, deshabilitar, rehabilitar) y usuarios (crear con
   contraseña temporal, editar nombre y rol, asignar nueva contraseña temporal, deshabilitar, rehabilitar).
5. Cada cambio de gestión queda registrado en la auditoría.
6. La persona cierra sesión desde el panel.

## Requerimientos funcionales

### Ingreso y sesión

- RF-01: `/admin/login` muestra, centrado, "Panel de Administración — Librería Blanco", campos Email y Contraseña con
  etiqueta y botón "Ingresar" con el color primario de los tokens existentes. Funciona en mobile y desktop.
- RF-02: Credenciales incorrectas (email inexistente o contraseña errónea) muestran siempre el mismo mensaje: "Email o
  contraseña incorrectos" (D-09).
- RF-03: Toda ruta bajo `/admin` (salvo `/admin/login`) exige sesión válida de un usuario administrativo activo; sin
  ella se redirige a `/admin/login`. Con sesión válida, `/admin/login` lleva al inicio.
- RF-04: Una cuenta de Supabase Auth sin perfil administrativo, o con el usuario deshabilitado, no accede al panel: se
  cierra la sesión y se muestra un mensaje en lenguaje simple ("Tu usuario no tiene acceso al panel. Consultá con quien
  administra el sistema."). Un usuario deshabilitado con la sesión abierta pierde el acceso en su siguiente acción o
  navegación (D-08).
- RF-05: La sesión dura lo estándar de Supabase y se renueva automáticamente mientras se usa el panel; no hay
  vencimiento por inactividad (D-04).
- RF-06: "Cerrar sesión" está siempre visible y termina la sesión; después, volver a `/admin` pide ingresar de nuevo.

### Contraseña temporal

- RF-07: Si el usuario tiene una contraseña temporal (asignada en el alta o en un reseteo), después de ingresar solo
  puede usar la pantalla "Elegí tu nueva contraseña" (nueva contraseña y repetición, mínimo 8 caracteres, distinta de la
  temporal). Cualquier otra ruta de `/admin` lo devuelve a esa pantalla hasta que la cambie. Al guardarla, la contraseña
  deja de ser temporal y entra al inicio con un mensaje de éxito (D-02).

### Armazón del panel

- RF-08: Layout del panel: menú lateral en desktop, colapsable en celular (spec 37), encabezado con el nombre del
  usuario y "Cerrar sesión", y área de contenido. Textos en lenguaje cotidiano, sin términos técnicos.
- RF-09: El menú muestra solo los módulos que existen y que el rol permite ver. En esta feature: "Inicio" para todos, y
  "Usuarios" y "Roles" para quien tenga "Usuarios y roles → Ver" (el superadministrador siempre). Sin entradas
  "Próximamente" (D-04).
- RF-10: El inicio (`/admin`) saluda "Hola, <nombre>" y ofrece accesos solo a los módulos visibles. Si no hay ninguno
  más allá del inicio, muestra "Todavía no hay secciones habilitadas para tu rol" (D-04).
- RF-11: Entrar por URL a una sección sin permiso muestra "No tenés permiso para ver esta sección" con un enlace al inicio.

### Roles y permisos

- RF-12: Un rol tiene nombre, estado (Activo / Deshabilitado) y permisos sobre la matriz de 7 módulos × 4 acciones:
  módulos Productos, Precios, Categorías, Pedidos, Clientes, Configuración, Usuarios y roles; acciones Ver, Crear,
  Editar, Eliminar/Anular (D-03).
- RF-13: `/admin/roles` lista los roles con nombre, cantidad de usuarios activos y estado, y un botón "Crear rol".
- RF-14: Crear y editar rol: nombre (obligatorio, único sin distinguir mayúsculas ni espacios de los extremos) y la
  matriz de permisos con casillas, en una pantalla, con "Guardar cambios" y "Cancelar". Nunca se piden identificadores
  técnicos (spec 11). Elegir Crear, Editar o Eliminar/Anular sobre un módulo marca también Ver en ese módulo.
- RF-15: El rol Superadministrador aparece en la lista, se puede consultar (todos los permisos marcados) pero no se
  puede editar, renombrar ni deshabilitar (D-03).
- RF-16: Deshabilitar un rol pide confirmación. Si tiene usuarios activos asignados no se deshabilita: se muestra
  "Primero pasá a estos usuarios a otro rol" con la lista de esos usuarios (D-08). Un rol deshabilitado se puede
  rehabilitar y no se ofrece al asignar rol a un usuario.
- RF-17: La base de datos arranca solo con el rol Superadministrador; los demás roles los crea quien tiene permiso
  (roles dinámicos, spec 11).
- RF-18: Los permisos sobre Productos, Precios, Categorías, Pedidos, Clientes y Configuración se guardan en esta
  feature y los aplican admin-catalogo y admin-pedidos. En esta feature se aplica el módulo "Usuarios y roles":
  Ver → ver las listas y el detalle de usuarios y roles; Crear → crear usuarios y roles; Editar → editar usuarios
  (nombre y rol), asignar nueva contraseña temporal y editar roles y permisos; Eliminar/Anular → deshabilitar y
  rehabilitar usuarios y roles.

### Usuarios administrativos

- RF-19: `/admin/usuarios` lista los usuarios con nombre, email, rol y estado (Activo / Deshabilitado), y un botón
  "Crear usuario". En celular la lista se presenta legible sin tabla ancha (spec 37).
- RF-20: Crear usuario: nombre, email, rol (solo roles activos) y contraseña temporal (mínimo 8 caracteres). Email
  válido y único. Al guardar se muestra un mensaje de éxito que recuerda pasarle la contraseña temporal a la persona por
  fuera del sistema; el sistema no envía emails (D-02).
- RF-21: Editar usuario: nombre y rol. El email no se puede editar; si cambia, se crea otro usuario (D-08).
- RF-22: "Asignar nueva contraseña temporal": define una nueva contraseña temporal (mínimo 8 caracteres) que el usuario
  debe cambiar en su siguiente ingreso. No existe "olvidé mi contraseña" (D-02).
- RF-23: Deshabilitar y rehabilitar usuario, con confirmación al deshabilitar. Nada se elimina (D-08). Rehabilitar a un
  usuario cuyo rol está deshabilitado exige elegirle antes un rol activo.
- RF-24: Nadie puede deshabilitarse a sí mismo ni cambiarse su propio rol (D-08).
- RF-25: Solo un superadministrador puede asignar o quitar el rol Superadministrador, y deshabilitar, rehabilitar,
  editar o asignar contraseña temporal a otro superadministrador. Quien tiene permiso "Usuarios y roles" sin ser
  superadministrador no ve el rol Superadministrador entre las opciones a asignar y no tiene esas acciones sobre los
  superadministradores (D-08).
- RF-26: Nunca puede quedar el sistema sin al menos un superadministrador activo: se rechaza cualquier cambio que lo
  provoque, con un mensaje claro (spec 11).

### Auditoría

- RF-27: Se registra en `audit_logs` (spec 48): alta, edición, deshabilitación y rehabilitación de usuarios, cambio de
  rol, asignación de contraseña temporal (sin la contraseña) y cambio de contraseña obligatorio (sin la contraseña),
  alta, edición, deshabilitación y rehabilitación de roles y cambios de permisos; con quién lo hizo, cuándo, la entidad
  afectada y el antes y el después. Sin pantalla de consulta en esta feature (D-05).

### Supabase Auth y primer superadministrador

- RF-28: En `supabase/config.jsonc`: `enable_signup: false`, redirect `http://127.0.0.1:3000` y
  `minimum_password_length: 8` (D-09). Los usuarios los crea el servidor de la app; nadie puede autocrearse una cuenta.
- RF-29: Paso manual en `/build` para crear el primer superadministrador en cada ambiente: el responsable crea el
  usuario en el panel de Supabase (Authentication → Add user, contraseña elegida por él) y ejecuta un SQL que lo marca
  superadministrador por email (el email lo escribe al ejecutarlo; no queda en el repo). Sin contraseñas en código,
  seed, repo ni `/build` (D-01).
- RF-30: Paso manual en `/build` para apagar el registro público ("Allow new users to sign up") y fijar el largo mínimo
  de contraseña en 8 en cada proyecto remoto, y paso para aplicar las migraciones nuevas (D-09).
- RF-31: En local y e2e, los tests crean los usuarios administrativos que necesitan en tiempo de ejecución con
  contraseñas aleatorias; el seed no contiene usuarios ni contraseñas (D-01).

### Pendientes heredados

- RF-32 (falla 1): el motivo de arrepentimiento conserva los saltos de línea, normalizados a `\n`; el resto de los
  caracteres de control se sigue quitando y los demás campos no cambian de comportamiento (D-06).
- RF-33 (falla 2): migración nueva que rechaza `document_type` sin `document_number` en `customers` y `orders`
  (las pruebas `todo` pasan a ser pruebas normales).
- RF-34 (falla 3): migración nueva que exige `price > 0` y `promo_price > 0` (nulo permitido en `promo_price`) (D-07).
- RF-35 (pendiente 4): el paso 02 de `build/2026-12-03-carrito-checkout/` aclara que la compra de prueba se hace después
  del paso 03, sin renumerar ni renombrar archivos (D-10).
- RF-36 (pendiente 5): la sección "Paquete de build" de `AGENTS.md` incluye la regla "nunca `supabase db push --include-seed`".
- RF-37 (pendiente 6): se verifica que el paso 03 aclare que `SUPABASE_SERVICE_ROLE_KEY` no lleva prefijo
  `NEXT_PUBLIC_`; se completa solo si falta.
- RF-38 (pendiente 7): `tsoft-dev/tienda-publica/feature-doc.md` se actualiza para reflejar que carrito y checkout existen.
- RF-39: `AGENTS.md` ("Estado" del proyecto) y `docs/desarrollo.md` reflejan que existe el acceso al admin y cómo crear
  un superadministrador en local.

## Reglas de negocio

- RN-01: `/admin` exige sesión; las autorizaciones se validan en servidor en cada página y acción, no solo ocultando
  botones (spec 11).
- RN-02: No se puede eliminar, deshabilitar ni dejar sin acceso al último superadministrador activo (spec 11).
- RN-03: Los roles no son una lista fija en código; los crea quien tiene permiso (spec 11).
- RN-04: La interfaz de permisos es visual (matriz de casillas); nunca se piden identificadores técnicos (spec 11).
- RN-05: No hay registro público: los compradores no tienen login; solo existen usuarios administrativos (AGENTS.md, D-09).
- RN-06: Ninguna contraseña queda en el código, el seed, el repo, `/build`, la auditoría ni los logs.
- RN-07: No se muestran módulos que todavía no existen (spec 38 y 89).
- RN-08: Cada usuario administrativo tiene exactamente un rol (D-03).
- RN-09: El rol Superadministrador existe siempre, tiene todos los permisos y no se puede editar ni deshabilitar (D-03).
- RN-10: Una contraseña asignada por otra persona (alta o reseteo) es temporal: el usuario debe cambiarla antes de usar
  el panel (D-02).
- RN-11: Nada se elimina: usuarios y roles se deshabilitan y rehabilitan (D-08).
- RN-12: Solo un superadministrador gestiona a otros superadministradores y asigna o quita ese rol (D-08).
- RN-13: Contraseñas de al menos 8 caracteres (D-09).

## Contratos y datos conocidos

- Entidades sugeridas por la spec 49: `admin_profiles`, `roles`, `permissions`, `role_permissions`, `audit_logs`
  (modelo de spec 48: `admin_user_id`, `action`, `entity_type`, `entity_id`, `before`, `after`, `created_at`).
  La estructura final la define el Planificador; tablas y columnas en snake_case en inglés, con RLS habilitado.
- Rutas: `/admin/login`, `/admin`, `/admin/usuarios`, `/admin/roles` (spec 52); las subrutas de alta y edición las
  define el Planificador.
- No se modifican los contratos de `/checkout`, `/compra-exitosa` ni `/arrepentimiento`, salvo las correcciones RF-32 a RF-34.
- Las migraciones existentes no se editan: todo cambio de esquema va en migraciones nuevas. Ninguna está aplicada todavía
  en ambientes remotos (casillas de `build/manifest.md` sin marcar).

## Casos borde y manejo de errores

- Email ya usado por otro usuario (activo o deshabilitado) al crear: "Ya existe un usuario con ese email"; no se crea nada.
- Cuenta creada en Supabase Auth pero todavía no marcada como administrador (paso manual incompleto): no accede al panel (RF-04).
- Intento de deshabilitar o quitar el rol al último superadministrador activo: se rechaza con mensaje claro (RF-26).
- Intento de deshabilitar un rol con usuarios activos: se rechaza y se listan los usuarios (RF-16).
- Usuario deshabilitado con sesión abierta: pierde el acceso en su siguiente acción (RF-04).
- Rehabilitar un usuario cuyo rol está deshabilitado: se pide elegir un rol activo (RF-23).
- Petición forjada (sin permiso, o un no superadministrador que actúa sobre un superadministrador): el servidor la rechaza,
  no cambia nada y no muestra detalles técnicos.
- Contraseña de menos de 8 caracteres, repetición distinta o nueva contraseña igual a la temporal: mensaje junto al campo.
- Demasiados intentos de ingreso (límite de Supabase Auth): "Demasiados intentos. Esperá unos minutos y volvé a probar."
- Supabase no disponible o error inesperado: mensaje amigable en español; el detalle técnico va al log del servidor
  sin contraseñas ni datos personales completos.
- Nombre de rol repetido (sin distinguir mayúsculas ni espacios de los extremos): "Ya existe un rol con ese nombre".
- Rol guardado sin ningún permiso: permitido; sus usuarios ven solo el inicio con el mensaje de RF-10.
- Si una alta de usuario falla a mitad de camino (por ejemplo, se creó la cuenta de Auth pero no el perfil), no debe
  quedar un usuario a medias que impida reintentar con el mismo email.

## Restricciones técnicas ya decididas

- Supabase Auth para la autenticación (spec 10); sin autenticación propia ni contraseñas guardadas a mano (AGENTS.md).
- Una sola app: el admin vive en `/admin` dentro de la misma aplicación Next.js.
- `SUPABASE_SERVICE_ROLE_KEY` solo en servidor y solo nombrada en `lib/supabase/admin.ts`.
- Cambios de esquema solo por migración nueva en `supabase/migrations/`.
- Sin envío de emails ni SMTP (D-02).
- Sin dependencias nuevas sin aprobación del IA Maker.

## Criterios de aceptación

- [ ] CA-01: `/admin/login` muestra el título "Panel de Administración — Librería Blanco", Email, Contraseña y
  "Ingresar" con el color primario; se ve correctamente en mobile (375 px) y desktop.
- [ ] CA-02: Sin sesión, `/admin`, `/admin/usuarios` y `/admin/roles` redirigen a `/admin/login`.
- [ ] CA-03: Email inexistente y contraseña errónea muestran el mismo texto "Email o contraseña incorrectos".
- [ ] CA-04: Un superadministrador ingresa y ve el inicio con "Hola, <nombre>", el menú con Inicio, Usuarios y Roles,
  su nombre y "Cerrar sesión"; al cerrar sesión, `/admin` vuelve a pedir ingreso.
- [ ] CA-05: Una cuenta de Auth sin perfil administrativo y un usuario deshabilitado no acceden al panel y ven el
  mensaje de RF-04; un usuario deshabilitado mientras tenía sesión pierde el acceso en su siguiente navegación.
- [ ] CA-06: Un usuario con contraseña temporal es llevado a "Elegí tu nueva contraseña" y no puede abrir otra ruta de
  `/admin` hasta cambiarla; se rechazan menos de 8 caracteres, repetición distinta e igual a la temporal; después del
  cambio entra al inicio y en el siguiente ingreso no se le vuelve a pedir.
- [ ] CA-07: El superadministrador crea un rol "Solo lectura" con permisos marcados en la matriz; marcar Editar marca
  también Ver; el rol aparece en la lista con 0 usuarios.
- [ ] CA-08: No se puede crear un rol con un nombre ya existente (con otras mayúsculas o espacios).
- [ ] CA-09: El rol Superadministrador se ve con todos los permisos y no ofrece editar, renombrar ni deshabilitar; el
  servidor rechaza igualmente una petición para modificarlo.
- [ ] CA-10: Un rol con usuarios activos no se deshabilita y se listan esos usuarios; sin usuarios activos se
  deshabilita (con confirmación), deja de ofrecerse al asignar rol y se puede rehabilitar.
- [ ] CA-11: El superadministrador crea un usuario con nombre, email, rol y contraseña temporal; el usuario aparece
  activo en la lista; con un email repetido se muestra "Ya existe un usuario con ese email" y no se crea nada.
- [ ] CA-12: Editar usuario permite cambiar nombre y rol, pero no el email.
- [ ] CA-13: "Asignar nueva contraseña temporal" obliga al usuario a cambiarla en su siguiente ingreso.
- [ ] CA-14: Nadie puede deshabilitarse a sí mismo ni cambiarse su rol (ni por la UI ni por petición directa).
- [ ] CA-15: Con un único superadministrador activo, el sistema rechaza deshabilitarlo o quitarle el rol, también por
  petición directa al servidor; con dos superadministradores activos, uno puede deshabilitar al otro.
- [ ] CA-16: Un usuario con "Usuarios y roles" (no superadministrador) no ve el rol Superadministrador entre las
  opciones, no tiene acciones sobre superadministradores y el servidor rechaza esas peticiones.
- [ ] CA-17: Un usuario cuyo rol no tiene "Usuarios y roles → Ver" no ve Usuarios ni Roles en el menú, ve en el inicio
  "Todavía no hay secciones habilitadas para tu rol" y, al entrar por URL a `/admin/usuarios`, ve "No tenés permiso para
  ver esta sección"; las acciones de gestión enviadas directamente al servidor se rechazan.
- [ ] CA-18: Cada acción de RF-18 respeta su permiso: un rol con solo Ver no puede crear, editar ni deshabilitar.
- [ ] CA-19: Cada operación de RF-27 deja un registro en `audit_logs` con autor, fecha, entidad y antes/después; ningún
  registro ni log contiene contraseñas.
- [ ] CA-20: RLS habilitado en todas las tablas nuevas; el rol anónimo no puede leer ni escribir perfiles, roles,
  permisos ni auditoría (pgTAP).
- [ ] CA-21: Con Supabase local, no se puede crear una cuenta por registro público (`enable_signup: false`) y una
  contraseña de 7 caracteres se rechaza.
- [ ] CA-22: El repo no contiene contraseñas de administradores (seed, código, tests, `/build`); los e2e crean sus
  usuarios con contraseñas aleatorias en tiempo de ejecución.
- [ ] CA-23: `/build` tiene los pasos para aplicar las migraciones nuevas, apagar el registro público y fijar mínimo 8
  en remotos, y crear el primer superadministrador sin contraseñas escritas; `build/manifest.md` actualizado.
- [ ] CA-24 (falla 1): un motivo de arrepentimiento en dos renglones se guarda con el salto de línea; el `it.fails` pasa
  a prueba normal y `tests/unit/texto.test.ts` sigue en verde.
- [ ] CA-25 (falla 2): la base rechaza `document_type` sin `document_number` en `customers` y `orders`; las pruebas
  `todo` pasan a pruebas normales en verde.
- [ ] CA-26 (falla 3): la base rechaza `price = 0` y `promo_price = 0`; el seed sigue cargando sin errores.
- [ ] CA-27: Pendientes 4-7 resueltos según RF-35 a RF-38, sin renombrar archivos de `/build`;
  `tests/unit/migraciones-y-build.test.ts` y `qa-carrito-checkout.test.ts` en verde.
- [ ] CA-28: Panel usable en celular: menú colapsable, formularios en una columna, lista de usuarios legible y botones
  táctiles; navegable con teclado y con etiquetas en todos los campos.
- [ ] CA-29: `pnpm typecheck`, `pnpm test`, `pnpm build`, pgTAP y `pnpm test:e2e` en verde; la tienda pública y la
  compra como invitado siguen funcionando.

## Fuera de alcance

- Productos, precios, categorías, pedidos, clientes, configuración del comercio y dashboard con datos (admin-catalogo,
  admin-pedidos). Sus permisos se guardan pero se aplican en esas features.
- Pantalla de consulta de la auditoría.
- Recuperación de contraseña por email ("olvidé mi contraseña"), invitaciones por email y SMTP.
- Cambio voluntario de la propia contraseña desde el panel (fuera de la contraseña temporal): no pedido.
- Varios roles por usuario; vencimiento de sesión por inactividad; doble factor (MFA).
- Eliminar usuarios o roles; editar el email de un usuario.
- Login o cuenta de clientes compradores.
- Mercado Pago, ARCA, stock cuantitativo, módulos Stock y Facturación.
- Revisión visual y con lector de pantalla de carrito-checkout y CA-13 en copia limpia (las hace el IA Maker).

## Dependencias y recursos

- Sin recursos adjuntos (`resources/` vacío).
- `docs/referencia/LIBRERIA_BLANCO_MASTER_SPEC_v0.4.md` secciones 10, 11, 37, 38, 48, 49, 52, 89, 90, 96.
- `docs/referencia/sitio-referencia-blanco-shelf.md`, sección "Administración".
- `tsoft-dev/carrito-checkout/qa.md` (problemas 1-4 y 6) y `orquestador-estado.md`.
- `tsoft-dev/base-nextjs/feature-doc.md` (proxy de sesión pendiente, decisión 5 sobre Auth local).
- Requiere Supabase local (Docker) para pgTAP y e2e.

## Preguntas pendientes

Ninguna

## Decisiones aprobadas

- 2026-12-04 · D-01 (1A): el primer superadministrador se crea con un paso manual de `/build` (Add user en el panel de
  Supabase + SQL que lo marca por email). En local y e2e, los tests crean administradores con contraseñas aleatorias.
  Ninguna contraseña en código, seed, repo ni `/build`.
- 2026-12-04 · D-02 (2A, decisión del responsable): alta con nombre, email, rol y contraseña temporal comunicada por
  fuera del sistema; cambio obligatorio en el primer ingreso; sin "olvidé mi contraseña": el superadministrador asigna
  una nueva temporal. Sin emails ni SMTP.
- 2026-12-04 · D-03 (3C, decisión del responsable): un rol por usuario; Superadministrador es un rol especial no
  editable; matriz Ver / Crear / Editar / Eliminar-Anular sobre Productos, Precios (aparte), Categorías, Pedidos,
  Clientes, Configuración, Usuarios y roles. Sin Stock ni Facturación.
- 2026-12-04 · D-04 (4A): menú solo con módulos existentes y permitidos; inicio con saludo y accesos; mensaje si el rol
  no tiene secciones; nombre y "Cerrar sesión" siempre visibles; sesión estándar de Supabase renovada automáticamente,
  sin vencimiento por inactividad; sin "Próximamente".
- 2026-12-04 · D-05 (5A): `audit_logs` desde esta feature para la gestión de usuarios, roles y permisos, con antes y
  después; sin pantalla de consulta.
- 2026-12-04 · D-06 (falla 1A): el motivo de arrepentimiento conserva los saltos de línea (`\n`).
- 2026-12-04 · D-07 (falla 3A): se prohíbe el precio 0 (`price > 0`, `promo_price > 0`) con migración nueva.
- 2026-12-04 · D-08 (7A): nada se elimina, solo se deshabilita y rehabilita; email no editable; rol con usuarios
  activos no se deshabilita; nadie se deshabilita ni se cambia el rol a sí mismo; solo un superadministrador gestiona a
  otros superadministradores y asigna o quita ese rol; el último superadministrador activo queda protegido.
- 2026-12-04 · D-09 (8A): `enable_signup: false` en local y paso de `/build` para apagarlo en remotos; redirect
  `http://127.0.0.1:3000`; contraseña mínima de 8 caracteres; mensaje de error de ingreso genérico.
- 2026-12-04 · D-10 (9A): el paso 02 de carrito-checkout aclara que se valida después del paso 03 (sin renumerar);
  regla `--include-seed` en `AGENTS.md`; verificar el paso 03; actualizar el feature-doc de tienda-publica.
- 2026-12-04 · D-11 (aprobación del responsable): task aprobada tal cual, incluidos RF-14 (Crear, Editar o
  Eliminar/Anular marcan también Ver), RF-17 (la base arranca solo con el rol Superadministrador) y RF-18 (aplicación de
  las cuatro acciones al módulo "Usuarios y roles").
