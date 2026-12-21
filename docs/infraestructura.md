# Infraestructura y despliegue — Librería Blanco

Estado al 2026-12-14, revisión documental sobre `rehacer` (`eeaeb4e`). Este documento describe **dónde vive cada cosa**, qué ambiente usa qué base y cómo se despliega.
**Nunca** se escriben aquí valores de claves, contraseñas ni tokens: solo nombres de variables y dónde se cargan.

El parte de entrega de esta sesión informa **26 migraciones aplicadas en staging**, hasta `20261215165000_qa_legal`, y Preview vigente desde **`rehacer`**. El repositorio contiene esos 26 archivos en el mismo orden. Esta revisión no consultó Vercel ni Supabase remoto; la vigencia de las variables cargadas y las verificaciones manuales no informadas quedan **a confirmar**. Los datos de cuentas/proveedores del historial conservan su fecha de comprobación.

## Mapa general

| Pieza | Producción | Staging / Preview | Local |
|---|---|---|---|
| Código | GitHub `MiguelMaidana/libreriablanco`, rama **`main`** (versión anterior) | Preview vigente: **`rehacer`** (reconstrucción) | Checkout de trabajo; esta revisión usa `docs/entrega-usuario` desde `eeaeb4e` |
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
**Sensitive** en Vercel. La tabla indica el destino requerido, no certifica que hoy estén cargadas. Los agentes no leen archivos `.env*`.

| Variable | Uso | Production | Preview | Local |
|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto Supabase | Base anterior | Staging | Base local |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clave pública, acceso con RLS | Producción | Staging | Local |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave privada, solo servidor en `lib/supabase/admin.ts` | Producción, Sensitive | Staging, Sensitive | Local |
| `RESEND_API_KEY` | Envío de mails desde servidor | Según versión desplegada | Pruebas permitidas por Resend | Opcional para probar correo |
| `SITE_URL` | Origen canónico del sitio: enlaces del correo y URLs absolutas de SEO; HTTPS salvo loopback, sin subruta, consulta ni fragmento | Origen real del dominio (obligatorio para indexar) | Origen del Preview | Origen local |
| `ARCA_CUIT`, `ARCA_PUNTO_VENTA`, `ARCA_EMISOR_CONDICION` | Emisor fiscal | Requiere plan productivo | Homologación | Datos ficticios para vista previa |
| `ARCA_CERTIFICATE_PEM`, `ARCA_PRIVATE_KEY_PEM` | Credenciales WSAA, solo servidor | Requiere plan productivo | Homologación | Solo con prueba autorizada |
| `MP_TEST_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` | API y firma de Mercado Pago, secretos de servidor | Sin habilitación de cobro real | Vendedor de prueba y firma webhook | No necesarios para suites simuladas |
| `MP_MODO_PRUEBA` | Exige `true` para admitir token `APP_USR-`; también se admite `TEST-` | Sin habilitación de cobro real | Según credencial de prueba | Según prueba autorizada |
| `MP_WEBHOOK_URL`, `MP_RETURN_URL_BASE` | URLs HTTPS públicas de webhook y retorno | Sin habilitación de cobro real | Preview público autorizado | Localhost no recibe el webhook externo |

Sin las variables necesarias de ARCA la facturación informa falta de configuración; sin las de Mercado Pago la opción queda deshabilitada; sin `RESEND_API_KEY` no se envían mails (la compra funciona igual). Cambiar variables en Vercel requiere un nuevo deployment. Los endpoints de ARCA del código son de homologación: cargar credenciales distintas no habilita producción. Con `APP_USR-`, Mercado Pago verifica que el vendedor tenga etiqueta `test_user`.

### SITE_URL y SEO por ambiente

Desde la feature `seo-base`, `SITE_URL` también define las canónicas, Open Graph, `robots.txt` y el sitemap. Vercel aporta `VERCEL_ENV`.

