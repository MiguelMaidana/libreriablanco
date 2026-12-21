# Desarrollo local — Librería Blanco

Cómo levantar el proyecto en tu máquina. El contexto general del proyecto está en `AGENTS.md`.

Revisión al 14/12/2026 contra `rehacer` (`eeaeb4e`): 26 migraciones, cancelaciones/devoluciones, conciliación de Mercado Pago, ticket ARCA persistente, experiencia mobile, Factura A/control fiscal, correcciones de revisión y cumplimiento legal integrados. Estado remoto y preparación de integraciones: [Infraestructura](infraestructura.md).

## Requisitos

- **Node 22**.
- **pnpm**, sin instalación global: se obtiene con corepack (usa el campo `packageManager` de `package.json`) o con `npx pnpm`.
  - Con corepack: ejecutá `corepack enable` una vez y después usá `pnpm <comando>`.
  - Sin corepack: anteponé `npx` a cada comando (`npx pnpm install`, `npx pnpm dev`, ...).
- **Docker Desktop** encendido: la tienda y los e2e necesitan Supabase local con datos.
- **Internet** al instalar, al compilar (`pnpm build` descarga las fuentes de Google y las autoaloja) y al bajar las imágenes de Supabase.

## Pasos

1. Instalá las dependencias:

   ```powershell
   pnpm install
   ```

2. Levantá Supabase local (requiere Docker Desktop encendido; la primera vez descarga imágenes y tarda):

   ```powershell
   pnpm exec supabase start
   pnpm exec supabase status
   ```

3. El responsable copia `.env.local.example` a `.env.local` y completa los valores con los de `pnpm exec supabase status` (API URL, clave anon,
   clave service role). `SUPABASE_SERVICE_ROLE_KEY` es solo para servidor: la usa `lib/supabase/admin.ts` para crear pedidos,
   guardar solicitudes de arrepentimiento y gestionar usuarios y roles administrativos; **debe estar en `.env.local` para comprar
   y operar el panel** (sin ella las funciones afectadas muestran un mensaje amigable y el detalle queda en el log del servidor).
   `.env.local` está ignorado por git: no lo subas.
   `NEXT_PUBLIC_WHATSAPP_NUMBER` no la usa la tienda: el número de WhatsApp sale de la tabla `settings`.

4. Cargá las migraciones y los datos de ejemplo (el seed solo se carga en local):

   ```powershell
   pnpm supabase:reset
   ```

   `supabase:reset` (`supabase db reset`) recrea la base local, aplica las migraciones de `supabase/migrations/` y carga
   `supabase/seed.sql`: 8 categorías, 29 productos visibles (más 3 ocultos para las pruebas), variantes y la configuración de
   ejemplo del comercio (con datos de transferencia ficticios; sin clientes ni pedidos). **Nunca ejecutes el seed fuera de
   local** (ni `db reset --linked` ni `db push --include-seed`): los datos son ficticios.

5. Levantá la app y abrí <http://localhost:3000>:

   ```powershell
   pnpm dev
   ```

   El inicio y la tienda leen de Supabase: sin Supabase local con datos (o sin las variables) las páginas muestran un mensaje
   amigable ("No pudimos cargar esta página") con la estructura común visible. Los clientes de Supabase
   (`lib/supabase/client.ts` y `lib/supabase/server.ts`) lanzan un error que nombra la variable faltante cuando se los pide
   sin configurar; los servicios lo registran en el log del servidor y no lo muestran al visitante.

6. Tests. Para los e2e, descargá Chromium una sola vez:

   ```powershell
   pnpm exec playwright install chromium
   pnpm test
   pnpm supabase:test
   pnpm test:e2e --project=chromium --workers=1
   ```

   - `pnpm test`: unitarios (Vitest).
   - `pnpm supabase:test`: pruebas de base de datos (pgTAP, `supabase/tests/database/`); necesitan Supabase local arriba.
   - Playwright corre contra la app y Supabase local **con el seed cargado** (`pnpm supabase:reset`). Los e2e abortan si la base no es local. Los proyectos que mutan datos crean recursos ficticios y los limpian o restauran; no corras dos tandas a la vez contra la misma base.
   - El comando anterior ejecuta solo la primera tanda, `chromium`. Para completar la regresión seguí la cadena de abajo.
   - `mobile-chromium` ejecuta únicamente `experiencia-mobile.spec.ts` con dispositivo Pixel 7 y viewport de 360 × 800 px. Requiere la misma base local con seed y no depende de `chromium`.

