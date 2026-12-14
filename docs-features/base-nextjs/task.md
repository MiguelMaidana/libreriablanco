# Feature: Base del proyecto Next.js (base-nextjs)

Estado: Aprobado por IA Maker  
Fecha de creación: 2026-12-02  
Última actualización: 2026-12-14

Fecha de aprobación: 2026-12-02

Estado de implementación (revisión 2026-12-14): Cerrada e integrada en `rehacer` el 2026-12-02 (`9396094`).

El contenido aprobado se conserva como registro del alcance y del contexto de su relevamiento; las referencias a «hoy», borradores o pasos no iniciados describen ese momento. Esta cabecera no registra nuevas aprobaciones ni firmas del kit.

## Resumen

Crear la base técnica de la aplicación Librería Blanco: proyecto Next.js (App Router) + TypeScript + Tailwind con pnpm,
Supabase local (CLI como devDependency, con Docker) con estructura de migraciones vacía y clientes de servidor y
navegador, variables documentadas en `.env.ejemplo`, una página de inicio mínima, tests unitarios (Vitest) y e2e
(Playwright) funcionando con un test de humo cada uno, y los tokens exactos de diseño del sitio de referencia (colores
HSL, radio, sombras, gradiente del hero y tipografías Montserrat / Open Sans).

## Problema

El proyecto se rehace desde cero en la rama `rehacer` y no tiene código. Las features siguientes (empezando por
`tienda-publica`) necesitan una base común ya configurada: framework, estilos, acceso a Supabase, variables de entorno,
tests y tokens visuales. Sin ella, cada feature tomaría esas decisiones por su cuenta.

## Objetivo

Que un desarrollador clone el repo, instale con pnpm, levante Supabase local y la app, vea la página de inicio con la
identidad visual de Librería Blanco, y que los tests unitarios y e2e de humo pasen.

## Actores involucrados

- Desarrollador / agentes del kit: usan la base para construir las features siguientes.
- Visitante del portal público: solo ve la página de inicio mínima (todavía sin tienda).
- Supabase local (CLI + Docker): base de datos, Auth y Storage del entorno de desarrollo.

## Estado actual verificado

- No hay código de aplicación: el repo solo contiene `docs/referencia/`, `.gitignore`, `.gitattributes` y los archivos del kit.
- `.gitignore` ya ignora `node_modules`, `.next`, `test-results`, `playwright-report`, `*.tsbuildinfo`, `.env` y `.env.*`,
  con la excepción `!.env.ejemplo`.
- No existe `package.json`, ni carpeta `supabase/`, ni configuración de tests.
- `docs/referencia/sitio-referencia-blanco-shelf.md`, sección "Tokens exactos (extraídos del CSS publicado del sitio,
  2026-12-02)", define tipografías y variables HSL (ver "Contratos y datos conocidos").
- La spec maestra (`docs/referencia/LIBRERIA_BLANCO_MASTER_SPEC_v0.4.md`, sección 70) pone "Base Next.js" y
  "Design System" como primeros pasos de implementación.

## Conocimiento aportado por el IA Maker

- Stack decidido: Next.js (App Router) + TypeScript + Supabase + Tailwind, deploy en Vercel, pnpm.
- Los tokens de la sección "Tokens exactos" son **definitivos** (no provisionales) y se usan tal cual.
- Docker Desktop está instalado en el entorno de desarrollo (versión 29.9).
- La Supabase CLI **no** está instalada globalmente: va como devDependency del proyecto (paquete `supabase`) y se usa con
  `pnpm exec supabase ...`.
- pnpm **no** está instalado globalmente: se usa vía corepack (campo `packageManager` en `package.json`) o `npx pnpm`.
  Queda documentado como requisito.
- Sin pantallas de la tienda: van en la feature siguiente, `tienda-publica`.

## Flujo principal

1. El desarrollador clona el repo, habilita pnpm (corepack o `npx pnpm`) e instala dependencias.
2. Copia `.env.ejemplo` a su archivo local de variables y completa los valores que le da Supabase local.
3. Levanta Supabase local con `pnpm exec supabase start` (requiere Docker) y la app en modo desarrollo.
4. Abre `/` y ve la página de inicio mínima con los colores y tipografías de Librería Blanco.
5. Corre los tests unitarios y e2e de humo: pasan, aun sin Supabase levantado.

## Requerimientos funcionales

