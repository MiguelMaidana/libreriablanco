# Desarrollo local — Librería Blanco

Cómo levantar el proyecto en tu máquina. El contexto general del proyecto está en `AGENTS.md`.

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

3. Copiá `.env.ejemplo` a `.env.local` y completá los valores con los de `pnpm exec supabase status` (API URL, clave anon,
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
   pnpm test:e2e
   ```

   - `pnpm test`: unitarios (Vitest).
   - `pnpm supabase:test`: pruebas de base de datos (pgTAP, `supabase/tests/database/`); necesitan Supabase local arriba.
   - `pnpm test:e2e`: Playwright contra la app y Supabase local **con el seed cargado** (`pnpm supabase:reset`). El proyecto
     `mutaciones` (`cambios-en-base`, `pedidos` y `arrepentimiento`) escribe en la base local con la service role local y
     limpia lo que crea (los pedidos, clientes y solicitudes de prueba usan emails `@e2e.example`) y restaura lo que
     modifica; corre al final y en serie. Los e2e abortan si la base no es local.
   - El proyecto `mobile-chromium` ejecuta solo `tests/e2e/experiencia-mobile.spec.ts` a 360 × 800 px, separado del proyecto de escritorio. Para correrlo de forma aislada, usá `corepack pnpm test:e2e -- --project=mobile-chromium --workers=1`; requiere la misma Supabase local con seed.
   - `mercado-pago-admin.spec.ts` también escribe intentos e incidencias ficticias; Playwright lo encadena después de
     `admin-pedidos-qa` y limpia los registros de pago y el pedido de prueba.
   - En PCs con poca memoria, ejecutá la regresión completa con pocos workers (`pnpm test:e2e --workers=1`); los proyectos de mutaciones ya están encadenados para proteger la base local.

### Compra como invitado

El carrito vive en `localStorage` (`lb-carrito-v1`). `/carrito` y `/checkout` leen la configuración de `settings`; al confirmar,
una Server Action revalida los precios y la disponibilidad contra el catálogo y crea cliente, pedido e ítems con
`create_order` (service role, solo servidor). `/compra-exitosa?token=<uuid>` muestra el pedido (para transferencia, sus datos de transferencia,
retiro y WhatsApp) y `/arrepentimiento` guarda la solicitud y devuelve un código de constancia. Sin número de WhatsApp en
`settings` la compra queda deshabilitada con un mensaje amigable.

El checkout también permite elegir Mercado Pago Checkout Pro en modo de prueba. El retorno conserva el token del pedido y consulta su estado en el servidor; solo una notificación verificada confirma el pago. El detalle de `/admin/pedidos/<id>` muestra el medio, el estado, los intentos, el historial y las incidencias. La confirmación manual queda disponible para pedidos por transferencia.

Para probarlo se necesita un Preview público autorizado, una migración aplicada después de admin-pedidos y las variables de servidor `MP_TEST_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `MP_WEBHOOK_URL` y `MP_RETURN_URL_BASE`. Consultá [el paquete de build de Mercado Pago](../build/manifest.md#2026-12-15--mercado-pago). Los valores de las credenciales no se guardan en el repo ni en documentación. La verificación integral de webhook no funciona contra localhost.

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
interno y alícuota de IVA (21 %, 10,5 % o exento; solo se guarda el dato, no se factura). El costo vive únicamente en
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

**Guarda "solo base local":** `playwright.config.ts` carga `.env.local` (si existe) y, antes de levantar el servidor y de
correr cualquier spec, aborta si `NEXT_PUBLIC_SUPABASE_URL` no apunta exactamente a `127.0.0.1` o `localhost` (o falta o no es
una URL), sin imprimir el valor. Los e2e nunca corren contra una base remota. No aplica con `E2E_SIN_CONFIG=1`.

### Verificar el funcionamiento sin `.env.local` (CA-13)

Se hace en una copia limpia, sin `.env.local` ni las variables de Supabase en el entorno del shell:

1. Copiá el proyecto a una carpeta nueva sin `.env*`, `node_modules` ni `.next`.
2. En la copia: `pnpm install --frozen-lockfile` y `pnpm build` (debe terminar; las rutas aparecen dinámicas).
3. `E2E_SIN_CONFIG=1 E2E_FRESH_SERVER=1 E2E_PORT=3100 pnpm test:e2e` (servidor `next start`).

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
app/(store)/          -> portal público: layout común, inicio, tienda, producto/[slug], contacto, faq, carrito, checkout, compra-exitosa y arrepentimiento
app/not-found.tsx     -> 404 global con la estructura de la tienda
components/           -> shared (íconos, botones, campos de formulario, selector de cantidad) y store (encabezado, footer, tarjetas, filtros, panel de compra, carrito, checkout...)
services/             -> acceso a datos (solo servidor): catálogo, configuración, compra, pedidos, arrepentimiento y admin-datos
types/                -> tipos del catálogo y de la compra (pedidos.ts)
utils/                -> utilidades puras (búsqueda, parámetros, paginación, WhatsApp, formato, carrito, pedido, plantillas...)
lib/supabase/         -> env.ts (validación de variables), client.ts (navegador), server.ts (servidor) y admin.ts (service role, solo servidor)
lib/auth/             -> sesión administrativa verificada y decisiones puras de rutas
app/admin/            -> login, cambio de contraseña, inicio, usuarios, roles, productos (con planilla) y categorías
components/admin/     -> panel, navegación, formularios y acciones administrativas
proxy.ts              -> refresco de sesión y redirección optimista para /admin
lib/carrito/          -> almacén del carrito en el navegador y su hook
lib/validations/      -> esquemas de validación compartidos entre navegador y servidor
lib/content/          -> contenido fijo de marca, preguntas frecuentes y textos de la compra
supabase/             -> config.jsonc, migrations/ (única copia del SQL), seed.sql (solo local) y tests/database/ (pgTAP)
build/                -> manifest.md y pasos manuales por ambiente
tests/unit/           -> tests de Vitest
tests/e2e/            -> tests de Playwright
.env.ejemplo          -> claves de entorno necesarias, sin valores
```

Los tokens de diseño (colores HSL, radio, sombras, gradiente del hero y tipografías) se definen solo en `app/globals.css`
(lo verifica `tests/unit/tokens.test.ts`) y se usan como utilidades de Tailwind (`bg-primary`, `text-foreground`,
`shadow-card`, `rounded-lg`, `font-heading`, `bg-hero-gradient`, `bg-whatsapp`, `bg-badge-new`).

## Notificaciones por email (Resend)

La notificación de pedido nuevo usa Resend en el servidor. `RESEND_API_KEY` es un secreto privado y `SITE_URL` es el origen canónico usado para formar el enlace administrativo del aviso. En producción y preview se configura `SITE_URL` con HTTPS; en desarrollo local se permite `http://localhost` o `http://127.0.0.1`.

En local, el responsable toma los nombres de variables de `.env.ejemplo`, completa su `.env.local` ignorado por git y reinicia el servidor de desarrollo después de cambiar esos valores. No compartas ni copies los valores a documentación, chat, código o logs. Los agentes no leen archivos `.env*`.

En Vercel, el responsable carga `RESEND_API_KEY` como variable secreta de servidor y define `SITE_URL` con el origen público canónico para Preview y Production según corresponda. Luego crea un deployment nuevo o redeploya para que la aplicación reciba los cambios. No habilites el correo al cliente mientras no haya dominio propio y remitente verificados en Resend.

Después de aplicar `supabase/migrations/20261212120000_notificaciones_mail.sql` mediante el procedimiento de [`build/2026-12-08-notificaciones-mail/01-aplicar-migracion.md`](../build/2026-12-08-notificaciones-mail/01-aplicar-migracion.md), una persona con permisos `SETTINGS:VIEW` puede consultar la sección «Notificaciones por email» de `/admin/configuracion`; para editar hace falta `SETTINGS:EDIT`. La casilla privada recibe los avisos internos. Si queda vacía, se usa el email público del comercio en `settings`; un destinatario inválido se omite. El remitente y el interruptor de cliente se guardan en la misma sección. El cliente inicia apagado; tras verificación operativa del dominio y remitente, una persona autorizada puede seleccionar el remitente verificado y habilitarlo. Seguí [`02-configurar-resend-y-validar.md`](../build/2026-12-08-notificaciones-mail/02-configurar-resend-y-validar.md) para la comprobación manual por ambiente, sin enviar pruebas a compradores reales.

El checkout programa notificaciones únicamente para pedidos recién creados y usa `after()` después de la respuesta. Cada audiencia tiene un plazo de cinco segundos; fallos detectables generan logs con códigos sin datos personales. No hay reenvíos ni notificación de pago confirmado de Mercado Pago. Una terminación abrupta puede perder el aviso y también impedir el log.

### Validación externa informada — 2026-12-08

El IA Maker reportó typecheck sin errores, Vitest 725/725, pgTAP 602/602 después de un reset limpio, E2E 291/291 y build OK. Para ejecutar las validaciones localmente, usá `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm exec supabase test db` y `pnpm test:e2e`. pgTAP y E2E requieren Supabase local con seed; nunca ejecutes pruebas contra producción.

## Infraestructura

Ambientes, bases, variables por ambiente, reglas para no romper producción y operaciones de staging: ver [`docs/infraestructura.md`](infraestructura.md).