### E2E por tandas y dependencias

`playwright.config.ts` declara `fullyParallel: true` para la suite general y proyectos de mutación con `fullyParallel: false` y dependencias. Esa opción por proyecto no serializa todos los archivos de otros proyectos; usá un worker para estas tandas. Seleccionar un proyecto posterior **sin** `--no-deps` vuelve a ejecutar todos sus antecesores.

Después de `chromium`, ejecutar cada proyecto secuencialmente en PowerShell. La lista reproduce el orden de la configuración actual; mobile es independiente y se ejecuta primero por comodidad:

```powershell
$proyectosE2e = @(
  'mobile-chromium'
  'mutaciones'
  'mutaciones-pedidos'
  'mutaciones-arrepentimiento'
  'mutaciones-forzados'
  'mutaciones-admin-acceso'
  'mutaciones-admin-gestion'
  'mutaciones-admin-seguridad'
  'mutaciones-admin-pendientes-heredados'
  'mutaciones-admin-catalogo-lista'
  'mutaciones-admin-catalogo-producto'
  'mutaciones-admin-catalogo-fotos'
  'mutaciones-admin-catalogo-categorias'
  'mutaciones-admin-catalogo-planilla'
  'mutaciones-admin-catalogo-tienda'
  'mutaciones-admin-catalogo-seguridad'
  'mutaciones-admin-catalogo-qa'
  'mutaciones-admin-pedidos'
  'mutaciones-admin-facturas'
  'mutaciones-control-fiscal'
  'mutaciones-admin-pedidos-qa'
  'mutaciones-mercado-pago-admin'
  'mutaciones-cancelaciones-devoluciones'
  'mutaciones-notificaciones-mail'
  'mutaciones-notificaciones-mail-concurrencia'
  'mutaciones-cumplimiento-legal'
)
foreach ($proyectoE2e in $proyectosE2e) {
  corepack pnpm test:e2e "--project=$proyectoE2e" --no-deps --workers=1
  if ($LASTEXITCODE -ne 0) { throw "Falló la tanda $proyectoE2e. Revisar antes de continuar." }
}
```

La cadena efectiva empieza en `chromium → mutaciones` (cambios en base) y sigue el orden listado desde `mutaciones-pedidos` hasta `mutaciones-cumplimiento-legal`. Mercado Pago crea intentos/incidencias; cancelaciones/devoluciones corre después; notificaciones sigue a cancelaciones; cumplimiento legal cierra la cadena. Control fiscal corre después de admin-facturas. `--no-deps` sirve para continuar tandas ya preparadas, no para omitir fixtures ni la preparación local.

Detalle del corte actual: `chromium.testIgnore` no excluye `notificaciones-mail.spec.ts` ni `notificaciones-mail-concurrencia.spec.ts`; esos archivos también se seleccionan en chromium y luego en sus proyectos dedicados. Se documenta esta duplicación existente, sin cambiar tests/configuración. Un conteo por tandas puede repetir casos y no equivale a una cifra de pruebas únicas. `--workers=1` evita su ejecución simultánea dentro de la tanda.