- RF-01: Proyecto Next.js con App Router y TypeScript en modo estricto, gestionado con pnpm y con `packageManager`
  declarado en `package.json`.
- RF-02: Tailwind configurado con los tokens de diseño de "Contratos y datos conocidos" disponibles como utilidades
  (colores, radio, sombras, gradiente del hero, familias tipográficas), definidos en un solo lugar.
- RF-03: Tipografías Montserrat (títulos) y Open Sans (texto) cargadas y aplicadas por defecto.
- RF-04: Supabase CLI como devDependency (paquete `supabase`), proyecto Supabase local inicializado y carpeta de
  migraciones creada y vacía.
- RF-05: Cliente de Supabase para servidor y cliente para navegador, listos para usar por las features siguientes.
- RF-06: `.env.ejemplo` con las claves necesarias, sin valores reales.
- RF-07: Página de inicio mínima en `/` que muestre "Librería Blanco" usando los tokens de diseño, sin depender de Supabase.
- RF-08: Vitest configurado con un test unitario de humo.
- RF-09: Playwright configurado con un test e2e de humo que abra `/`.
- RF-10: Scripts de pnpm para desarrollo, build, tests unitarios, tests e2e y Supabase local.
- RF-11: Requisitos del entorno (Node, pnpm vía corepack/`npx pnpm`, Docker para Supabase local) y pasos del flujo
  principal documentados en `docs/desarrollo.md`, enlazado desde `AGENTS.md` con una referencia breve (el `AGENTS.md` se
  mantiene corto porque lo leen todos los agentes en cada llamada; el `README.md` de la raíz es del kit y no se usa).

## Reglas de negocio

- RN-01: Ninguna regla de negocio en esta feature (no hay dominio todavía).

## Contratos y datos conocidos

- Tokens de diseño (fuente: `docs/referencia/sitio-referencia-blanco-shelf.md`, "Tokens exactos"; usar tal cual):

  | Token | Valor |
  |---|---|
  | `--background` | `0 0% 99%` |
  | `--foreground` | `0 0% 12%` |
  | `--card` / `--popover` | `0 0% 100%` |
  | `--primary` | `0 72% 51%` |
  | `--primary-foreground` | `0 0% 100%` |
  | `--secondary` | `0 0% 96%` |
  | `--muted` / `--muted-foreground` | `0 0% 95%` / `0 0% 45%` |
  | `--accent` / `--accent-foreground` | `0 85% 96%` / `0 72% 41%` |
  | `--destructive` | `0 84.2% 60.2%` |
  | `--border` / `--input` | `0 0% 90%` |
  | `--ring` | `0 72% 51%` |
  | `--radius` | `.5rem` |
  | `--hero-gradient` | `linear-gradient(135deg, hsl(0 72% 51%) 0%, hsl(0 80% 40%) 100%)` |
  | `--card-shadow` | `0 2px 12px -2px hsl(0 0% 0% / .08)` |
  | `--card-shadow-hover` | `0 8px 24px -4px hsl(0 0% 0% / .12)` |

  Valores HSL en convención shadcn/ui (se consumen como `hsl(var(--primary))`). Usar esa convención de variables **no**
  implica adoptar la librería shadcn/ui.
