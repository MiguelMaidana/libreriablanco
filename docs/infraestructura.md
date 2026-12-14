# Infraestructura y despliegue — Librería Blanco

Estado al 2026-12-08. Este documento describe **dónde vive cada cosa**, qué ambiente usa qué base y cómo se despliega.
**Nunca** se escriben aquí valores de claves, contraseñas ni tokens: solo nombres de variables y dónde se cargan.

## Mapa general

| Pieza | Producción | Staging / Preview | Local |
|---|---|---|---|
| Código | GitHub `MiguelMaidana/libreriablanco`, rama **`main`** (versión anterior) | rama **`rehacer`** (reconstrucción) | `C:\dev\tsoft\libreriablanco` (rama `rehacer`) |
| Sitio | Vercel `libreriablanco` → https://libreriablanco.vercel.app | Vercel `libreriablanco`, deploys de **Preview** por rama | `corepack pnpm dev` → http://localhost:3000 |
| Base de datos | Supabase **`libreriablanco`** (`mjnfhedqhftwuakgnvmj`, us-west-2) — esquema de la **versión anterior** | Supabase **`libreriablanco-staging`** (`blnizujzmgsvadreedyi`, Americas) — esquema de `rehacer` | Supabase local (Docker, CLI 3.4 vía `corepack pnpm exec supabase`) |
| Organización Supabase | `MiguelMaidana's Org` (plan Free, 2 proyectos activos) | idem | — |
| Mails | Resend (`RESEND_API_KEY`) — sin dominio propio: solo envía a la casilla dueña de la cuenta | idem | idem |

## Reglas de seguridad (no romper producción)

1. **Producción se despliega desde `main`.** Vercel publica en producción todo lo que entra a `main`. La reconstrucción
   vive en `rehacer`: **no pushear `rehacer` a `main`** hasta que se decida el pase a producción y se migre la base.
2. **La base de producción tiene el esquema viejo.** Las migraciones de `rehacer` no son compatibles con ella. Nunca
   correr `supabase db push` contra producción sin un plan de migración aprobado.
3. **Supabase no despliega migraciones solo.** En el proyecto de producción, la integración con GitHub tiene
   *Deploy to production* **apagado** y el branching automático requiere plan Pro (no activo). Verificado 2026-12-08.
4. **Variables separadas por ambiente en Vercel.** Las de Supabase de producción están cargadas **solo para Production**;
   las de staging se cargan **solo para Preview**. Así un preview nunca toca la base real.
5. **El repo local está vinculado a staging** (`supabase/.temp/project-ref`). El CLI 3.4 apunta a la base **local** por
   defecto; para tocar staging hay que pasar `--remote` explícitamente.

## Variables de entorno

Las carga el responsable (Vercel → Settings → Environment Variables, o `.env.local` en local). Los secretos van con tipo
**Sensitive** en Vercel.

| Variable | Uso | Production | Preview | Local |
|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto Supabase | ✅ prod | ✅ staging | ✅ local |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clave pública (RLS); en staging, publishable key `sb_publishable_…` | ✅ prod | ✅ staging | ✅ local |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave de servicio, **solo servidor** (`lib/supabase/admin.ts`); en staging, secret key `sb_secret_…` | ✅ prod (pasar a Sensitive) | ✅ staging (Sensitive) | ✅ local |
| `RESEND_API_KEY` | Envío de mails (Resend) | ✅ | ✅ | ✅ |
| `SITE_URL` | Origen público para enlaces de los mails | ⏳ | ⏳ URL del preview | `http://localhost:3000` |
| `ARCA_CUIT`, `ARCA_PUNTO_VENTA`, `ARCA_EMISOR_CONDICION` | Emisor de factura electrónica | ⏳ reales | ⏳ homologación | ficticios (solo previsualizar) |
| `ARCA_CERTIFICATE_PEM`, `ARCA_PRIVATE_KEY_PEM` | Certificado y clave de ARCA | ⏳ | ⏳ homologación | — |
| `MP_TEST_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` | Mercado Pago (Checkout Pro, modo prueba) | — | ⏳ credenciales de prueba | — |
| `MP_MODO_PRUEBA` | Flag de servidor. Usar `true` para el Access Token de prueba con prefijo `APP_USR-` | — | Según el prefijo del token | — |
| `MP_WEBHOOK_URL`, `MP_RETURN_URL_BASE` | URLs públicas de webhook y retorno | — | ⏳ URL del preview | — |

✅ cargada · ⏳ pendiente · — no aplica. Sin las variables de ARCA la facturación muestra "no configurada"; sin las de
Mercado Pago la opción aparece deshabilitada; sin `RESEND_API_KEY` no se envían mails (la compra funciona igual).

## Operaciones frecuentes

**Cancelaciones y devoluciones — pendiente en staging:** el despliegue aprobado contiene dos migraciones nuevas todavía no aplicadas a Supabase `libreriablanco-staging`. Aplicarlas en este orden mediante el flujo autorizado de migraciones, sin incluir el seed:

