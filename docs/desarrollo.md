# Desarrollo local — Librería Blanco

Cómo levantar el proyecto en tu máquina. El contexto general del proyecto está en `AGENTS.md`.

## Requisitos

- **Node 22**.
- **pnpm**, sin instalación global: se obtiene con corepack (usa el campo `packageManager` de `package.json`) o con `npx pnpm`.
  - Con corepack: ejecutá `corepack enable` una vez y después usá `pnpm <comando>`.
  - Sin corepack: anteponé `npx` a cada comando (`npx pnpm install`, `npx pnpm dev`, ...).
- **Docker Desktop** encendido, solo para Supabase local.
- **Internet** al instalar, al compilar (`pnpm build` descarga las fuentes de Google y las autoaloja) y al bajar las imágenes de Supabase.

## Pasos

1. Instalá las dependencias:

   ```powershell
   pnpm install
   ```

2. Copiá `.env.ejemplo` a `.env.local` y completá los valores. Los de Supabase local salen de `pnpm exec supabase status`
   (paso 3). `SUPABASE_SERVICE_ROLE_KEY` es solo para servidor. `.env.local` está ignorado por git: no lo subas.

3. Levantá Supabase local (requiere Docker Desktop encendido; la primera vez descarga imágenes y tarda):

   ```powershell
   pnpm exec supabase start
   pnpm exec supabase status
   ```

4. Levantá la app y abrí <http://localhost:3000>:

   ```powershell
   pnpm dev
   ```

   La página de inicio no usa Supabase: se ve aunque falten las variables o Supabase esté apagado. Los clientes de Supabase
   (`lib/supabase/client.ts` y `lib/supabase/server.ts`) lanzan un error que nombra la variable faltante cuando se los pide
   sin configurar.

5. Tests. Los de humo no dependen de Supabase. Para los e2e, descargá Chromium una sola vez:

   ```powershell
   pnpm exec playwright install chromium
   pnpm test
   pnpm test:e2e
   ```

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

## Estructura creada

```text
app/                  -> App Router: layout.tsx, page.tsx y globals.css (aquí viven los tokens de diseño)
lib/supabase/         -> env.ts (validación de variables), client.ts (navegador) y server.ts (servidor)
supabase/             -> configuración de Supabase local (config.jsonc) y migrations/ (vacía)
tests/unit/           -> tests de Vitest
tests/e2e/            -> tests de Playwright
.env.ejemplo          -> claves de entorno necesarias, sin valores
```

Los tokens de diseño (colores HSL, radio, sombras, gradiente del hero y tipografías) se definen solo en `app/globals.css`
y se usan como utilidades de Tailwind (`bg-primary`, `text-foreground`, `shadow-card`, `rounded-lg`, `font-heading`,
`bg-hero-gradient`).