- Verde de WhatsApp: `#25D366` (no es variable del sitio de referencia).
- Tipografías: Montserrat para títulos, Open Sans para texto (Google Fonts).
- Variables de entorno (spec, sección 64): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY` (solo servidor, nunca expuesta al navegador), `NEXT_PUBLIC_WHATSAPP_NUMBER`.
- Nombre del archivo de ejemplo: `.env.ejemplo` (ya contemplado en `.gitignore`).

## Casos borde y manejo de errores

- Faltan variables de Supabase: la app levanta igual y `/` se ve (no usa Supabase). Cuando un código pide un cliente de
  Supabase, se produce un error claro que nombra la variable faltante, sin exponer valores.
- Supabase local no está levantado (o Docker apagado): los tests de humo unitario y e2e pasan igual, porque no dependen
  de Supabase.
- pnpm no instalado globalmente: el desarrollador puede usar corepack o `npx pnpm`, según la documentación de RF-11.

## Restricciones técnicas ya decididas

- Una sola aplicación Next.js full-stack (spec sección 2.1).
- Next.js App Router + TypeScript estricto + Tailwind + pnpm; deploy futuro en Vercel.
- Supabase local con Supabase CLI como devDependency (`supabase`), usada con `pnpm exec`; requiere Docker.
- pnpm vía corepack (`packageManager`) o `npx pnpm`; no se asume instalación global.
- Vitest para unitarios y Playwright para e2e.
- Tokens de diseño exactos de la sección "Tokens exactos", sin cambios.
- `SUPABASE_SERVICE_ROLE_KEY` nunca en código que llegue al navegador.
- Sin dependencias fuera de las necesarias para lo anterior sin aprobación del IA Maker.

## Criterios de aceptación

- [ ] CA-01: En un clon limpio, `pnpm install` y `pnpm build` terminan sin errores, con pnpm obtenido vía corepack o `npx pnpm`.
- [ ] CA-02: Con la app en desarrollo, `/` muestra "Librería Blanco" con Montserrat en el título, Open Sans en el texto y
      el color `--primary` (`hsl(0 72% 51%)`), sin Supabase levantado.
- [ ] CA-03: Todos los tokens de "Contratos y datos conocidos" están definidos en un solo lugar con los valores exactos y
      se pueden usar como utilidades de Tailwind.
- [ ] CA-04: `pnpm exec supabase start` levanta Supabase local con Docker; existe la carpeta de migraciones sin migraciones.
- [ ] CA-05: Existen el cliente de Supabase de servidor y el de navegador; el de navegador no referencia `SUPABASE_SERVICE_ROLE_KEY`.
- [ ] CA-06: Sin las variables de Supabase, pedir un cliente produce un error que nombra la variable faltante; `/` sigue funcionando.
- [ ] CA-07: `.env.ejemplo` lista las variables de "Contratos y datos conocidos" sin valores reales.
- [ ] CA-08: El test unitario de humo pasa con su script de pnpm.
- [ ] CA-09: El test e2e de humo abre `/` y pasa con su script de pnpm, sin Supabase levantado.
- [ ] CA-10: TypeScript en modo estricto sin errores de tipos.
- [ ] CA-11: `docs/desarrollo.md` documenta los requisitos del entorno (Node, pnpm, Docker) y los pasos para levantar el
      proyecto, y `AGENTS.md` lo enlaza sin duplicar su contenido.

## Fuera de alcance

- Pantallas de la tienda (header, hero, categorías, productos, carrito, checkout, botón flotante de WhatsApp): feature `tienda-publica`.
- Color del badge "NUEVO" (verde, sin valor en el relevamiento): se define en `tienda-publica`.
- Admin, login y roles.
- Tablas, migraciones con contenido, RLS y datos de ejemplo.
- Proyecto Supabase en la nube y configuración/deploy en Vercel.
- Adopción de la librería de componentes shadcn/ui.
- Quality gate (oxlint/oxfmt y hooks): se configura aparte con la skill `tsoft-quality-gate-ts-js`.

## Dependencias y recursos

- `docs/referencia/sitio-referencia-blanco-shelf.md` — sección "Tokens exactos" (paleta, radio, sombras, tipografías).
- `docs/referencia/LIBRERIA_BLANCO_MASTER_SPEC_v0.4.md` — secciones 2, 39, 63, 64, 65 y 70.
- Docker Desktop (requisito para Supabase local).
- `resources/` — Sin recursos adjuntos.

## Preguntas pendientes

Ninguna.

## Decisiones aprobadas

- 2026-12-02: tokens de diseño exactos de "Tokens exactos", definitivos (respuesta 1B).
- 2026-12-02: Supabase CLI + Docker; tests de humo independientes de Supabase (respuesta 2A).
- 2026-12-02: Supabase CLI como devDependency (`supabase`) con `pnpm exec`; pnpm vía corepack o `npx pnpm`, documentado como requisito.
- 2026-12-02: sin variables de Supabase la app levanta y el error aparece al pedir un cliente, nombrando la variable (respuesta 3A).
- 2026-12-02: requisitos y arranque local en `docs/desarrollo.md`, enlazado desde `AGENTS.md` (respuesta 4B).

- 2026-12-02: task aprobada sin cambios por el responsable del proyecto.

## Aprobación

Relevado con el IA Maker el 2026-12-02 y aprobado sin cambios por el responsable del proyecto el 2026-12-02.
La firma del input (`node tsoft-kit/scripts/estado.mjs firmar base-nextjs input`) la registra el responsable en su
terminal; sin esa firma el Orquestador no arranca.
