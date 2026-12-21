# Manifiesto de build por ambiente

> Fuente única de lo que hay que aplicar en cada ambiente.
> Los agentes documentan; solo el responsable del ambiente marca lo ejecutado.

**Regla general (vale para todas las secciones): nunca `supabase db push --include-seed`**, ni en DEV, QA ni PROD: carga en el ambiente remoto los datos de ejemplo ficticios de `supabase/seed.sql`. Tampoco `supabase db reset --linked`. Las migraciones se aplican con `supabase db push` a secas.

## 2026-12-02 · tienda-publica

Propósito: crear el catálogo público (categorías, productos, variantes, configuración del comercio, vista del catálogo y bucket de imágenes) y dejar configurado el ambiente para que la tienda lea de Supabase.
Design: `tsoft-dev/tienda-publica/design.md`

Las migraciones SQL viven **solo** en `supabase/migrations/` (única copia); este manifiesto las referencia por nombre y orden.
**Nunca ejecutar `supabase/seed.sql` fuera de local** (son datos de ejemplo ficticios): no usar `supabase db reset --linked` ni cargar el seed a mano en DEV, QA o PROD.

| Orden | Artefacto | Tipo | Propósito | Depende de | Resultado esperado | Validación |
|-------|-----------|------|-----------|------------|--------------------|------------|
| 1 | `supabase/migrations/20261202120000_tienda_catalogo.sql` | SQL (migración) | Extensión `unaccent`; tablas `categories`, `products`, `product_variants` y `settings` con RLS y solo lectura pública; vista `catalog_products`; fila inicial de `settings` (`id = 1`) | — | 4 tablas con RLS habilitado, vista `catalog_products` y una fila en `settings` | `select relname, relrowsecurity from pg_class where relname in ('categories','products','product_variants','settings');` devuelve `true` en las 4; `select count(*) from public.settings;` devuelve 1 |
| 2 | `supabase/migrations/20261202120100_storage_product_images.sql` | SQL (migración) | Bucket público `product-images` (5 MB; jpeg, png, webp) | 1 | Bucket creado y público | `select id, public from storage.buckets where id = 'product-images';` devuelve `public = true` |
| 3 | `build/2026-12-02-tienda-publica/01-aplicar-migraciones.md` | Paso manual | Aplicar las 2 migraciones con `supabase db push` y validar `unaccent`, RLS, vista y bucket | 1, 2 | Migraciones registradas como aplicadas; validaciones del paso en verde | Ver el paso 01 |
| 4 | `build/2026-12-02-tienda-publica/02-cargar-configuracion-del-comercio.md` | Paso manual | Completar la fila única de `settings` (dirección, teléfono, email, horarios, redes, número de WhatsApp) | 3 | `/contacto` y el footer muestran los datos reales | Ver el paso 02 |
| 5 | `build/2026-12-02-tienda-publica/03-variables-de-entorno-vercel.md` | Paso manual | Cargar `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` en Preview y Production | 3 | La tienda lee de Supabase en el ambiente | Ver el paso 03 |

Rollback: solo en ambientes sin datos reales (por ejemplo, un DEV recién creado): `drop view public.catalog_products; drop table public.product_variants, public.products, public.categories, public.settings;` y `delete from storage.buckets where id = 'product-images';` (el bucket debe estar vacío). En un ambiente con datos reales no se hace rollback automático: se corrige con una migración nueva.

### Ejecución por ambiente (lo marca el responsable humano)
- [ ] DEV — fecha: ____ �? responsable: ____
- [ ] QA — fecha: ____ �? responsable: ____
- [ ] PROD — fecha: ____ �? responsable: ____

## 2026-12-03 · carrito-checkout

Propósito: habilitar la compra como invitado (carrito, checkout, pedido, pago por transferencia con comprobante por WhatsApp) y el botón de arrepentimiento: tablas de clientes, pedidos, ítems y solicitudes (sin acceso público), número de pedido correlativo desde `LB-1001`, función `create_order`, datos de transferencia y textos configurables en `settings`, y la clave de servicio de Supabase en el servidor.
Design: `tsoft-dev/carrito-checkout/design.md`

Las migraciones SQL viven **solo** en `supabase/migrations/` (única copia); este manifiesto las referencia por nombre y orden. Depende de las 2 migraciones de `tienda-publica` ya aplicadas.