Si Docker no puede publicar puertos locales, consultá [Supabase local y WinNAT](infraestructura.md#supabase-local-y-puertos-de-windows). No cambies el destino a staging para resolver problemas locales.

### Migraciones locales

Hay 26 archivos en `supabase/migrations/`, hasta `20261215165000_qa_legal.sql`. Con Supabase iniciado, `corepack pnpm exec supabase db push` aplica las pendientes sin resetear toda la base: el README del CLI 3.4 instalado documenta destino local por defecto y `--remote` para el proyecto vinculado. Para una regresión limpia, el reset aplica todo y carga el seed, pero elimina datos y usuarios locales: coordiná antes. Nunca uses `--linked`, `--remote` ni seed remoto para preparar tests. El estado informado de staging ya incluye las 26; no confundir fechas de archivos con fechas de aplicación. La disponibilidad de flags adicionales de otras versiones del CLI queda a confirmar con su ayuda; no se asume compatibilidad con ejemplos de CLI anteriores.

### Compra como invitado

El carrito vive en `localStorage` (`lb-carrito-v1`). `/carrito` y `/checkout` leen la configuración de `settings`; al confirmar,
una Server Action revalida los precios y la disponibilidad contra el catálogo y crea cliente, pedido e ítems con
`create_order` (service role, solo servidor). `/compra-exitosa?token=<uuid>` muestra el pedido (para transferencia, sus datos de transferencia,
retiro y WhatsApp) y `/arrepentimiento` guarda la solicitud y devuelve un código de constancia. Sin número de WhatsApp en
`settings` la compra queda deshabilitada con un mensaje amigable.

El checkout también permite elegir Mercado Pago Checkout Pro en modo de prueba. El retorno conserva el token y consulta al servidor; webhook y conciliación activa confirman con evidencia obtenida de la API. Un parámetro del retorno nunca acredita un pago. El detalle de `/admin/pedidos/<id>` muestra medio, estado efectivo, intentos, historial e incidencias. La confirmación manual queda disponible para transferencias. Los intentos abiertos, el pago tras rechazo y los bloqueos por email se describen en [Documentación técnica](DOCUMENTACION_TECNICA.md#57-mercado-pago-checkout-pro-de-prueba).

Para probar la integración externa se necesita Preview público autorizado, las migraciones vigentes y las variables de servidor `MP_TEST_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `MP_WEBHOOK_URL` y `MP_RETURN_URL_BASE`; los tokens `APP_USR-` además requieren `MP_MODO_PRUEBA=true` y vendedor `test_user` verificado. Consultá [el paquete de build](../build/manifest.md#2026-12-15--mercado-pago) y [cuentas/tarjetas de prueba](infraestructura.md#mercado-pago-cuentas-y-tarjetas-de-prueba). La verificación integral del webhook no funciona contra localhost; las suites locales simulan el proveedor.

La cancelación pagada requiere `ORDERS:REFUND`, crea `order_refunds` y no realiza el reintegro. El cierre manual y el automático con evidencia de MP se prueban con datos ficticios. ARCA usa WSAA/WSFE en homologación y tickets persistidos; hay evidencia histórica de una factura B autorizada el 12/12, sin habilitación productiva. No usar credenciales reales para las suites.

### Validar control fiscal y cumplimiento legal

La revisión documental no ejecuta servicios externos. Para validar cambios de aplicación, usar solo Supabase local con datos ficticios y proveedores simulados: `corepack pnpm typecheck`, `corepack pnpm test`, `corepack pnpm supabase:test`, `corepack pnpm build` y las tandas E2E pertinentes. Para una regresión completa, recorrer la cadena indicada arriba, incluida `mutaciones-control-fiscal` y `mutaciones-cumplimiento-legal`, sin ejecutarlas simultáneamente.

- Checkout sin A y con A (RI/Monotributista): CUIT y dígito verificador, campos obligatorios, rechazo del propio emisor para ambos medios y aceptación legal por texto sin casilla.
- Fiscal: marcas caja/no facturado, reversión e historial, resumen por fecha de cobro en Argentina, autorización tardía y revisión con nota, bloqueo de nuevas emisiones sobre resolución vigente. Tras un rechazo confirmado, verificar que otro pedido pueda reservar el siguiente número autorizado sin perder el intento rechazado.
- Devoluciones: diálogo de cancelación, referencia obligatoria para cierre y navegación Pendientes/Hechas. Mercado Pago: aviso genérico sin token por email, cancelados que no bloquean compras, reemplazo aprobado, contracargos y firma con ventana de cinco minutos.
- Legal: altas limitadas/deduplicadas de quejas, vencimiento provisional y cotejo anual, registro de fecha real de respuesta, constancias con estados y reenvío controlado, identidad/Data Fiscal validado e `issuer_snapshot` inmutable. Las facturas históricas sin copia usan datos vigentes.
- Recorrido visual en celular y escritorio, teclado y foco del diálogo, primer acceso al BOTÓN DE ARREPENTIMIENTO sin scroll, enlaces legales y comprobantes A/B con QR, IVA contenido, exento y centavos.

No hay variables nuevas para control fiscal ni cumplimiento legal. Se reutilizan los nombres de ARCA, Resend y `SITE_URL` (que también alimenta el SEO). Los agentes no leen archivos `.env*`; el responsable configura los valores por ambiente. La guía de preparación de [cumplimiento legal](../build/2026-12-14-cumplimiento-legal/01-validacion-manual.md) y la de [control fiscal](../build/2026-12-15-factura-a-control-fiscal/01-validacion.md) detallan los pasos humanos; no ejecutarlos como parte de una prueba local.

### Panel de administración

El acceso administrativo vive en `/admin`. El primer superadministrador se crea manualmente en Supabase local: abrí Studio,
agregá un usuario desde Authentication con una contraseña elegida en ese momento y ejecutá el bloque SQL del paso
[`03-crear-primer-superadministrador.md`](../build/2026-12-04-admin-acceso/03-crear-primer-superadministrador.md) con su nombre y email.
La contraseña no se copia a código ni a documentación. `pnpm supabase:reset` recrea Auth y elimina ese usuario local; repetí el
procedimiento después de cada reset. Para actualizar la configuración local de Auth, reiniciá Supabase con `pnpm supabase:stop`
y `pnpm exec supabase start`.

El panel incluye login, cambio obligatorio de contraseña, usuarios y roles. La autorización se comprueba en el servidor en cada
página y acción. `services/admin-datos.ts` usa la service role exclusivamente desde el servidor.

### Catálogo del panel

`/admin/productos` y `/admin/categorias` administran el catálogo según los permisos del rol (Productos, Precios y Categorías).
Cada producto tiene fotos (hasta 5, de hasta 5 MB, JPEG, PNG o WebP), variantes de un solo atributo, precio, oferta, costo
   interno y alícuota de IVA (21 %, 10,5 % o exento; se guarda para el snapshot y la revisión fiscal posterior). El costo vive únicamente en
`product_costs` (sin acceso público) y el historial de precios en `product_price_history`.

Todas las escrituras pasan por las funciones SQL `admin_catalog_*` (transaccionales, auditadas, solo `service_role`) que llama
`services/admin-catalogo-datos.ts`, el nuevo consumidor de la service role junto con `services/compra-datos.ts` y
`services/admin-datos.ts`. Las fotos no pasan por una Server Action: el servidor emite una URL firmada (`upsert: false`), el
navegador sube directo al bucket `product-images` y el servidor verifica el contenido real (firma de bytes) antes de asociarla.

`/admin/productos/planilla` carga y actualiza productos desde un archivo CSV (plantilla descargable, separador `;` o `,`, UTF-8,
hasta 500 filas y 512 KB, con vista previa antes de confirmar). Las filas con error se informan y no se aplican.

## Variables de los e2e

| Variable | Qué hace |
|---|---|
| `E2E_PORT` | Puerto del servidor de los e2e (por defecto 3000). |
| `E2E_FRESH_SERVER=1` | No reutiliza un servidor ya levantado: arranca uno nuevo. |
| `E2E_SIN_CONFIG=1` | Modo sin configuración: solo corre `sin-configuracion.spec.ts` contra `next start`; exige que `.env.local` y las variables de Supabase estén ausentes. |

**Regresión con las features de sucursales y SEO:**
- Correr los E2E con `E2E_FRESH_SERVER=1` (y `--workers=1`): `sucursales-informativas.spec.ts` escribe `settings` (sucursales y enlaces de Maps) y corre en serie, con servidor propio, al final de la cadena de mutaciones; no debe reutilizar un servidor ya abierto.
- Tener `SITE_URL` cargada localmente (`.env.local`, que el responsable completa; los agentes no lo leen) con un origen localhost válido, por ejemplo el del `E2E_PORT` en uso. `seo-base.spec.ts` la necesita; si falta o es inválida, el E2E de SEO se declara «E2E NO EJECUTADOS» y la regresión no se considera verde aunque la tanda `e2e-chromium` termine sin fallas.
- Localmente `VERCEL_ENV` no está definida, así que las páginas salen con `noindex` y `/sitemap.xml` responde 404. Para ver el XML de producción se inicia temporalmente `next dev` con `VERCEL_ENV=production` y `SITE_URL` localhost solo en ese proceso, como indica la [guía de SEO](../build/2026-12-20-seo-base/01-configurar-site-url.md).
- Las pruebas pgTAP de la migración de sucursales están en `supabase/tests/database/sucursales-informativas.test.sql`; la base local debe tener aplicada la migración `20261220120000` (`supabase migration up --local`, sin reset).

**Guarda "solo base local":** `playwright.config.ts` carga `.env.local` (si existe) y, antes de levantar el servidor y de
correr cualquier spec, aborta si `NEXT_PUBLIC_SUPABASE_URL` no apunta exactamente a `127.0.0.1` o `localhost` (o falta o no es
una URL), sin imprimir el valor. Los e2e nunca corren contra una base remota. No aplica con `E2E_SIN_CONFIG=1`.

### Verificar el funcionamiento sin `.env.local` (CA-13)

Se hace en una copia limpia, sin `.env.local` ni las variables de Supabase en el entorno del shell:

1. Copiá el proyecto a una carpeta nueva sin `.env*`, `node_modules` ni `.next`.
2. En la copia: `pnpm install --frozen-lockfile` y `pnpm build` (debe terminar; las rutas aparecen dinámicas).
3. En una terminal PowerShell exclusiva para esa copia, definir los flags y ejecutar la suite (servidor `next start`):

   ```powershell
   $env:E2E_SIN_CONFIG = '1'
   $env:E2E_FRESH_SERVER = '1'
   $env:E2E_PORT = '3100'
   corepack pnpm test:e2e --workers=1
   ```

Cerrar esa terminal al terminar para no conservar los flags en las pruebas habituales.

## Scripts de pnpm

| Script | Qué hace |
|---|---|
| `pnpm dev` | App en modo desarrollo (`next dev`) |
| `pnpm build` | Build de producción (`next build`) |
| `pnpm start` | Sirve el build (`next start`) |
| `pnpm typecheck` | Chequeo de tipos (`tsc --noEmit`) |
| `pnpm test` | Tests unitarios (Vitest, `tests/unit`) |
| `pnpm test:e2e` | Tests e2e (Playwright, `tests/e2e`); levanta `next dev` si no hay un servidor en el puerto 3000 |
| `pnpm supabase:start` / `supabase:stop` / `supabase:status` | Supabase local (CLI del proyecto, requiere Docker) |
| `pnpm supabase:reset` | Recrea la base local: migraciones + seed (solo local) |
| `pnpm supabase:test` | Pruebas pgTAP de la base (`supabase test db`) |

## Estructura

```text
app/                  -> App Router: layout.tsx y globals.css (aquí viven los tokens de diseño)
app/(store)/          -> portal público: layout común, inicio, tienda, producto/[slug], contacto (sucursales y mapas), faq, carrito, checkout, compra-exitosa, arrepentimiento y opengraph-image
app/robots.ts, app/sitemap.xml/  -> robots.txt y sitemap según VERCEL_ENV y SITE_URL (lib/seo/, lib/site-url.ts, components/seo/JsonLd.tsx)
app/not-found.tsx     -> 404 global con la estructura de la tienda
components/           -> shared (íconos, botones, campos de formulario, selector de cantidad) y store (encabezado, footer, tarjetas, filtros, panel de compra, carrito, checkout...)
services/             -> lógica y acceso a datos de catálogo, compra, administración, métricas, devoluciones, ARCA, Mercado Pago y correo
types/                -> tipos del catálogo y de la compra (pedidos.ts)
utils/                -> utilidades puras (búsqueda, parámetros, paginación, WhatsApp, formato, carrito, pedido, plantillas...)
lib/supabase/         -> env.ts (validación de variables), client.ts (navegador), server.ts (servidor) y admin.ts (service role, solo servidor)
lib/auth/             -> sesión administrativa verificada y decisiones puras de rutas
app/admin/            -> acceso, inicio, usuarios, roles, catálogo/planilla, pedidos, clientes, arrepentimientos, devoluciones, configuración y facturas
app/api/mercado-pago/ -> webhook firmado (runtime Node)
lib/arca/             -> cálculo fiscal, WSAA/WSFE de homologación, ticket persistente y QR
lib/mercado-pago/     -> API de pagos de prueba y firma del webhook
components/admin/     -> panel, navegación, formularios y acciones administrativas
proxy.ts              -> refresco de sesión y redirección optimista para /admin
lib/carrito/          -> almacén del carrito en el navegador y su hook
lib/validations/      -> esquemas de validación compartidos entre navegador y servidor
lib/content/          -> contenido fijo de marca, preguntas frecuentes y textos de la compra
supabase/             -> config.jsonc, migrations/ (única copia del SQL), seed.sql (solo local) y tests/database/ (pgTAP)
build/                -> manifest.md y pasos manuales por ambiente
tests/unit/           -> tests de Vitest
tests/e2e/            -> tests de Playwright
.env.local.example    -> plantilla de nombres de variables; la completa manualmente el responsable
```

Los tokens de diseño (colores HSL, radio, sombras, gradiente del hero y tipografías) se definen solo en `app/globals.css`
(lo verifica `tests/unit/tokens.test.ts`) y se usan como utilidades de Tailwind (`bg-primary`, `text-foreground`,
`shadow-card`, `rounded-lg`, `font-heading`, `bg-hero-gradient`, `bg-whatsapp`, `bg-badge-new`).

## Notificaciones por email (Resend)

La notificación de pedido nuevo usa Resend en el servidor. `RESEND_API_KEY` es un secreto privado y `SITE_URL` es el origen canónico usado para formar el enlace administrativo del aviso. En producción y preview se configura `SITE_URL` con HTTPS; en desarrollo local se permite `http://localhost` o `http://127.0.0.1`.

En local, el responsable toma los nombres de variables de `.env.local.example`, completa su `.env.local` ignorado por git y reinicia el servidor de desarrollo después de cambiar esos valores. No compartas ni copies los valores a documentación, chat, código o logs. Los agentes no leen archivos `.env*`.

En Vercel, el responsable carga `RESEND_API_KEY` como variable secreta de servidor y define `SITE_URL` con el origen público canónico para Preview y Production según corresponda. Luego crea un deployment nuevo o redeploya para que la aplicación reciba los cambios. No habilites el correo al cliente mientras no haya dominio propio y remitente verificados en Resend.

`SITE_URL` también es la base de las URLs absolutas de SEO (canónicas, Open Graph, `robots.txt` y sitemap): en Production debe ser el origen real del sitio; Preview y local nunca se indexan. Ver [Infraestructura](infraestructura.md#site_url-y-seo-por-ambiente).

Después de aplicar `supabase/migrations/20261212120000_notificaciones_mail.sql` mediante el procedimiento de [`build/2026-12-08-notificaciones-mail/01-aplicar-migracion.md`](../build/2026-12-08-notificaciones-mail/01-aplicar-migracion.md), una persona con permisos `SETTINGS:VIEW` puede consultar la sección «Notificaciones por email» de `/admin/configuracion`; para editar hace falta `SETTINGS:EDIT`. La casilla privada recibe los avisos internos. Si queda vacía, se usa el email público del comercio en `settings`; un destinatario inválido se omite. El remitente y el interruptor de cliente se guardan en la misma sección. El cliente inicia apagado; tras verificación operativa del dominio y remitente, una persona autorizada puede seleccionar el remitente verificado y habilitarlo. Seguí [`02-configurar-resend-y-validar.md`](../build/2026-12-08-notificaciones-mail/02-configurar-resend-y-validar.md) para la comprobación manual por ambiente, sin enviar pruebas a compradores reales.

El checkout programa notificaciones únicamente para pedidos recién creados y usa `after()` después de la respuesta. Cada audiencia tiene un plazo de cinco segundos; fallos detectables generan logs con códigos sin datos personales. Los avisos comerciales de pedido no tienen reenvío ni notificación adicional de pago confirmado de Mercado Pago. Las constancias legales usan otro circuito persistido con reintento manual controlado. Una terminación abrupta puede perder el aviso y también impedir el log.

## Flujo del kit y validación

El TSOFT AI Dev Kit v5 conserva el alcance aprobado en `docs-features/<feature>/task.md` y el trabajo/estado local en `tsoft-dev/<feature>/`. El Paso 0 usa `relevar-feature`; la sesión principal usa `orquestador` para explorador, planificador, revisión del plan, desarrollador, documentador y QA. El IA Maker aprueba cada paso y firma input/plan. No se escribe código sin plan firmado, no se agrega una dependencia sin aprobación y no se hace commit/push sin pedido explícito. Los subagentes del flujo no hablan directamente con el IA Maker.

Los scripts se ejecutan desde la raíz con ruta relativa y `/`, por ejemplo `node tsoft-kit/scripts/estado.mjs ver <feature>` y `node tsoft-kit/scripts/verificar-kit.mjs`. Las firmas requieren permiso explícito. Un estado de implementación anotado en una task no reemplaza una firma ni autoriza el paso siguiente. El quality gate opcional no está configurado según `AGENTS.md`; si se incorpora, no se omiten sus reglas.

Validación mínima de cambios de aplicación: `corepack pnpm typecheck`, `corepack pnpm test`, `corepack pnpm build`; además pgTAP para reglas de base y E2E/recorrido visual de los flujos afectados. Nunca contra producción. La actualización documental del 14/12 no ejecutó esas suites; sus totales/resultados actuales están **a confirmar**, sin reutilizar cifras de entregas anteriores como evidencia vigente.

Los ajustes de interfaz de `fix/devoluciones-ui`, las correcciones de revisión, Factura A/control fiscal, el hotfix de numeración y cumplimiento legal están integrados hasta `eeaeb4e`. Las tasks preservan requisitos e historia aprobados; su cabecera agrega el estado de implementación comprobado en git.

## Infraestructura

Ambientes, bases, variables por ambiente, reglas para no romper producción y operaciones de staging: ver [`docs/infraestructura.md`](infraestructura.md).

## Pendientes para producción

El pase requiere ARCA productivo (certificado y punto de venta web services propio), Mercado Pago real, Resend verificado y activación de correo al cliente, plan de migraciones y traslado de datos, revisión jurídica de textos, Data Fiscal real, AAIP, aprobación contable de comprobantes/otros tributos/domicilio del receptor A y cotejo de feriados 2027. Ver [Infraestructura](infraestructura.md#pendientes-para-producción). Las pruebas locales no reemplazan esa preparación.

## Capturas de pantalla (documentación y video)

Las capturas de `docs/capturas/` se regeneran con datos ficticios, solo en la base local:

1. `pnpm exec supabase db reset` (carga `supabase/seed.sql`).
2. `docker exec -i supabase_db_libreria-blanco psql -U postgres -v ON_ERROR_STOP=1 -q < supabase/capturas/datos-demo.sql`
   (pedidos en distintos estados, facturas A y B simuladas, marca en caja, devolución, arrepentimiento y queja).
3. `pnpm build` y `pnpm exec playwright test -c playwright.capturas.config.ts` (servidor de producción, idioma es-AR,
   CUIT y punto de venta de ejemplo para la vista previa; no llama a ARCA ni envía correos).

El script no limpia la base: es de demostración. Para volver a los tests, repetir el paso 1.