- **Production:** `SITE_URL` debe ser el origen real del sitio (el dominio canónico, sin subruta). Solo con `VERCEL_ENV=production` y una URL válida las páginas son indexables, `robots.txt` permite la tienda (bloquea `/admin`, `/api`, `/carrito`, `/checkout` y `/compra-exitosa`) y anuncia el sitemap, y `/sitemap.xml` devuelve el XML. Con la variable faltante o inválida, `robots.txt` bloquea todo y `/sitemap.xml` responde 503: corregirla y generar un deployment nuevo antes de habilitar la indexación.
- **Preview:** nunca es indexable aunque tenga una URL válida: las páginas llevan `noindex`, `robots.txt` bloquea todo y `/sitemap.xml` responde 404.
- **Local:** `noindex`, `robots.txt` bloqueando todo y sitemap 404. Para las pruebas E2E de SEO, `SITE_URL` debe estar cargada localmente con un origen localhost válido (ver [Desarrollo local](desarrollo.md)).

Los cambios de variables en Vercel requieren un nuevo deployment. La guía de verificación por ambiente está en [build/2026-12-20-seo-base/01-configurar-site-url.md](../build/2026-12-20-seo-base/01-configurar-site-url.md).

## Operaciones frecuentes

**Migraciones ya aplicadas en staging:** el parte del IA Maker registra 19 hasta `20261215165000_qa_legal`. Incluye ticket ARCA, intentos abiertos, cancelaciones, correcciones de revisión, control fiscal, numeración tras rechazo y cumplimiento legal; no están pendientes de aplicación. El tramo final, después de `20261215122000_mercado_pago_ajustes_preview.sql`, es:

1. `20261215123000_arca_ticket_acceso.sql`.
2. `20261215124000_mp_intentos_abiertos.sql`.
3. `20261215130000_cancelaciones_devoluciones.sql`.
4. `20261215140000_cancelaciones_correcciones.sql`.
5. `20261215150000_mp_pago_tras_rechazo.sql`.
6. `20261215160000_mp_cancelados_email.sql`.
7. `20261215161000_mp_aprobacion_reemplazo.sql`.
8. `20261215162000_factura_a_control_fiscal.sql`.
9. `20261215162500_arca_numeracion_rechazo.sql`.
10. `20261215163000_cumplimiento_legal.sql`.
11. `20261215164000_datos_emisor.sql`.
12. `20261215165000_qa_legal.sql`.

El SQL vive únicamente en `supabase/migrations/`; la secuencia completa está en [Documentación técnica](DOCUMENTACION_TECNICA.md#82-secuencia-sql-vigente). Aplicación y validación funcional son pasos diferentes: completar las comprobaciones de [cancelaciones/devoluciones](../build/2026-12-12-cancelaciones-devoluciones/02-validar-circuito.md) y del manifiesto que no tengan evidencia. El responsable debe reconciliar sus casillas con este parte operativo; esta sesión no las modifica. No aplicar estas migraciones en Production, cuya base conserva el esquema anterior.

**Migración `20261220120000_sucursales_informativas.sql` (sucursales informativas):** no figura en el parte de staging de arriba; su estado por ambiente se registra en el manifiesto de build y se verifica contra el historial real. El orden en cada ambiente (Preview/staging antes de Production) es: 1) cargar y verificar la dirección real de Murguiondo en `/admin/configuracion`; 2) verificar el historial de migraciones; 3) aplicar la migración una sola vez (sin seed, por el responsable autorizado); 4) confirmar columnas y privilegios; 5) recién entonces integrar y desplegar el código. Si el código nuevo se despliega sin la migración, la tienda muestra «datos no disponibles» en todas las páginas. Guía completa: [build/2026-12-20-sucursales-informativas/01-aplicar-y-validar.md](../build/2026-12-20-sucursales-informativas/01-aplicar-y-validar.md).

**Aplicar migraciones a staging** (después de cada feature con migración nueva):

```powershell
cd C:\dev\tsoft\libreriablanco
corepack pnpm exec supabase db push --remote --dry-run   # revisar qué se aplicaría
corepack pnpm exec supabase db push --remote             # aplicar sin seed, solo por el responsable autorizado
corepack pnpm exec supabase migration list --remote      # verificar local = remoto
```

Primera vez en una PC: `supabase login` (navegador) y `supabase link --project-ref blnizujzmgsvadreedyi` (pide la
contraseña de la base, la tiene el responsable en su gestor).

**Base local:** `corepack pnpm supabase:reset` borra todo (incluido el superadmin): avisar antes si alguien está probando.
Recrear el superadmin con `build/2026-12-04-admin-acceso/03-crear-primer-superadministrador.md`.