| Orden | Artefacto | Tipo | Propósito | Depende de | Resultado esperado | Validación |
|-------|-----------|------|-----------|------------|--------------------|------------|
| 1 | `supabase/migrations/20261203120000_carrito_checkout.sql` | SQL (migración) | Columnas de transferencia y textos en `settings`; secuencia `order_number_seq` (desde 1001); tablas `customers`, `orders`, `order_items`, `withdrawal_requests` con RLS y sin políticas; función `create_order` (`security invoker`, solo `service_role`) | Migraciones 1 y 2 de `tienda-publica` | 4 tablas nuevas con RLS, secuencia, función y 8 columnas nuevas en `settings` | `select relname, relrowsecurity from pg_class where relname in ('customers','orders','order_items','withdrawal_requests');` devuelve `true` en las 4 |
| 2 | `build/2026-12-03-carrito-checkout/01-aplicar-migracion-carrito-checkout.md` | Paso manual | Aplicar la migración con `supabase db push` (dry-run primero) y validar RLS, secuencia, función y columnas; prohíbe `db push --include-seed`, el seed y `db reset --linked` | 1 | Migración registrada como aplicada; validaciones del paso en verde | Ver el paso 01 |
| 3 | `build/2026-12-03-carrito-checkout/02-cargar-datos-de-transferencia-y-textos.md` | Paso manual | Cargar alias, CBU/CVU, titular, banco/billetera e instrucciones, y ajustar las plantillas de WhatsApp y el texto de retiro | 2 | Datos cargados; la compra de prueba se realiza después del paso 03 | Ver los pasos 02 y 03 |
| 4 | `build/2026-12-03-carrito-checkout/03-variable-service-role-vercel.md` | Paso manual | Cargar `SUPABASE_SERVICE_ROLE_KEY` (Preview y Production, solo servidor) y volver a desplegar | 2 | El servidor puede crear pedidos y guardar arrepentimientos | Compra de prueba en DEV o QA (ver el paso 03) |

Rollback: solo en ambientes sin datos reales (por ejemplo, un DEV recién creado): `drop function public.create_order(uuid, jsonb, jsonb, jsonb, numeric, numeric); drop table public.order_items, public.orders, public.customers, public.withdrawal_requests; drop sequence public.order_number_seq;` y quitar de `public.settings` las columnas `transfer_alias`, `transfer_cbu`, `transfer_holder`, `transfer_bank`, `transfer_instructions`, `whatsapp_proof_template`, `whatsapp_shipping_template` y `pickup_text`; quitar `SUPABASE_SERVICE_ROLE_KEY` de Vercel. Con datos reales (pedidos, clientes) no se hace rollback automático: se corrige con una migración nueva.

### Ejecución por ambiente (lo marca el responsable humano)
- [ ] DEV — fecha: ____ �? responsable: ____
- [ ] QA — fecha: ____ �? responsable: ____
- [ ] PROD — fecha: ____ �? responsable: ____

## 2026-12-04 · admin-acceso

Propósito: habilitar el acceso administrativo con Supabase Auth, gestión de usuarios y roles, permisos y auditoría transaccional.
Design: `tsoft-dev/admin-acceso/design.md`

Las migraciones SQL viven únicamente en `supabase/migrations/`; este manifiesto las referencia por nombre y orden. Aplicar primero el esquema administrativo y luego la migración de correcciones heredadas de carrito-checkout. No ejecutar los artefactos desde este paquete.

| Orden | Artefacto | Tipo | Propósito | Depende de | Resultado esperado | Validación |
|-------|-----------|------|-----------|------------|--------------------|------------|
| 1 | `supabase/migrations/20261204120000_admin_acceso.sql` | SQL (migración) | Tablas administrativas con RLS, rol `SUPER_ADMIN`, permisos, funciones transaccionales y triggers | Migraciones previas de tienda y carrito-checkout | Cinco tablas administrativas sin acceso para `anon` ni `authenticated`; gestión mediante servidor | Consultar RLS, los 28 permisos, el rol `SUPER_ADMIN` y privilegios de funciones |
| 2 | `supabase/migrations/20261204120100_correcciones_carrito_checkout.sql` | SQL (migración) | Rechazar documentos incompletos y precios cero | Migraciones de catálogo y carrito-checkout | Restricciones de documentos y precios corregidas | Antes de aplicar, comprobar que no haya productos con precio menor o igual a cero |
| 3 | `build/2026-12-04-admin-acceso/01-aplicar-migraciones-admin-acceso.md` | Paso manual | Dry-run, aplicación de ambas migraciones y validaciones | 1 y 2 | Migraciones aplicadas sin cargar seed | Seguir el paso 01; nunca usar `supabase db push --include-seed` |
| 4 | `build/2026-12-04-admin-acceso/02-apagar-registro-publico-y-largo-minimo.md` | Paso manual | Desactivar el registro público y exigir contraseña mínima de ocho caracteres | Proyecto Supabase de cada ambiente | Solo se crean usuarios por el flujo administrativo | Seguir el paso 02 y comprobar que Supabase rechace el registro público |
| 5 | `build/2026-12-04-admin-acceso/03-crear-primer-superadministrador.md` | Paso manual | Crear el usuario inicial y asociarlo al rol `SUPER_ADMIN` | 3 y 4 | Primer acceso a `/admin` disponible | Seguir el paso 03, iniciar sesión y confirmar el perfil |

Rollback: solo en ambientes sin datos reales se eliminan las funciones, triggers y cinco tablas administrativas y se revierte la migración de correcciones. En ambientes con datos reales, corregir mediante una migración nueva.

### Ejecución por ambiente (lo marca el responsable humano)
- [ ] DEV — fecha: ____ · responsable: ____
- [ ] QA — fecha: ____ · responsable: ____
- [ ] PROD — fecha: ____ · responsable: ____

## 2026-12-05 · admin-catalogo

Propósito: habilitar la administración del catálogo en `/admin` (productos con precios, costo interno, alícuota de IVA, variantes y fotos; categorías; carga por planilla) con escritura transaccional y auditada, y completar en los pedidos el costo y el IVA vigentes al comprar.
Design: `tsoft-dev/admin-catalogo/design.md`

