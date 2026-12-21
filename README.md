# Librería Blanco

Tienda online y panel de administración para **Librería Blanco**, una librería escolar y comercial
de barrio en Argentina (útiles, papelería, arte, mochilas y libros).

El comprador navega el catálogo y compra **sin crear cuenta**, paga por **transferencia** o **Mercado Pago** y retira en el
local (los envíos se coordinan por WhatsApp). El comercio gestiona catálogo, pedidos, clientes, facturación electrónica
**ARCA** (opcional por pedido) y configuración desde un panel con **usuarios, roles y permisos**.

> **Estado:** la rama `rehacer` contiene la reconstrucción completa del sistema. Producción
> (https://libreriablanco.vercel.app, rama `main`) todavía corre la versión anterior. Ver [Estado](#estado-y-hoja-de-ruta).

Documentación revisada al **14/12/2026** contra `rehacer` (`eeaeb4e`). Staging tiene 26 migraciones aplicadas hasta `20261215165000_qa_legal`, según el parte operativo del responsable; el Preview vigente usa `rehacer`.

---

## Funcionalidades

**Tienda pública**
- Inicio con destacados, ofertas, novedades y categorías; tienda con búsqueda, filtros y orden.
- Ficha de producto con variantes (p. ej. rayado / cuadriculado) y disponibilidad.
- Carrito persistente y checkout como invitado, con solicitud opcional de factura A (CUIT validado, razón social y condición fiscal).
- Pago por transferencia (comprobante por WhatsApp) o Mercado Pago Checkout Pro.
- Contacto con las dos sucursales (Murguiondo, central y único punto de retiro online; Chilavert, informativa) con mapa y «Cómo llegar», preguntas frecuentes, términos y privacidad (borradores), identificación del proveedor, Data Fiscal y enlaces de reclamos.
- BOTÓN DE ARREPENTIMIENTO visible desde el inicio, constancia por pantalla y correo, precio sin impuestos nacionales y modo "compra pausada".
- Navegación inferior mobile, acciones de compra persistentes y manifest para agregar la tienda a inicio según el navegador; sin modo offline.
- SEO base: metadatos, canónicas, Open Graph, JSON-LD, `robots.txt` y sitemap (indexación solo en producción con `SITE_URL` válida).

**Panel de administración** (`/admin`)
- Acceso con contraseña temporal y cambio obligatorio; usuarios y roles con permisos por módulo y acción.
- Catálogo: productos, variantes, fotos, precios y costos (con permiso propio), historial de precios, carga por planilla CSV y categorías.
- Pedidos: estados **Nuevo → Confirmado → Finalizado**, cancelación con motivo y permiso propio para pedidos pagados, historial, pagos de Mercado Pago e incidencias.
- Devoluciones con vistas Pendientes/Hechas: registro manual del reintegro realizado y cierre automático con evidencia completa de Mercado Pago; arrepentimientos vinculados a la cancelación.
- Clientes con historial de compras; solicitudes de arrepentimiento.
- Facturación ARCA A/B en homologación: revisión de IVA, ticket persistente, comprobante privado con CAE/QR, estado fiscal por pedido, marcas Comprobante en caja / No se factura, revisión por doble comprobante y resumen por fecha de cobro.
- Libro de quejas con registro de respuesta, constancias por correo y calendario de feriados para vencimientos.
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

```powershell
corepack pnpm install
corepack pnpm supabase:start        # levanta Supabase en Docker
corepack pnpm supabase:reset        # aplica migraciones y carga el catálogo de ejemplo
Copy-Item .env.local.example .env.local # el responsable completa valores con supabase:status; no sobrescribir uno existente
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
| `corepack pnpm test:e2e --project=chromium --workers=1` | Primera tanda de Playwright; completar mobile y mutaciones según la guía de desarrollo |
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
supabase/migrations/  Esquema SQL versionado y correcciones, en orden por nombre (26 archivos)
supabase/tests/       Tests pgTAP
tests/unit · tests/e2e  Vitest y Playwright
build/                Pasos operativos por ambiente y manifest de despliegue
docs/                 Documentación del proyecto
```

## Documentación

| Documento | Contenido |
|---|---|
| [Guía de uso](docs/GUIA_DE_USO.md) | Pasos para la dueña y el equipo: pedidos, facturación, catálogo, reclamos y preparación de apertura |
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

El proyecto tiene suites Vitest, pgTAP y Playwright, además de typecheck y build. Las correcciones recientes incluyen pruebas de ticket ARCA, intentos abiertos, pago tras rechazo y devoluciones. La ejecución completa vigente y sus cantidades quedan **a confirmar**; esta revisión documental no ejecutó suites ni proveedores. Para E2E por tandas, dependencias y duplicaciones actuales, seguir [Desarrollo local](docs/desarrollo.md#e2e-por-tandas-y-dependencias).

El flujo del kit exige relevamiento, plan firmado por el responsable, desarrollo, documentación y QA independiente. Las aprobaciones del flujo se registran por separado del estado descriptivo de las tasks.

## Despliegue

- **Producción:** Vercel despliega desde `main` (versión anterior, base Supabase de producción).
- **Preview / staging:** cada rama genera un deploy de Preview en Vercel contra la base `libreriablanco-staging`.
- Las migraciones se aplican con Supabase CLI según [`docs/infraestructura.md`](docs/infraestructura.md).
  **No** pushear `rehacer` a `main` sin el plan de pase a producción.

## Estado y hoja de ruta

Integrado en `rehacer`: tienda, compra como invitado, panel, experiencia mobile, ARCA en homologación con ticket persistente, correo, Mercado Pago de prueba con conciliación activa, manejo de intentos abiertos y pago tras rechazo, cancelaciones/devoluciones. El historial registra una factura B autorizada y ticket reutilizado entre despliegues el 12/12/2026. No implica habilitación fiscal ni cobros reales en producción.

También están integrados los ajustes de devoluciones (`9fafb89`), correcciones de revisión (`cbe38b9`), Factura A y control fiscal (`ecba11f`), numeración ARCA tras rechazo (`cf8ea83`) y cumplimiento legal (`eeaeb4e`). El checkout no revela números ni enlaces de pedidos por ingresar un email. Los textos jurídicos requieren aprobación profesional.

## Pendientes para producción

- ARCA: certificado y punto de venta propio para web services, distinto del de Comprobantes en Línea; habilitación productiva del módulo, hoy fijo en homologación.
- Mercado Pago: credenciales reales y habilitación productiva; el módulo actual está limitado a pruebas.
- Resend: dominio y remitente propios verificados; probar entrega y encender mail al cliente.
- Aprobar el plan de migraciones y traslado de datos a producción con respaldo y recuperación, sin seed remoto.
- Reemplazar datos **(ejemplo)**, revisar textos legales con abogado, Data Fiscal real e inscripción AAIP.
- Confirmar con el contador formato de facturas, otros tributos y domicilio del receptor en Factura A (todavía no incorporado).
- Cotejar feriados del año actual y de 2027 y completar recorridos manuales de compra, cobro, facturación, devolución y atención.

Detalle y responsables en [Infraestructura](docs/infraestructura.md#pendientes-para-producción); resumen para el equipo en la [Guía de uso](docs/GUIA_DE_USO.md#12-pendientes-antes-de-abrir-al-público).

---

Proyecto privado de Librería Blanco. Todos los derechos reservados.