**Preview en Vercel:** el vigente usa `rehacer`. Un push autorizado a esa rama genera Preview con sus variables; commit/push requieren pedido explícito del IA Maker. Para Mercado Pago, configurar las variables de URL con el Preview autorizado y generar un nuevo deployment. El webhook necesita acceso público; una protección de despliegue puede impedir las notificaciones. La conciliación al consultar el pedido cubre avisos demorados, pero no sustituye la prueba del webhook.

**ARCA — homologación:** el ticket persistente ya tiene migración aplicada según el parte de staging. El historial integrado (`9f91a68`, merge `42264d7`) registra factura B autorizada y reutilización del ticket desde otro despliegue el 12/12/2026, después de incorporar `CondicionIVAReceptorId`. Seguir los pasos de [validación del ticket](../build/2026-12-09-arca-ticket-acceso/02-validar-homologacion-preview.md) para repetir la comprobación autorizada. No borrar tickets vigentes ni registrar su contenido. Restan los demás escenarios fiscales y la preparación de producción.

## Mercado Pago: cuentas y tarjetas de prueba

El responsable encuentra las cuentas de vendedor y comprador en **Mercado Pago Developers → la aplicación → Cuentas de prueba**. Sus usuarios y contraseñas se consultan allí, sin copiarlos a documentación, código ni chat. Probar con el comprador de prueba en una sesión separada del vendedor y con la aplicación configurada para pruebas.

Datos públicos para Checkout Pro, consultados en la [guía oficial de compras de prueba](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/integration-test/test-purchases) el 14/12/2026:

| Tarjeta ficticia | Número de prueba | Código | Vencimiento |
|---|---|---|---|
| Mastercard crédito | `5031 7557 3453 0604` | `123` | `11/30` |
| Visa crédito | `4509 9535 6623 3704` | `123` | `11/30` |

Titular `APRO` simula aprobación y `OTHE` rechazo general; la guía indica DNI ficticio `12345678`. Son datos públicos de simulación, no credenciales ni tarjetas reales. Para reproducir pago tras rechazo, rechazar con `OTHE`, volver a pagar dentro del mismo checkout con `APRO` y verificar pedido confirmado, referencia efectiva e historial único. Revisar también retorno, webhook/conciliación, intentos abiertos y reintegros con los pasos de `/build`; su resultado integral vigente queda a confirmar.

## Supabase local y puertos de Windows

`supabase/config.jsonc` configura API **54321**, PostgreSQL **54322**, Studio **54323**, visor de correo local **54324** y base shadow **54320**. El pooler está deshabilitado (puerto reservado en configuración: 54329). Next usa 3000 por defecto; E2E admite `E2E_PORT`.

Si Docker no puede publicar un puerto aunque no haya un proceso escuchando, comprobar las exclusiones de Windows:

```powershell
netsh interface ipv4 show excludedportrange protocol=tcp
Get-Service winnat
```

WinNAT/Hyper-V puede reservar rangos que incluyen esos puertos. **A confirmar en cada PC:** que el error corresponda a esa reserva. El responsable puede reiniciar `winnat` desde PowerShell elevado, en una ventana coordinada porque afecta redes de contenedores y otras aplicaciones:

```powershell
Restart-Service winnat
```

Después verificar nuevamente los rangos e iniciar Supabase. No borrar exclusiones a ciegas; si persiste, revisar Docker/Windows con el responsable. Esta sesión no cambió servicios ni puertos.

## Historial de cambios de infraestructura