Las migraciones SQL viven **solo** en `supabase/migrations/` (única copia); este manifiesto las referencia por nombre y orden. Depende de las migraciones de `tienda-publica`, `carrito-checkout` y `admin-acceso` ya aplicadas. No hay variables de entorno nuevas. No ejecutar los artefactos desde este paquete y nunca `supabase db push --include-seed`.

| Orden | Artefacto | Tipo | Propósito | Depende de | Resultado esperado | Validación |
|-------|-----------|------|-----------|------------|--------------------|------------|
| 1 | `supabase/migrations/20261205120000_admin_catalogo_esquema.sql` | SQL (migración) | Columnas de producto (`isbn`, `barcode`, `author`, `publisher`, `vat_rate` con 21 para los existentes) y `order_items.vat_rate_snapshot`; tablas `product_costs`, `product_price_history`, `product_images` y `product_image_uploads` con RLS; índices únicos de SKU y de nombre de categoría; vista `admin_products_view` | Migraciones de `admin-acceso` | 4 tablas nuevas con RLS; costo e historial sin privilegios para `anon` ni `authenticated`; `vat_rate = 21` en los productos existentes | `select relname, relrowsecurity from pg_class where relname in ('product_costs','product_price_history','product_images','product_image_uploads');` devuelve `true` en las 4 |
| 2 | `supabase/migrations/20261205120100_admin_catalogo_funciones.sql` | SQL (migración) | Funciones `admin_catalog_*` transaccionales y auditadas (`security invoker`, solo `service_role`) | 1 | Funciones creadas sin `EXECUTE` para `anon` ni `authenticated` | Ver el paso 01 (consulta de privilegios de funciones) |
| 3 | `supabase/migrations/20261205120200_create_order_snapshots.sql` | SQL (migración) | `create_order` completa `unit_cost_snapshot` y `vat_rate_snapshot` sin cambiar su firma | 1 | Una compra nueva guarda costo e IVA vigentes en sus ítems | Ver los pasos 01 y 03 |
| 4 | `build/2026-12-05-admin-catalogo/01-aplicar-migraciones-admin-catalogo.md` | Paso manual | Verificar que no haya SKU ni nombres de categoría repetidos, dry-run, aplicar las 3 migraciones con `supabase db push` y validar; prohíbe `db push --include-seed`, el seed y `db reset --linked` | 1, 2 y 3 | Migraciones registradas como aplicadas; validaciones del paso en verde | Ver el paso 01 |
| 5 | `build/2026-12-05-admin-catalogo/02-verificar-storage-product-images.md` | Paso manual | Confirmar bucket de 5 MB con MIME JPEG/PNG/WebP, sin políticas de escritura públicas, subida firmada de prueba y formato real de `storage.objects.metadata` (claves `eTag` y `size`) | 4 | Bucket y metadatos coinciden con lo que espera la aplicación | Ver el paso 02 |
| 6 | `build/2026-12-05-admin-catalogo/03-validar-catalogo-en-el-ambiente.md` | Paso manual | Humo en el ambiente con datos de prueba: alta con foto, tienda sin costo, categoría, planilla, alícuota de IVA y snapshots en una compra de prueba | 4 y 5 | Todos los puntos del checklist en verde | Ver el paso 03 |

Rollback: solo en ambientes sin datos reales (por ejemplo, un DEV recién creado): borrar las funciones `admin_catalog_*` y la vista `admin_products_view`; restaurar la definicion previa de `catalog_products` (la de `tienda-publica`, con `security_invoker = true`, porque la vista actual depende de `author`, `publisher`, `isbn` y `vat_rate`); borrar las tablas `product_costs`, `product_price_history`, `product_images` y `product_image_uploads`, los índices `products_sku_unico` y `categories_name_unico`, las columnas agregadas (incluidas `vat_rate` y `vat_rate_snapshot`), restaurar `create_order` anterior (`20261203120000_carrito_checkout.sql`) y las restricciones previas de `audit_logs`. Con datos reales no se hace rollback automático: se corrige con una migración nueva.

### Ejecución por ambiente (lo marca el responsable humano)
- [ ] DEV — fecha: ____ · responsable: ____
- [ ] QA — fecha: ____ · responsable: ____
- [ ] PROD — fecha: ____ · responsable: ____

## 2026-12-10 · arca-facturacion

Propósito: autorizar y consultar de forma opcional facturas A/B/C de pedidos pagados en homologación, conservando CAE, numeración y detalle fiscal por ítem.
Design: `tsoft-dev/arca-facturacion/design.md`

Aplicar después de la migración D-18 de `admin-catalogo`. Migración escrita para este carril y no aplicada.

| Orden | Artefacto | Tipo | Propósito | Depende de | Resultado esperado | Validación |
|-------|-----------|------|-----------|------------|--------------------|------------|
| 1 | `supabase/migrations/20261210120000_arca_facturacion.sql` | SQL (migración) | Tablas privadas de facturas, detalle, intentos y permisos de Facturación. RPC protegidas por actor y rol. | D-18: `products.vat_rate` y `order_items.vat_rate_snapshot` | RLS, permisos Ver/Emitir, numeración y CAE asociados al pedido | Verificar RLS, privilegios, RPC, trigger protegido y permisos sembrados |
| 2 | `build/2026-12-10-arca-facturacion/01-aplicar-migracion.md` | Paso manual | Aplicación posterior de la migración y verificaciones de estructura | 1 | Migración aplicada por el responsable | Seguir el paso 01 y verificar los objetos enumerados |
| 3 | `build/2026-12-10-arca-facturacion/02-preparar-homologacion-arca.md` | Paso manual | Preparar certificado, asociación WSAA/WSFEv1, punto de venta y variables de servidor | Accesos del responsable en ARCA | Homologación configurada sin secretos versionados | Confirmar variables sin revelar sus valores y verificar respuestas simuladas |

