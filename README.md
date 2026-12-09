# Librería Blanco

Tienda online y panel de administración para **Librería Blanco — Sucursal Murguiondo**, una librería escolar y comercial
de barrio en Argentina (útiles, papelería, arte, mochilas y libros).

El comprador navega el catálogo y compra **sin crear cuenta**, paga por **transferencia** o **Mercado Pago** y retira en el
local (los envíos se coordinan por WhatsApp). El comercio gestiona catálogo, pedidos, clientes, facturación electrónica
**ARCA** (opcional por pedido) y configuración desde un panel con **usuarios, roles y permisos**.

> **Estado:** la rama `rehacer` contiene la reconstrucción completa del sistema. Producción
> (https://libreriablanco.vercel.app, rama `main`) todavía corre la versión anterior. Ver [Estado](#estado-y-hoja-de-ruta).

---

## Funcionalidades

**Tienda pública**
- Inicio con destacados, ofertas, novedades y categorías; tienda con búsqueda, filtros y orden.
- Ficha de producto con variantes (p. ej. rayado / cuadriculado) y disponibilidad.
- Carrito persistente y checkout como invitado, con datos de facturación opcionales.
- Pago por transferencia (comprobante por WhatsApp) o Mercado Pago Checkout Pro.
- Contacto, preguntas frecuentes, botón de arrepentimiento y modo "compra pausada".

**Panel de administración** (`/admin`)
- Acceso con contraseña temporal y cambio obligatorio; usuarios y roles con permisos por módulo y acción.
- Catálogo: productos, variantes, fotos, precios y costos (con permiso propio), historial de precios, carga por planilla CSV y categorías.
- Pedidos: estados **Nuevo → Confirmado → Finalizado**, cancelación con motivo, historial, pagos de Mercado Pago e incidencias.
- Clientes con historial de compras; solicitudes de arrepentimiento.
- Facturación electrónica ARCA: siempre opcional por pedido, revisión del IVA por ítem, comprobante imprimible con QR y lista de pendientes de facturar.
- Dashboard con indicadores por período; configuración de la tienda, mensajes de WhatsApp y avisos por mail.

**Avisos por mail** (Resend): aviso a la librería por cada pedido nuevo; mail al comprador listo para habilitar con dominio propio.

## Stack

| Capa | Tecnología |
|---|---|
| Aplicación | [Next.js 16](https://nextjs.org) (App Router, Server Components, Server Actions) · React 19 · TypeScript |
| Estilos | Tailwind CSS v4 con tokens propios en `app/globals.css` |
| Datos | [Supabase](https://supabase.com): Postgres con RLS, Auth y Storage |
| Integraciones | ARCA (WSAA/WSFE) · Mercado Pago Checkout Pro · Resend |
| Tests | Vitest (unitarios) · pgTAP (base de datos) · Playwright (end-to-end) |
| Herramientas | pnpm (vía Corepack) · Supabase CLI · Vercel |

## Requisitos

- Node.js 22 o superior y Corepack habilitado (`corepack enable`): el repo fija la versión de pnpm en `package.json`.
- Docker Desktop (para Supabase local).

## Puesta en marcha local

```bash
corepack pnpm install
corepack pnpm supabase:start        # levanta Supabase en Docker
corepack pnpm supabase:reset        # aplica migraciones y carga el catálogo de ejemplo
cp .env.local.example .env.local    # completar con los valores que muestra `corepack pnpm supabase:status`
corepack pnpm dev                   # http://localhost:3000
```

Para entrar al panel hay que crear el primer superadministrador:
[`build/2026-12-04-admin-acceso/03-crear-primer-superadministrador.md`](build/2026-12-04-admin-acceso/03-crear-primer-superadministrador.md).

Las variables de entorno están descriptas en [`.env.local.example`](.env.local.example) y, por ambiente, en
[`docs/infraestructura.md`](docs/infraestructura.md). Nunca se versionan valores reales.

## Scripts

| Comando | Qué hace |
|---|---|
| `corepack pnpm dev` | Servidor de desarrollo |
| `corepack pnpm build` / `start` | Build de producción y servidor |
| `corepack pnpm typecheck` | Verificación de tipos (`tsc --noEmit`) |
| `corepack pnpm test` | Tests unitarios (Vitest) |
| `corepack pnpm supabase:test` | Tests de base de datos (pgTAP) |
| `corepack pnpm test:e2e --workers=2` | Tests end-to-end (Playwright; requiere Supabase local) |
| `corepack pnpm supabase:start` / `stop` / `status` / `reset` | Gestión de Supabase local |

## Estructura

```
app/(store)/          Tienda pública (inicio, tienda, producto, carrito, checkout, contacto, FAQ, arrepentimiento)
app/admin/            Panel: (acceso) login y contraseña · (panel) módulos protegidos por sesión y permisos
app/api/              Endpoints (webhook de Mercado Pago)
components/           UI: store/, admin/, shared/
services/             Lógica de negocio y acceso a datos (servidor)
lib/                  Validaciones, contenido, auth, clientes de Supabase, ARCA, Mercado Pago, mails
types/ · utils/       Tipos de dominio y utilidades
supabase/migrations/  Esquema SQL versionado (una migración por feature)
supabase/tests/       Tests pgTAP
tests/unit · tests/e2e  Vitest y Playwright
build/                Pasos operativos por ambiente y manifest de despliegue
docs/                 Documentación del proyecto
```

## Documentación

| Documento | Contenido |
|---|---|
| [Documentación técnica](docs/DOCUMENTACION_TECNICA.md) | Arquitectura, modelo de datos, seguridad y permisos, flujos clave, integraciones, testing |
| [Documentación funcional](docs/DOCUMENTACION_FUNCIONAL.md) | Recorrido de cada pantalla de la tienda y del panel, para el comercio |
| [Infraestructura y despliegue](docs/infraestructura.md) | Ambientes, bases de datos, variables por ambiente y reglas para no afectar producción |
| [Guía de desarrollo](docs/desarrollo.md) | Entorno local, convenciones y comandos |
| [Registro de cambios](docs/registro-cambios.md) | Correcciones posteriores a la integración (revisión y pruebas en el preview), con su commit |
| [Manifest de build](build/manifest.md) | Migraciones y pasos manuales por feature y ambiente |
| [Spec maestra](docs/referencia/LIBRERIA_BLANCO_MASTER_SPEC_v0.4.md) | Especificación funcional original del producto |
| [Estudio de mercado](docs/referencia/estudio-de-mercado.md) | Cómo vender en el rubro librería escolar y comercial |
| [Sitio de referencia](docs/referencia/sitio-referencia-blanco-shelf.md) | Look & feel objetivo de la tienda |

## Calidad

La rama `rehacer` se valida completa antes de cada integración: typecheck sin errores, **778** tests unitarios,
**655** tests de base de datos y **293** tests end-to-end, más build de producción y build sin variables de entorno.
Cada feature pasa por relevamiento, plan firmado por el responsable, desarrollo, documentación y **QA independiente**
(realizado por un agente distinto del que desarrolló).

## Despliegue

- **Producción:** Vercel despliega desde `main` (versión anterior, base Supabase de producción).
- **Preview / staging:** cada rama genera un deploy de Preview en Vercel contra la base `libreriablanco-staging`.
- Las migraciones se aplican con Supabase CLI según [`docs/infraestructura.md`](docs/infraestructura.md).
  **No** pushear `rehacer` a `main` sin el plan de pase a producción.

## Estado y hoja de ruta

Implementado en `rehacer`: tienda, carrito y checkout, panel completo, facturación ARCA, avisos por mail y Mercado Pago.

Pendiente:
- Preview en Vercel con staging y prueba de Mercado Pago en sandbox.
- Homologación ARCA con certificado propio.
- Dominio propio verificado en Resend (habilita el mail al comprador).
- Datos reales del comercio, textos legales (términos, privacidad, datos del vendedor) y notas de crédito.
- Plan de pase a producción y migración de la base anterior.

---

Proyecto privado de Librería Blanco. Todos los derechos reservados.
