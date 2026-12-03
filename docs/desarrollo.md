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
   clave service role). `SUPABASE_SERVICE_ROLE_KEY` es solo para servidor. `.env.local` está ignorado por git: no lo subas.
   `NEXT_PUBLIC_WHATSAPP_NUMBER` no la usa la tienda: el número de WhatsApp sale de la tabla `settings`.

4. Cargá las migraciones y los datos de ejemplo (el seed solo se carga en local):

   ```powershell
   pnpm supabase:reset
   ```

   `supabase:reset` (`supabase db reset`) recrea la base local, aplica las migraciones de `supabase/migrations/` y carga
   `supabase/seed.sql`: 8 categorías, 29 productos visibles (más 3 ocultos para las pruebas), variantes y la configuración de
   ejemplo del comercio. **Nunca ejecutes el seed fuera de local** (ni `db reset --linked`): los datos son ficticios.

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
     `mutaciones` modifica datos con la service role local y los restaura; corre al final.

## Variables de los e2e

| Variable | Qué hace |
|---|---|
| `E2E_PORT` | Puerto del servidor de los e2e (por defecto 3000). |
| `E2E_FRESH_SERVER=1` | No reutiliza un servidor ya levantado: arranca uno nuevo. |
| `E2E_SIN_CONFIG=1` | Modo CA-13: solo corre `sin-configuracion.spec.ts` contra `next start`; exige que `.env.local` y las variables de Supabase estén ausentes. |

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
app/(store)/          -> portal público: layout común, inicio, tienda, producto/[slug], contacto y faq
components/           -> shared (íconos, botones, mensajes) y store (encabezado, footer, tarjetas, filtros, panel de compra...)
services/             -> acceso a datos (solo servidor): catalogo.ts y configuracion.ts
types/                -> tipos del catálogo
utils/                -> utilidades puras (búsqueda, parámetros, paginación, WhatsApp, formato, enlaces seguros...)
lib/supabase/         -> env.ts (validación de variables), client.ts (navegador) y server.ts (servidor)
lib/content/          -> contenido fijo de marca y preguntas frecuentes
supabase/             -> config.jsonc, migrations/ (única copia del SQL), seed.sql (solo local) y tests/database/ (pgTAP)
build/                -> manifest.md y pasos manuales por ambiente
tests/unit/           -> tests de Vitest
tests/e2e/            -> tests de Playwright
.env.ejemplo          -> claves de entorno necesarias, sin valores
```

Los tokens de diseño (colores HSL, radio, sombras, gradiente del hero y tipografías) se definen solo en `app/globals.css`
(lo verifica `tests/unit/tokens.test.ts`) y se usan como utilidades de Tailwind (`bg-primary`, `text-foreground`,
`shadow-card`, `rounded-lg`, `font-heading`, `bg-hero-gradient`, `bg-whatsapp`, `bg-badge-new`).