Rollback: la migración es transaccional y aditiva. Si ya existen comprobantes o intentos, no borrar datos ni objetos. Aplicar una migración correctiva revisada.

### Ejecución por ambiente (lo marca el responsable humano)
- [ ] DEV — fecha: ____ · responsable: ____
- [ ] QA — fecha: ____ · responsable: ____
- [ ] PROD — fecha: ____ · responsable: ____

## 2026-12-07 · admin-pedidos

Propósito: habilitar pedidos, clientes, arrepentimientos y configuración administrativa, compra pausada, métricas RF-43 y representación fiscal privada con QR.
Design: `tsoft-dev/admin-pedidos/design.md`

Las migraciones SQL viven únicamente en `supabase/migrations/`; este manifiesto las referencia y no contiene copias. Depende de tienda pública, carrito/checkout, admin-acceso, correcciones de checkout, admin-catalogo y arca-facturacion aplicadas en ese orden.

| Orden | Artefacto | Tipo | Propósito | Depende de | Resultado esperado | Validación |
|-------|-----------|------|-----------|------------|--------------------|------------|
| 1 | `supabase/migrations/20261211120000_admin_pedidos.sql` | SQL (migración) | Estados e historial de pedidos, transiciones/CAS, arrepentimientos, configuración de compra, control de compra pausada, coordinación fiscal y auditoría acumulativa. Las cuatro RPC administrativas quedan `SECURITY INVOKER`, `search_path` vacío y ejecución restringida a `service_role`; se preservan las listas acumuladas de acciones/entidades auditables. | Migraciones previas del proyecto, en especial `20261210120000_arca_facturacion.sql` | RPC protegidas, historial privado, `CONFIRMED`, versión de entidades, `purchase_enabled` inicializado en true y auditoría compatible con admin-acceso/admin-catalogo. | Verificar RLS/permisos; correr pgTAP local y comprobar transiciones, CAS, pausa e interbloqueo fiscal según `02-validar-panel-y-compra.md`. |
| 2 | `build/2026-12-07-admin-pedidos/01-aplicar-migracion.md` | Paso manual | Aplicar y verificar la migración única después de sus prerequisitos. | 1 | Migración `20261211120000` aplicada al ambiente por su responsable. | Seguir el paso 01 y registrar resultado del flujo de migración del ambiente. |
| 3 | `build/2026-12-07-admin-pedidos/02-validar-panel-y-compra.md` | Paso manual | Validar roles, panel, compra pausada, conciliación fiscal y comprobante privado. | 1 y 2 | Flujo administrativo y fiscal revisado con datos ficticios y en homologación autorizada cuando corresponda. | Completar el recorrido del paso 02; nunca usar producción para pruebas ni certificados reales en automatización. |

Rollback: migración transaccional y aditiva. Antes de tener actividad posterior, coordinar una reversión integral revisada que restaure `create_order`, RPC ARCA y restricciones. Con pedidos, auditoría o facturas posteriores, no borrar datos: aplicar migración correctiva.

### Ejecución por ambiente (lo marca el responsable humano)
- [ ] DEV — fecha: ____ · responsable: ____
- [ ] QA — fecha: ____ · responsable: ____
- [ ] PROD — fecha: ____ · responsable: ____

## 2026-12-08 · notificaciones-mail

Propósito: notificar nuevos pedidos por Resend con casilla interna privada y preparar el correo al cliente apagado por defecto.
Design: `tsoft-dev/notificaciones-mail/design.md`

| Orden | Artefacto | Tipo | Propósito | Depende de | Resultado esperado | Validación |
|-------|-----------|------|-----------|------------|--------------------|------------|
| 1 | `supabase/migrations/20261212120000_notificaciones_mail.sql` | SQL (migración única) | Crear configuración privada, RLS/grants y RPC autorizada con versión optimista. | Migraciones previas, especialmente `20261211120000_admin_pedidos.sql` | Tabla privada con el envío al cliente apagado y remitente de prueba por defecto. | Verificar RLS/grants, permisos de RPC, defaults, validación y auditoría con `pnpm exec supabase test db` local. |
| 2 | `build/2026-12-08-notificaciones-mail/01-aplicar-migracion.md` | Paso manual | Aplicar la migración única y validar objetos en el ambiente. | 1 | Configuración privada disponible en el ambiente. | Seguir el paso 01; confirmar filas, RLS, grants y RPC. |
| 3 | `build/2026-12-08-notificaciones-mail/02-configurar-resend-y-validar.md` | Paso manual | Cargar nombres de variables y revisar remitente, destinatario, dominio y formatos del correo. | 1 y 2; despliegue compatible | Intentos de aviso interno activos donde se configuró clave; envío a cliente sigue apagado hasta verificar dominio y habilitarlo. | Seguir el paso 02 con destinatarios ficticios y revisar HTML/texto en móvil y escritorio. |