| Fecha | Cambio |
|---|---|
| 2026-12-08 | Colaborador `miguel-maidana-tsoft` con permiso Write en el repo (lo agregó el responsable). |
| 2026-12-08 | Conector de Vercel autorizado para el equipo personal del responsable. |
| 2026-12-08 | Supabase producción `libreriablanco` reactivado (estaba pausado por inactividad del plan Free). |
| 2026-12-08 | Verificado: integración GitHub de Supabase producción con *Deploy to production* apagado. |
| 2026-12-08 | Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` pasan de Production+Preview+Development a **solo Production**. |
| 2026-12-08 | Vercel: variables de staging cargadas por el responsable **solo para Preview** (URL, publishable key, secret key como Sensitive), según el registro histórico. Vigencia y tipo actuales: a confirmar. |
| 2026-12-08 | Primer push de la rama `rehacer` a GitHub (sin tocar `main`); Vercel genera el deploy de Preview. |
| 2026-12-08 | Creado Supabase `libreriablanco-staging` (el responsable definió la contraseña). Aplicadas las 12 migraciones de `rehacer` y el seed de ejemplo; `migration list` local = remoto. |
| 2026-12-14 | Parte anterior del IA Maker: staging con 19 migraciones, hasta `20261215150000_mp_pago_tras_rechazo`; Preview desde `rehacer`. Registro histórico previo a esta entrega. |
| 2026-12-14 | Parte de entrega de esta sesión: staging con 26 migraciones hasta `20261215165000_qa_legal`; documentación contrastada con `eeaeb4e`. Sin nueva consulta remota. |
| 2026-12-20 | Documentadas las features `sucursales-informativas` (migración 27, `20261220120000`) y `seo-base` (`SITE_URL` por ambiente). Sin consulta a Vercel ni Supabase remotos: la aplicación de la migración y la carga de `SITE_URL` por ambiente quedan **a confirmar** por el responsable. |

## Pendientes para producción

| Pendiente | Responsable y condición de cierre |
|---|---|
| ARCA productivo | Responsable fiscal/técnico: certificado y punto de venta propio para web services, distinto del de Comprobantes en Línea. Preparar habilitación productiva: los endpoints actuales siguen en homologación; cambiar credenciales no basta. |
| Mercado Pago real | Responsable técnico y comercio: credenciales reales y habilitación del flujo productivo. El modo actual exige cuentas de prueba. Validar webhook, retorno, conciliación e incidencias. |
| Resend | Comercio y responsable técnico: verificar dominio y remitente propios, probar entrega, luego encender mail al cliente. Verificar constancias legales aunque el interruptor comercial esté apagado. |
| Migraciones y datos | Responsable del pase: plan aprobado para el esquema anterior, orden de las 26 migraciones, traslado de datos, respaldo, recuperación y ventana coordinada. No aplicar directamente la secuencia sobre la base anterior ni usar seed remoto. |
| Textos legales | Abogado y comercio: aprobar términos, privacidad, plazos y atención de reclamos; revisar acuerdos de tratamiento con proveedores. Los textos actuales son borradores. |
| Identificación y Data Fiscal | Comercio: reemplazar todos los datos **(ejemplo)** y obtener/cargar el enlace real de Data Fiscal del dominio de producción. |
| AAIP | Comercio con asesoramiento jurídico: gestionar inscripción de la base de datos y actualizar la referencia en privacidad al acreditarse. |
| Comprobantes | Contador: confirmar formato A/B, IVA, otros tributos y domicilio del receptor en Factura A, todavía no incorporado. Definir criterio de marcas manuales y tratamiento de notas de crédito fuera del sistema. |
| Feriados | Responsable de atención: cotejar el año actual y 2027 contra calendario oficial y traslados. Confirmar cada año en Configuración; cualquier cambio exige nuevo cotejo. |

La preparación detallada de cumplimiento legal está en [validación por ambiente](../build/2026-12-14-cumplimiento-legal/01-validacion-manual.md). Antes del pase de control fiscal, pausar compras y emisiones, drenar operaciones en vuelo y desplegar una versión compatible con la firma fiscal actual; seguir [validación de control fiscal](../build/2026-12-15-factura-a-control-fiscal/01-validacion.md). No ejecutar estos pasos desde la sesión de redacción.

### Seguimiento operativo

- A confirmar: matriz manual completa del Preview actual para cancelaciones, reintegros, pago tras rechazo y recepción del webhook; actualizar las evidencias operativas de build por el responsable.
- **Rotación recomendada:** la secret key de staging cargada en Preview quedó visible en una captura compartida durante la
  configuración (2026-12-08). El responsable decidió mantenerla por ahora; rotarla en Supabase staging (New secret key →
  actualizar la variable de Preview → borrar la anterior) antes de usar staging con datos reales.
- Pasar `SUPABASE_SERVICE_ROLE_KEY` de producción a tipo Sensitive (requiere reingresar el valor).
- A confirmar: vigencia de variables, remitente/destinatarios Resend y administración inicial de staging. El historial ya registra pruebas de Mercado Pago y factura B de ARCA; no tratarlas como integraciones sin probar.
- El proyecto no tiene MCP habilitados según `AGENTS.md`; cualquier cambio requiere decisión del responsable.
- Registrar responsable, versión y evidencia de cierre de cada pendiente de producción antes de habilitar la apertura.