1. `supabase/migrations/20261215130000_cancelaciones_devoluciones.sql`, después de `20261215124000_mp_intentos_abiertos.sql`. Seguir [el paso de aplicación](../build/2026-12-12-cancelaciones-devoluciones/01-aplicar-migracion.md).
2. `supabase/migrations/20261215140000_cancelaciones_correcciones.sql`, después de la migración anterior. Seguir [el paso de aplicación de correcciones](../build/2026-12-13-cancelaciones-correcciones/01-aplicar-migracion.md).

Después, verificar las migraciones registradas y completar las comprobaciones manuales descritas en [validación del circuito](../build/2026-12-12-cancelaciones-devoluciones/02-validar-circuito.md). El responsable de staging registra la ejecución en `build/manifest.md`; las casillas siguen pendientes hasta entonces. No aplicar estas migraciones en Production, cuya base conserva el esquema de la versión anterior.

**Aplicar migraciones a staging** (después de cada feature con migración nueva):

```powershell
cd C:\dev\tsoft\libreriablanco
corepack pnpm exec supabase db push --remote --dry-run   # revisar qué se aplicaría
corepack pnpm exec supabase db push --remote             # aplicar (agregar --include-seed solo en una base vacía)
corepack pnpm exec supabase migration list --remote      # verificar local = remoto
```

Primera vez en una PC: `supabase login` (navegador) y `supabase link --project-ref blnizujzmgsvadreedyi` (pide la
contraseña de la base, la tiene el responsable en su gestor).

**Base local:** `corepack pnpm supabase:reset` borra todo (incluido el superadmin): avisar antes si alguien está probando.
Recrear el superadmin con `build/2026-12-04-admin-acceso/03-crear-primer-superadministrador.md`.

**Preview en Vercel:** pushear la rama (`git push origin rehacer`). Vercel crea el deploy de Preview con las variables
de Preview. Para Mercado Pago sandbox, cargar `MP_*` con la URL del preview y repetir el deploy.

**ARCA — ticket persistente:** está pendiente aplicar `supabase/migrations/20261215123000_arca_ticket_acceso.sql` en staging después de `20261215122000_mercado_pago_ajustes_preview.sql` y antes de desplegar la versión compatible. El responsable debe seguir [el paso de aplicación y validación](../build/2026-12-09-arca-ticket-acceso/01-aplicar-y-validar-migracion.md) y después [la prueba de reutilización en Preview](../build/2026-12-09-arca-ticket-acceso/02-validar-homologacion-preview.md). Los checkboxes operativos están en `build/manifest.md`.

## Historial de cambios de infraestructura

| Fecha | Cambio |
|---|---|
| 2026-12-08 | Colaborador `miguel-maidana-tsoft` con permiso Write en el repo (lo agregó el responsable). |
| 2026-12-08 | Conector de Vercel autorizado para el equipo personal del responsable. |
| 2026-12-08 | Supabase producción `libreriablanco` reactivado (estaba pausado por inactividad del plan Free). |
| 2026-12-08 | Verificado: integración GitHub de Supabase producción con *Deploy to production* apagado. |
| 2026-12-08 | Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` pasan de Production+Preview+Development a **solo Production**. |
| 2026-12-08 | Vercel: variables de staging cargadas por el responsable **solo para Preview** (URL, publishable key, secret key como Sensitive). Supabase usa el sistema nuevo de claves; las legacy (`eyJ…`) se retiran a principios de 2027. |
| 2026-12-08 | Primer push de la rama `rehacer` a GitHub (sin tocar `main`); Vercel genera el deploy de Preview. |
| 2026-12-08 | Creado Supabase `libreriablanco-staging` (el responsable definió la contraseña). Aplicadas las 12 migraciones de `rehacer` y el seed de ejemplo; `migration list` local = remoto. |

## Pendientes

- Aplicar y validar en staging, en el orden indicado, `20261215130000_cancelaciones_devoluciones.sql` y `20261215140000_cancelaciones_correcciones.sql`. Ambas siguen pendientes y sus pasos están enlazados arriba y en `build/manifest.md`.
- **Rotación recomendada:** la secret key de staging cargada en Preview quedó visible en una captura compartida durante la
  configuración (2026-12-08). El responsable decidió mantenerla por ahora; rotarla en Supabase staging (New secret key →
  actualizar la variable de Preview → borrar la anterior) antes de usar staging con datos reales.
- Pasar `SUPABASE_SERVICE_ROLE_KEY` de producción a tipo Sensitive (requiere reingresar el valor).
- Validar el preview y crear el superadmin en staging.
- Credenciales de prueba de Mercado Pago y certificado de homologación de ARCA.
- Reconectar el conector MCP de Supabase con la cuenta personal (hoy está vinculado a otra organización).
- Plan de pase a producción: migración de datos de la base vieja, dominio propio y verificación en Resend.