Dependencias de aplicación: `resend` (ya aprobada e instalada), `RESEND_API_KEY` y `SITE_URL` por ambiente. No incluir valores en este manifiesto. Los mensajes se programan con `after()`; los errores y timeouts detectados se registran sin datos sensibles, pero un fin abrupto puede impedir entrega y logging. No hay reenvíos.

Rollback: migración transaccional y aditiva. Si aún no hay escrituras, revertir integralmente con procedimiento revisado por el responsable. Con configuración/auditoría posterior, conservar los datos y aplicar una migración correctiva. No copiar SQL a `/build` ni modificar migraciones aplicadas.

### Ejecución por ambiente (lo marca el responsable humano)
- [ ] DEV — fecha: ____ · responsable: ____
- [ ] QA/Preview — fecha: ____ · responsable: ____
- [ ] PROD — fecha: ____ · responsable: ____

## 2026-12-15 · mercado-pago

Propósito: habilitar Checkout Pro en modo prueba, verificar notificaciones y registrar intentos, confirmaciones e incidencias de pago.
Design: `tsoft-dev/mercado-pago/design.md`

| Orden | Artefacto | Tipo | Propósito | Depende de | Resultado esperado | Validación |
|-------|-----------|------|-----------|------------|--------------------|------------|
| 1 | `supabase/migrations/20261215120000_mercado_pago.sql` | SQL (migración) | Ampliar el medio de pago y agregar la persistencia y las operaciones de Mercado Pago | Migraciones de ARCA y admin-pedidos, e integración completa de la etapa 2 | RLS y privilegios de servidor aplicados; pagos e historial registrados | En el ambiente de prueba autorizado, verificar RLS, privilegios y operaciones de pago después de aplicar la migración sin seed |
| 2 | `build/2026-12-15-mercado-pago/01-aplicar-migracion.md` | Paso manual | Aplicar la migración única desde `supabase/migrations/` y verificar la estructura | 1 | Migración aplicada por el responsable del ambiente | Seguir el paso 01 y verificar RLS, privilegios, restricciones e historial |
| 3 | `build/2026-12-15-mercado-pago/02-configurar-prueba.md` | Paso manual | Cargar `MP_TEST_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `MP_WEBHOOK_URL` y `MP_RETURN_URL_BASE` en el entorno servidor del preview público autorizado de Vercel. Configurar en Mercado Pago la entrega de avisos de prueba a la ruta del webhook | 2 | Checkout Pro de prueba disponible en Preview y webhook dirigido al ambiente | Verificar la configuración sin revelar valores y comprobar que el checkout ofrece Mercado Pago en modo prueba |
| 4 | `build/2026-12-15-mercado-pago/03-validar-sandbox-preview.md` | Paso manual diferido | Probar el retorno y la entrega del webhook de prueba. Verificar rechazo, reintento, aprobación, confirmación única y detalle administrativo | 3 | Recorrido manual de sandbox revisado en un Preview público | Registrar el resultado en el ambiente autorizado. La prueba manual no condiciona el cierre de la feature |

Rollback: no eliminar intentos, eventos ni incidencias de pago. Si la integración ya tiene actividad, corregir mediante una migración revisada que conserve pedidos e historial. La migración quedó validada por el IA Maker en ambiente de prueba; los checkboxes siguientes registran por ambiente el despliegue operativo y permanecen bajo responsabilidad humana.

### Ejecución en el preview de prueba (la marca el responsable humano)
- [ ] Migración aplicada y verificada — fecha: ____ · responsable: ____
- [ ] Configuración de prueba verificada — fecha: ____ · responsable: ____
- [ ] Prueba manual de sandbox — fecha: ____ · responsable: ____

Artefactos asociados a esta secuencia:

| Orden | Archivo | Paso |
|---|---|---|
| 1 | `build/2026-12-15-mercado-pago/01-aplicar-migracion.md` | Aplicar después de admin-pedidos y ARCA; referencia única al SQL en `supabase/migrations/`. |
| 2 | `build/2026-12-15-mercado-pago/02-configurar-prueba.md` | Configurar variables de prueba del servidor y webhook. |
| 3 | `build/2026-12-15-mercado-pago/03-validar-sandbox-preview.md` | Validación manual diferida hasta disponer de Preview público. |

### Ejecución del ajuste de modo prueba

Antes de desplegar la aplicación en Preview, aplicar `supabase/migrations/20261215121000_mercado_pago_modo_prueba.sql` después de `20261215120000_mercado_pago.sql`. La migración registra pagos reales para revisión manual. Verificar con un recurso simulado que el webhook registra la incidencia una sola vez y deja el pedido sin confirmar.

La etiqueta `test_user` en `/users/me` identifica al vendedor. La documentación del proveedor no garantiza que las credenciales de prueba emitidas desde cualquier aplicación devuelvan esa etiqueta. Si no aparece, la creación queda bloqueada. Validar en Preview con credenciales de una cuenta vendedora de prueba. [Consulta Usuarios](https://developers.mercadolibre.com.mx/consulta-usuarios)

- [ ] Migración y configuración del ajuste verificadas en Preview — fecha: ____ · responsable: ____

### Ejecución de los ajustes de Preview del 2026-12-08

Aplicar `supabase/migrations/20261215122000_mercado_pago_ajustes_preview.sql` después de `20261215121000_mercado_pago_modo_prueba.sql` y antes de desplegar la aplicación. La migración añade las RPC privadas para consultar el pago abierto por email y vencer intentos conciliados sin pago. Validar con pgTAP y comprobar el checkout y el reintento en Preview. Para revertir, volver a la versión anterior de la aplicación y conservar los intentos e historial.

- [ ] Migración y ajustes de Preview verificados — fecha: ____ · responsable: ____

## 2026-12-09 · arca-ticket-acceso

Propósito: persistir el ticket de acceso de WSAA y coordinar su renovación entre instancias de la aplicación.
Design: `tsoft-dev/arca-ticket-acceso/design.md`

La migración SQL vive solo en `supabase/migrations/`; los pasos manuales de aplicación y homologación viven en esta carpeta de build.

| Orden | Artefacto | Tipo | Propósito | Depende de | Resultado esperado | Validación |
|-------|-----------|------|-----------|------------|--------------------|------------|
| 1 | `supabase/migrations/20261215123000_arca_ticket_acceso.sql` | SQL (migración) | Tabla privada de tickets WSAA y funciones para reservar, guardar y liberar renovación | `20261215122000_mercado_pago_ajustes_preview.sql` | RLS activa, acceso de servidor y coordinación por propietario/version | Ejecutar pgTAP local y comprobar privilegios en staging/Preview |
| 2 | `build/2026-12-09-arca-ticket-acceso/01-aplicar-y-validar-migracion.md` | Paso manual | Aplicar la migración única y validar tabla, RLS y funciones | 1 | Persistencia lista antes del despliegue compatible | Seguir el paso 01 sin consultar los valores del ticket |
| 3 | `build/2026-12-09-arca-ticket-acceso/02-validar-homologacion-preview.md` | Paso manual | Validar emisión y reutilización entre dos despliegues de Preview | 1, 2 y despliegue compatible | Dos comprobantes válidos y una sola solicitud a WSAA | Seguir el paso 02 con certificado de homologación |

Rollback: si ya se emitió con esta versión, conservar el ticket y revertir la aplicación a la versión previa. Toda modificación de esquema se prepara como migración revisada que conserve los datos fiscales.

### Ejecución por ambiente (la marca el responsable humano)
- [ ] DEV — fecha: ____ · responsable: ____
- [ ] QA/Preview — fecha: ____ · responsable: ____
- [ ] PROD — fecha: ____ · responsable: ____

## 2026-12-12 · Intentos abiertos de Mercado Pago

- [ ] Aplicar `supabase/migrations/20261215124000_mp_intentos_abiertos.sql` después de `20261215123000_arca_ticket_acceso.sql` y antes del despliegue. Actualiza las RPC de conciliación y admite incidencias por pagos en proceso de pedidos cancelados.
- [ ] Ejecutar pgTAP local y verificar en Preview la liberación sin pago, el bloqueo ante errores y las incidencias en el detalle del pedido.

## 2026-12-13 · cancelaciones-devoluciones

Propósito: permitir cancelaciones controladas, registrar devoluciones totales y conciliarlas con evidencia confirmada de Mercado Pago.
Design: `tsoft-dev/cancelaciones-devoluciones/design.md`

Las migraciones aplicadas no se modifican. Aplicar la migración nueva después de `20261215124000_mp_intentos_abiertos.sql`. El SQL vive únicamente en `supabase/migrations/`.

| Orden | Artefacto | Tipo | Propósito | Depende de | Resultado esperado | Validación |
|-------|-----------|------|-----------|------------|--------------------|------------|
| 1 | `supabase/migrations/20261215130000_cancelaciones_devoluciones.sql` | SQL (migración única) | Permiso `ORDERS:REFUND`, devoluciones, cancelación transaccional y firmas MP con evidencia explícita | Migraciones de pedidos, ARCA y `20261215124000_mp_intentos_abiertos.sql` | RPC y tablas privadas, firmas previas retiradas, permisos de servidor | `pnpm exec supabase test db` local; comprobar RLS, grants, firmas, roles y pruebas pgTAP |
| 2 | `build/2026-12-12-cancelaciones-devoluciones/01-aplicar-migracion.md` | Paso manual | Aplicar y comprobar la migración en cada ambiente | 1 | Estructura y permisos disponibles después de la migración | Completar sus comprobaciones por el responsable del ambiente |
| 3 | `build/2026-12-12-cancelaciones-devoluciones/02-validar-circuito.md` | Paso manual | Validar transferencia, evidencia de MP, permisos, arrepentimientos y bloqueos fiscales | 1 y 2 | Recorridos revisados con datos ficticios y Mercado Pago de prueba | Completar recorrido manual en móvil y escritorio y registrar resultados |
| 4 | `supabase/migrations/20261215140000_cancelaciones_correcciones.sql` | SQL (migración incremental) | Corregir seguridad de RPC admin, restaurar la guarda de confirmación MP y regresiones de conciliación | 1 | RPC admin `SECURITY INVOKER`, bloqueo manual MP y detección de aprobación tardía conservados | `pnpm exec supabase test db` local; revisar permisos, guardas, incidencias y orden de bloqueo |
| 5 | `build/2026-12-13-cancelaciones-correcciones/01-aplicar-migracion.md` | Paso manual | Aplicar y validar las correcciones en cada ambiente después de la migración original | 4 | Funciones corregidas sin reescribir la migración aplicada | Seguir comprobaciones del paso 01 y registrar resultado |

Rollback: conservar devoluciones, auditoría y eventos del proveedor. En un ambiente con datos, aplicar una migración correctiva coordinada; no borrar actividad ni restaurar firmas anteriores. En local descartable, reconstruir la base por el procedimiento local.

### Ejecución por ambiente (la marca el responsable humano)
- [ ] DEV — fecha: ____ · responsable: ____
- [ ] Preview — fecha: ____ · responsable: ____
- [ ] Production — fecha: ____ · responsable: ____


## 2026-12-14 · Mercado Pago tras un rechazo

- [ ] Aplicar `supabase/migrations/20261215150000_mp_pago_tras_rechazo.sql` después de `20261215140000_cancelaciones_correcciones.sql`, sin seed. Permite reemplazar un pago sin cobro en el mismo intento.
- [ ] En el ambiente de prueba autorizado, consultar el estado público de un pedido afectado. Verificar una única confirmación de origen Mercado Pago con el nuevo ID y la incidencia anterior en `resolved`.

## 2026-12-14 · Correcciones de revisión

Responsable humano por ambiente. En staging se requiere autorización expresa del IA Maker. Consultar `docs/infraestructura.md` y confirmar destino e historial hasta `20261215150000_mp_pago_tras_rechazo.sql`. Sin seed, variables ni paquetes nuevos.

- [ ] 1. Aplicar `supabase/migrations/20261215160000_mp_cancelados_email.sql`. El trigger excluye cancelados del bloqueo por email. Verificar que `mp_cliente_tiene_pago_abierto` siga informando intentos pendientes para conciliación.
- [ ] 2. Aplicar `supabase/migrations/20261215161000_mp_aprobacion_reemplazo.sql`. Cierra reintentos abiertos sin pago al aprobar directamente el reemplazo. Verificar privilegios de las funciones y orden del historial.
- [ ] Verificar Preview con el código corregido y datos de prueba. Confirmar nueva compra tras cancelación y devolución manual, incidencia única, devolución en su listado y bloqueo si hay otro intento activo. Comprobar aprobación de A con B sin pago, una confirmación y B cerrado.
- [ ] Verificar con proveedor de prueba firma vigente, rechazo de firma vencida y reentrega después de cinco minutos con firma renovada sin duplicar efectos. Detener el pase si se reutiliza la firma vencida, difiere el historial o falla una migración. No continuar con la siguiente ni editar las aplicadas. Evaluar migración correctiva.
- [ ] Registrar ambiente, responsable, fecha y evidencia saneada de QA cruzado. Producción fuera del alcance.

## 2026-12-15 · Factura A y control fiscal

Propósito. Validar A en compras nuevas, proteger la resolución fiscal por pedido y conciliar el resumen por fecha de cobro. Plan en tsoft-dev/factura-a-control-fiscal/design.md.

| Orden | Artefacto | Depende de | Resultado esperado y verificación |
|---|---|---|---|
| 1 | [Guía, preparación](2026-12-15-factura-a-control-fiscal/01-validacion.md) | Historial hasta 20261215161000 y autorización del ambiente | Confirmar emisor RI, cero C autorizadas y ventana de actualización coordinada. |
| 2 | [Migración única](../supabase/migrations/20261215162000_factura_a_control_fiscal.sql) | Paso 1 y pausa operativa | Confirmar versión aplicada una sola vez, RLS en eventos, dos firmas de create_order y acceso a las RPC solo desde servidor. |
| 3 | [Guía, validación](2026-12-15-factura-a-control-fiscal/01-validacion.md) | Migración y aplicación actualizada | Verificar compras, permisos, historial, totales del período y correo en pruebas antes de habilitar. |

Recuperación. Mantener compras y operación fiscal pausadas ante fallos. Conservar eventos y bloqueo de reserva. Aplicar una corrección revisada según la guía.

- [ ] Local de pruebas — fecha ____ · responsable ____
- [ ] Preview con staging — fecha ____ · responsable ____
- [ ] Producción con autorización independiente — fecha ____ · responsable ____

## 2026-12-14 · Numeración de ARCA tras rechazo

Después de 20261215162000 y antes de cumplimiento legal, aplicar una vez la
[migración 20261215162500](../supabase/migrations/20261215162500_arca_numeracion_rechazo.sql).
Coordinar una pausa de emisión durante el reemplazo del índice. No borrar rechazos ni renumerar comprobantes.

- [ ] Local · verificar pgTAP de rechazo, reintento y unicidad.
- [ ] Preview · comprobar que el rechazo existente conserva su intento y que el índice excluye solo rejected.
- [ ] Producción · con autorización independiente, verificar versión e índice antes de reanudar.

## 2026-12-14 · cumplimiento-legal

Fecha de preparación. La secuencia técnica sigue a la corrección de numeración ARCA (20261215162500). Revisión jurídica y contable pendientes.

| Orden | Artefacto | Dependencia | Propósito y control |
|---|---|---|---|
| 1 | [Cumplimiento legal](../supabase/migrations/20261215163000_cumplimiento_legal.sql) | Historial hasta 20261215162500 | Identificación, calendario, libro y constancias. Comprobar cuatro tablas con RLS, permisos, auditoría y netos de catálogo. |
| 2 | [Datos del emisor](../supabase/migrations/20261215164000_datos_emisor.sql) | 20261215163000 | Verificar las tres columnas de legal_settings y la edición versionada con SETTINGS:EDIT. Reemplazar ejemplos antes de emitir. |
| 3 | [Correcciones QA](../supabase/migrations/20261215165000_qa_legal.sql) | 20261215164000 | Límite de altas del libro de quejas (3 por hora por dato de contacto o documento, 30 por origen) y copia congelada del emisor en facturas e intentos. Las facturas previas quedan sin copia y se reimprimen con Configuración vigente. |
| 4 | [Guía de validación](2026-12-14-cumplimiento-legal/01-validacion-manual.md) | Migración y aplicación compatibles | Verificar calendario oficial, correos, accesos, textos, 960/D e impresión. Preservar registros ante reversión. |

- [ ] Local descartable — fecha ____ · responsable ____
- [ ] Preview con staging — fecha ____ · responsable ____
- [ ] Producción con autorización independiente — fecha ____ · responsable ____

## 2026-12-20 · sucursales-informativas

Propósito. Publicar Chilavert (informativa) junto a Murguiondo (central y único retiro) en contacto y pie, con mapa embebido sin clave y «Cómo llegar»; dejar explícito el retiro en Murguiondo en checkout, compra exitosa y correo. Plan en `tsoft-dev/sucursales-informativas/design.md`. Responsable humano por ambiente; Preview/staging antes de Production. Sin seed, variables ni paquetes nuevos.

**Orden crítico:** la migración debe estar aplicada y verificada en el ambiente **antes** de integrar o desplegar el código que lee las columnas nuevas; de lo contrario la tienda no puede leer `settings`.

| Orden | Artefacto | Depende de | Resultado esperado y verificación |
|---|---|---|---|
| 1 | [Guía, pasos previos](2026-12-20-sucursales-informativas/01-aplicar-y-validar.md) | Historial hasta 20261215165000 | Dirección real de Murguiondo cargada y verificada con el formulario vigente, antes de migrar. |
| 2 | [Migración única](../supabase/migrations/20261220120000_sucursales_informativas.sql) | Paso 1 | Aplicada una sola vez: 7 columnas nullable, validador de enlaces y RPC con la misma firma; sin escritura pública. |
| 3 | [Guía, verificación de la ventana](2026-12-20-sucursales-informativas/01-aplicar-y-validar.md) | Migración | Con el formulario anterior, dirección vacía muestra el mensaje genérico amigable y no cambia fila ni versión. |
| 4 | Integrar y desplegar el código | Pasos 2 y 3 confirmados en ese ambiente | Solo cuando la migración del ambiente está confirmada. |
| 5 | [Guía, verificación posterior](2026-12-20-sucursales-informativas/01-aplicar-y-validar.md) | Despliegue | Contacto, pie, retiro, mapas con `sandbox="allow-scripts allow-same-origin"` y `referrerPolicy="no-referrer"`, y «Cómo llegar», en móvil y escritorio. |

Rollback: sin pérdida de datos; las columnas son aditivas. Cualquier corrección va como migración nueva (ver la guía).

- [ ] Local de pruebas — 1 dirección cargada · 2 migración · 3 mensaje amigable · 4 código · 5 verificación — fecha ____ · responsable ____
- [ ] Preview con staging — 1 dirección cargada · 2 migración · 3 mensaje amigable · 4 código · 5 verificación — fecha ____ · responsable ____
- [ ] Producción con autorización independiente — 1 dirección cargada · 2 migración · 3 mensaje amigable · 4 código · 5 verificación — fecha ____ · responsable ____

## 2026-12-20 · seo-base

Propósito: configurar `SITE_URL` como origen canónico en local, Preview y Production, y verificar canónicas, tarjetas sociales, `robots.txt`, sitemap y datos estructurados del local. No agrega migraciones ni dependencias. `SITE_URL` inválida en Production bloquea el rastreo y deja el sitemap en 5xx. El responsable humano configura y valida cada ambiente.

| Orden | Artefacto | Tipo | Propósito | Depende de | Resultado esperado | Validación |
|-------|-----------|------|-----------|------------|--------------------|------------|
| 1 | `build/2026-12-20-seo-base/01-configurar-site-url.md` | Paso manual | Configurar `SITE_URL`, comprobar comportamiento por ambiente y confirmar que `settings.id = 1` corresponde a Murguiondo | Código SEO desplegado y configuración de tienda vigente | Canónicas y tarjetas usan el origen configurado; preview y desarrollo no se indexan; sitemap de producción contiene solo rutas públicas | Seguir la guía 01 en local, Preview y Production; registrar resultados sin valores reales |

- [ ] Local de pruebas — fecha: ____ · responsable: ____
- [ ] Preview — fecha: ____ · responsable: ____
- [ ] Production — fecha: ____ · responsable: ____

Rollback: no hay cambios de esquema ni datos persistidos por SEO. Si se revierte la aplicación, retirar la versión que incorpora estos endpoints y metadatos; conservar `SITE_URL`, que también se usa para los correos.
