# Feature: Tienda pública (tienda-publica)

Estado: Aprobado por IA Maker  
Fecha de creación: 2026-12-02  
Última actualización: 2026-12-14

Fecha de aprobación: 2026-12-02

Estado de implementación (revisión 2026-12-14): Cerrada e integrada en `rehacer` el 2026-12-03 (`896bcd4`).

El contenido aprobado se conserva como registro del alcance y del contexto de su relevamiento; las referencias a «hoy», borradores o pasos no iniciados describen ese momento. Esta cabecera no registra nuevas aprobaciones ni firmas del kit.

## Resumen

Construir el portal público de Librería Blanco con el look and feel del sitio de referencia
(`docs/referencia/sitio-referencia-blanco-shelf.md`): barra informativa, encabezado, inicio (hero, franja de beneficios,
categorías, destacados, ofertas, novedades y bloque "lista de útiles por WhatsApp"), tienda con buscador, filtros y
orden, detalle de producto con variantes y disponibilidad, contacto, preguntas frecuentes, footer y botón flotante de
WhatsApp. Los datos salen de Supabase (tablas con RLS cargadas con datos de ejemplo en local). Carrito y checkout quedan
para la feature siguiente: sus botones se ven pero están inactivos. Incluye cuatro pendientes técnicos heredados de
`base-nextjs`.

## Problema

La rama `rehacer` tiene solo la base técnica: `/` muestra una página mínima y no hay catálogo, navegación, tablas ni
datos. El comercio necesita una tienda que muestre qué vende, dirija la atención a los productos que quiere impulsar y
facilite la consulta por WhatsApp, como base para que la feature siguiente agregue carrito y checkout.

## Objetivo

Que un visitante, sin registrarse y desde mobile o desktop, pueda recorrer el inicio, buscar, filtrar y ordenar el
catálogo, ver el detalle de un producto (con variantes y disponibilidad), consultar por WhatsApp y encontrar la
información de contacto y las preguntas frecuentes, con la apariencia del sitio de referencia y respetando las reglas
del MVP de la spec maestra.

## Actores involucrados

- Visitante / comprador invitado: navega el portal público sin login.
- Librería Blanco (administradoras / responsable): dueña del catálogo y de los datos del comercio. En esta feature no hay
  admin; los datos reales se cargarán después (el admin es una feature posterior).
- WhatsApp: recibe las consultas vía enlaces `wa.me` con mensaje prearmado.
- Supabase: fuente de datos del catálogo, las categorías, las variantes y la configuración del comercio (tablas con RLS;
  datos de ejemplo solo en local) y Storage para imágenes de productos.

## Estado actual verificado

- Base técnica existente (feature `base-nextjs`): Next.js App Router, TypeScript estricto, Tailwind v4, pnpm, Vitest y
  Playwright (`package.json`, `tests/unit`, `tests/e2e`).
- Tokens de diseño definidos en `app/globals.css` (`:root` + `@theme inline` + utilidad `bg-hero-gradient`), verificados
  por `tests/unit/tokens.test.ts`.
- `app/page.tsx` es una página de inicio mínima; no hay rutas de tienda, producto, contacto ni FAQ.
- Clientes de Supabase de servidor y navegador en `lib/supabase/` (`client.ts`, `server.ts`, `env.ts`); al pedir un
  cliente sin variables se lanza un error que nombra la variable faltante (decisión de `base-nextjs`).
- `supabase/migrations/` existe y está vacía (solo `.gitkeep`): no hay tablas.
- Pendientes de `base-nextjs` asignados a esta feature (`tsoft-dev/base-nextjs/feature-doc.md`, "Pendientes" y
  "⚠️ Discrepancias" 1 a 3):
  - `@types/node` está en `^26.6.11` y el proyecto usa Node 22.
  - Vitest muestra el aviso "ESM syntax in a file loaded as CommonJS (vitest.config.ts)".
  - No se verificó que la app funcione con `.env.local` ausente de verdad (el e2e corrió sin Supabase, pero no consta que
    faltara el archivo).
  - El test de "un solo lugar" de los tokens (`tests/unit/tokens.test.ts`, último caso de CA-03) solo busca `--primary:`
    en `app/layout.tsx`, `app/page.tsx` y `postcss.config.mjs`; no recorre el proyecto ni el resto de los tokens.

## Conocimiento aportado por el IA Maker

- La tienda pública debe quedar igual al sitio de referencia (`docs/referencia/sitio-referencia-blanco-shelf.md`), con
  las adaptaciones al MVP decididas abajo.
- Carrito y checkout no entran: son la feature siguiente.
- Reglas de negocio: spec maestra secciones 5, 12, 13, 15 y "Regla comercial de la Home"; oportunidades del rubro en
  `docs/referencia/estudio-de-mercado.md`.
- Deben entrar los pendientes de `base-nextjs`: `@types/node` en `^22`, eliminar el aviso de Vitest, verificar con
  `.env.local` ausente y reforzar el test de tokens en un solo lugar.
- Las ilustraciones del hero son propias (SVG simples de útiles sobre `--hero-gradient`); no se copia la imagen del sitio
  de referencia.

## Flujo principal

1. El visitante entra a `/` y ve la barra informativa, el encabezado, el hero, la franja de beneficios, las categorías,
   los bloques Destacados, Ofertas y Novedades, y el bloque "lista de útiles por WhatsApp".
2. Elige una categoría, un producto, "Ver productos" o "Ver todo", o busca desde la lupa, y llega a `/tienda`.
3. En la tienda busca por texto, filtra por categoría y ordena; ve el contador de resultados y la grilla. La URL refleja
   búsqueda, filtro y orden.
4. Abre un producto en `/producto/<slug>`: ve foto, marca, nombre, precio (y precio anterior si hay oferta), descripción,
   variantes y disponibilidad, y puede consultar por WhatsApp con el producto (y la variante) prearmados.
5. Desde el encabezado o el footer accede a Contacto (`/contacto`) y Preguntas frecuentes (`/faq`); el botón flotante de
   WhatsApp está en todas las páginas.

## Requerimientos funcionales

### Estructura común

- RF-01: Encabezado en todas las páginas: logo + "Librería Blanco", menú Inicio · Tienda · Contacto · Preguntas
  frecuentes con el ítem activo en rojo, búsqueda (lupa) y carrito inactivo ("Próximamente", sin contador). En mobile:
  logo compacto, menú simple y búsqueda accesible (spec sección 77).
- RF-02: Barra informativa sobre el encabezado en todas las páginas: "Retirá gratis por nuestro local · ¿Necesitás
  envío? Consultanos por WhatsApp" (spec sección 78), con enlace de WhatsApp; texto simplificado en mobile si no entra.
- RF-03: Footer en todas las páginas: nombre y sucursal, texto corto, navegación, contacto (dirección, teléfono,
  horario), redes (Facebook, Instagram) y "© 2026 Librería Blanco — Sucursal Murguiondo. Todos los derechos reservados."
- RF-04: Botón flotante verde de WhatsApp (#25D366) abajo a la derecha en todas las páginas, con el mensaje de consulta
  general "Hola, quería hacer una consulta." (spec sección 88).

### Inicio (`/`)

- RF-05: Hero con el degradado `--hero-gradient` e ilustraciones decorativas propias (SVG simples de útiles: manzana,
  regla, lápiz, escuadra, libros, o similares), título "Librería Blanco", subtítulo "Sucursal Murguiondo — Todo para el
  estudio, la oficina y el arte" y botón "Ver productos →" a `/tienda`. Título, subtítulo, texto del botón y enlace salen
  de la configuración del comercio; las ilustraciones son fijas.
- RF-06: Franja de beneficios con íconos, adaptada al MVP: "Retiro en el local · Envíos a consultar por WhatsApp",
  "Pago por transferencia" y "Atención por WhatsApp".
- RF-07: Grilla de categorías activas con ícono y nombre (8 de ejemplo), cada una lleva a `/tienda` filtrada por esa
  categoría.
- RF-08: Bloques de productos en grillas de hasta 4 tarjetas: "Destacados" (con "Ver todo →" a `/tienda`), "🔥 Ofertas"
  y "✨ Novedades". "Destacados" reemplaza al "Más vendidos" de la referencia (mismo lugar y diseño). Un bloque sin
  productos no se muestra.
- RF-09: Bloque "¿Tenés la lista de útiles? Mandala por WhatsApp y te la armamos" con botón de WhatsApp y mensaje
  prearmado (texto propuesto: "Hola, quiero mandarles mi lista de útiles para que me la armen."). Oportunidad tomada del
  estudio de mercado (sección 3.2, punto 2).

### Tarjeta de producto

- RF-10: Foto (o imagen genérica, ver RF-20), badge OFERTA (rojo) o NUEVO (verde), marca en mayúsculas gris, nombre,
  precio en rojo y precio anterior tachado si hay oferta, "Sin disponibilidad" cuando corresponda, y botón de carrito
  inactivo ("Próximamente"). La card lleva a `/producto/<slug>`. Sin SKU, costo, margen ni stock numérico (spec 84).

### Tienda (`/tienda`)

- RF-11: Título "Tienda", buscador "Buscar productos…", botón "Filtros" que despliega categoría ("Todas las categorías")
  y orden, contador "N productos" y grilla de tarjetas.
- RF-12: Búsqueda sin distinguir mayúsculas ni acentos, por nombre, marca, SKU y nombre de categoría. La lupa del
  encabezado lleva a `/tienda` con la búsqueda aplicada.
- RF-13: Órdenes: Destacados (por defecto: primero los destacados según su orden, luego el resto), Precio: menor a
  mayor, Precio: mayor a menor, Nombre A-Z y Novedades. El precio que ordena es el que ve el cliente (promocional si
  hay oferta).
- RF-14: Búsqueda, categoría y orden quedan en la URL: al abrir o compartir la URL se ve el mismo resultado.
- RF-15: Sin resultados: "No encontramos productos para «…»" con "Ver todos los productos" y "Consultanos por WhatsApp".

### Detalle de producto (`/producto/<slug>`)

- RF-16: "← Volver a la tienda", foto, marca, nombre, precio (y anterior tachado si hay oferta), descripción, variantes
  como botones (por ejemplo Tipo: Rayado / Cuadriculado / Liso), disponibilidad de la variante elegida ("✓ Disponible" /
  "Sin disponibilidad", sin números), selector de cantidad − 1 +, botón "Agregar al carrito" inactivo ("Próximamente"),
  botón "Consultar por WhatsApp" y SKU.
- RF-17: "Consultar por WhatsApp" arma el mensaje "Hola, quería consultar por:\n<nombre del producto>" y agrega la
  variante elegida cuando existe (spec sección 88).
- RF-18: Producto inexistente, no publicado o inactivo: página "Producto no encontrado" con enlace a la tienda (respuesta
  404).

### Contacto y Preguntas frecuentes

- RF-19: `/contacto` con dirección, teléfono, horarios (L a V 9-18, sáb 9-13), email y botón de WhatsApp, leídos de la
  configuración del comercio. Sin mapa.
- RF-20: `/faq` con acordeón de las 7 preguntas del sitio de referencia (¿Hacen envíos? · ¿Qué medios de pago aceptan? ·
  ¿Puedo cambiar o devolver un producto? · ¿Los precios incluyen IVA? · ¿Cómo sé si un producto tiene stock? · ¿Emiten
  factura? · ¿Tienen lista de útiles escolares?), con respuestas según las reglas del MVP (retiro en local, envío a
  consultar por WhatsApp, pago por transferencia, disponibilidad Sí/No). Las respuestas sobre temas que el MVP no define
  (cambios y devoluciones, IVA, factura, listas de útiles) remiten a consultar por WhatsApp y no inventan políticas.

### Datos

- RF-21: Catálogo (productos, variantes), categorías y configuración del comercio (datos de contacto, redes, número de
  WhatsApp, textos del hero) en tablas de Supabase creadas por migración, con RLS: el público solo lee productos
  publicados y activos, sus variantes, categorías activas y la configuración pública.
- RF-22: Datos de ejemplo cargados solo en local: los 17 productos y 8 categorías del sitio de referencia, con algunos
  destacados, en oferta, nuevos, con variantes y al menos uno sin disponibilidad, para ejercitar todos los casos. Los
  datos de contacto y redes de ejemplo quedan identificados como ejemplo para reemplazarlos.
- RF-23: Bucket de Storage para imágenes de productos creado por migración (lectura pública). Cuando un producto no tiene
  foto se muestra una imagen genérica (ícono de la categoría sobre fondo suave); los productos de ejemplo no tienen fotos.

### Pendientes técnicos de `base-nextjs`

- RF-24: `@types/node` fijado en `^22`.
- RF-25: `pnpm test` corre sin el aviso ESM/CommonJS de `vitest.config.ts`.
- RF-26: Verificación real con `.env.local` ausente (ver Casos borde).
- RF-27: El test de tokens comprueba que los tokens de diseño se definen solo en `app/globals.css`, recorriendo el código
  del proyecto y no solo `--primary` en tres archivos.

## Reglas de negocio

- RN-01: No se requiere login para navegar (spec sección 5).
- RN-02: Las categorías no se hardcodean en el código; se administran desde la base de datos (spec sección 15).
- RN-03: La Home debe responder rápido: qué vende, qué mirar primero, novedades u ofertas, cómo encontrar lo que
  necesito, cómo compro y cómo consulto por WhatsApp (spec sección 12, "Regla comercial de la Home").
- RN-04: El MVP no maneja stock cuantitativo: la disponibilidad es Sí/No por variante (y por producto cuando no tiene
  variantes); nunca se muestra ni se guarda un número de stock (spec secciones 18 y 84; decisión del responsable).
- RN-05: Un producto con variantes se ve "Sin disponibilidad" en la card solo si ninguna variante está disponible.
- RN-06: Lo no disponible se muestra (no se oculta) con "Sin disponibilidad" y "Consultar por WhatsApp" activo.
- RN-07: El público solo ve productos publicados y activos y categorías activas (AGENTS.md).
- RN-08: Datos del comercio (WhatsApp, dirección, horarios, redes, textos del hero) en configuración, no hardcodeados
  (AGENTS.md). El número de WhatsApp sale de la configuración; `NEXT_PUBLIC_WHATSAPP_NUMBER` existe como variable (cuál
  prevalece lo define el Planificador, sin duplicar la fuente de verdad).
- RN-09: Hay oferta cuando el producto tiene precio promocional menor que el precio de venta: badge OFERTA, precio
  promocional en rojo y precio de venta tachado.
- RN-10: Novedad = marca manual "Mostrar como novedad" (spec sección 83). Si un producto es oferta y novedad, se muestra
  un solo badge: OFERTA (spec 84, evitar exceso de etiquetas).
- RN-11: Destacado = marca manual "Destacar en la tienda" con orden (spec secciones 12 y 81). No es wishlist.
- RN-12: Los enlaces de WhatsApp se generan dinámicamente, con el mensaje codificado y sin datos sensibles (spec 88).
- RN-13: Precios y disponibilidad que se muestran provienen del servidor; el navegador no es fuente de verdad (spec 67).
- RN-14: Los datos de ejemplo se cargan solo en local; nunca en producción.

## Contratos y datos conocidos

- Rutas públicas: `/`, `/tienda`, `/producto/<slug>`, `/contacto`, `/faq` (las de la referencia; cambia la spec 51, que
  proponía `/productos` y `/productos/[slug]`). Slugs en kebab-case en español.
- Datos de producto visibles (spec sección 13): nombre, slug, marca, descripción, categoría, imagen principal, precio de
  venta, precio promocional, SKU, publicado, activo, disponible, destacado + orden, novedad; variantes con nombre del
  atributo (por ejemplo "Tipo"), valor y disponible.
- Tablas y columnas en snake_case en inglés (AGENTS.md); el modelo exacto lo define el Planificador con la spec 49.
- Variables de entorno existentes: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY` (solo servidor), `NEXT_PUBLIC_WHATSAPP_NUMBER`.
- Tokens de diseño: los de `app/globals.css` (definitivos). Verde de WhatsApp y badge NUEVO: `#25D366` / verde.
- Tipografías: Montserrat (títulos) y Open Sans (texto), ya configuradas.
- Catálogo de ejemplo: Cuadernos Rivadavia, Éxito Nº3, Ledesma espiral A4, Triunfante universitario · Lapicera BIC
  Cristal x10 · Resaltadores Stabilo x6 · Marcadores Filgo x10 · Resma Ledesma A4 · Sobres manila x25 · Acuarelas y
  lápices Faber Castell · Mochila escolar 18" · Cartuchera de lona · Agenda A5 · Carpeta Nº3 · Repuesto Rivadavia Nº3 ·
  El Principito. Categorías: Cuadernos, Escritura, Papelería, Arte, Mochilas y Cartucheras, Agendas, Carpetas y
  Repuestos, Libros.
- Mensajes de WhatsApp: consulta general "Hola, quería hacer una consulta."; producto "Hola, quería consultar por:\n
  <nombre>[ — <variante>]"; lista de útiles: texto propuesto en RF-09.

## Casos borde y manejo de errores

- Búsqueda o filtro sin resultados: mensaje de RF-15.
- Parámetros de URL inválidos (orden o categoría inexistentes): se ignoran y se usa el valor por defecto.
- Producto inexistente, no publicado o inactivo: "Producto no encontrado" (404) con enlace a la tienda.
- Producto o variante no disponible: "Sin disponibilidad"; "Consultar por WhatsApp" sigue activo.
- Bloque del inicio sin productos: no se muestra.
- Producto sin foto: imagen genérica de la categoría.
- Clic en "Agregar al carrito" o en el carrito del encabezado: no agrega nada; se comunica "Próximamente" de forma
  accesible (por ejemplo, texto visible o anunciado por lector de pantalla).
- Error al leer datos (Supabase caído o sin variables): el visitante ve un mensaje amigable en español, sin detalles
  técnicos, y la estructura común (encabezado, footer, WhatsApp flotante) sigue visible; el detalle técnico va al log
  del servidor (AGENTS.md; continuidad de la decisión de `base-nextjs`). Las páginas no se rompen con error crudo.
- `.env.local` ausente: aplica el punto anterior; la app levanta y `pnpm build` no falla por la ausencia de variables.

## Restricciones técnicas ya decididas

- Una sola app Next.js; tienda y admin separados por grupos de rutas (AGENTS.md).
- Tokens de diseño exactos de `app/globals.css`, sin cambios; nuevos colores (verde) sin duplicar tokens existentes.
- Supabase con RLS en todas las tablas; esquema y bucket solo mediante migraciones; datos de ejemplo solo en local.
- Ilustraciones del hero propias; no se copian imágenes del sitio de referencia.
- Sin dependencias nuevas sin aprobación del IA Maker.
- `@types/node` en `^22` (decisión del IA Maker en `base-nextjs`).
- Aviso de Vitest: renombrar a `vitest.config.mts` o `"type": "module"` (opciones registradas en `base-nextjs`; la elige
  el Planificador).
- Artefactos ambientales (migraciones a aplicar, bucket, variables, pasos manuales) documentados en `/build` y su
  `manifest.md` (AGENTS.md).

## Criterios de aceptación

- [ ] CA-01: Encabezado, barra informativa, footer y botón flotante de WhatsApp aparecen en `/`, `/tienda`,
      `/producto/<slug>`, `/contacto` y `/faq`, con el ítem de menú activo en rojo, en mobile (375 px) y desktop (1280 px).
- [ ] CA-02: `/` muestra hero con degradado e ilustraciones propias, franja de beneficios del MVP, las 8 categorías de
      ejemplo, bloques Destacados, Ofertas y Novedades (hasta 4 tarjetas cada uno) y el bloque de lista de útiles; un
      bloque sin productos no aparece.
- [ ] CA-03: Las tarjetas muestran badge OFERTA o NUEVO según RN-09/RN-10, marca, nombre, precio en rojo, precio
      anterior tachado en ofertas y "Sin disponibilidad" cuando corresponde; nunca SKU ni números de stock.
- [ ] CA-04: En `/tienda`, buscar "rivadavia" o "RIVADAVÍA" devuelve los productos Rivadavia; filtrar por categoría y
      cada orden de RF-13 dan el resultado esperado; el contador coincide con la grilla; la URL reproduce el resultado.
- [ ] CA-05: Una búsqueda sin coincidencias muestra el mensaje de RF-15 con sus dos acciones.
- [ ] CA-06: El detalle de un producto con variantes permite elegir variante y muestra su disponibilidad sin números; el
      enlace "Consultar por WhatsApp" contiene el mensaje codificado con producto y variante.
- [ ] CA-07: `/producto/<slug-inexistente>` y el slug de un producto no publicado responden 404 con "Producto no encontrado".
- [ ] CA-08: "Agregar al carrito" (card y detalle) y el carrito del encabezado no agregan nada y comunican "Próximamente"
      de forma accesible.
- [ ] CA-09: `/contacto` y `/faq` muestran los datos y las 7 preguntas leídos de la configuración / contenido definido;
      el acordeón funciona con teclado.
- [ ] CA-10: Las categorías, productos, variantes y configuración vienen de Supabase: cambiar un dato en la base local
      (por ejemplo, despublicar un producto o renombrar una categoría) se refleja en la tienda sin tocar código.
- [ ] CA-11: RLS habilitado en todas las tablas nuevas; con la clave anónima no se leen productos no publicados ni
      categorías inactivas, y no se puede insertar, modificar ni borrar.
- [ ] CA-12: Los datos de ejemplo se cargan solo en local y las migraciones aplican limpias en una base vacía; los
      artefactos para otros ambientes quedan en `/build/manifest.md`.
- [ ] CA-13: Sin `.env.local` (archivo ausente de verdad), `pnpm build` termina y las páginas muestran el mensaje
      amigable sin error crudo; encabezado y footer siguen visibles.
- [ ] CA-14: `package.json` declara `@types/node` `^22`; `pnpm typecheck` pasa.
- [ ] CA-15: `pnpm test` corre sin el aviso ESM/CommonJS de Vitest.
- [ ] CA-16: El test de tokens falla si cualquier token de `app/globals.css` se redefine en otro archivo del código del
      proyecto (verificado agregando temporalmente una definición fuera de `globals.css`).
- [ ] CA-17: Accesibilidad básica: HTML semántico, imágenes con `alt` (las ilustraciones decorativas ocultas al lector),
      foco visible y navegación por teclado en menú, filtros, variantes y acordeón.
- [ ] CA-18: `pnpm typecheck`, `pnpm test`, `pnpm build` y `pnpm test:e2e` pasan; los e2e que dependen del catálogo
      corren contra Supabase local con datos de ejemplo.

## Fuera de alcance

- Carrito funcional (agregar, contador, `/carrito`), checkout, creación de pedidos y página de compra exitosa (feature
  siguiente).
- Admin, login y edición del catálogo, del hero o de la configuración.
- "Más vendidos", "más vistos" y "más buscados" calculados, y registro de señales (visitas, búsquedas).
- Listas de útiles por colegio, kits, precio con transferencia, cuotas, botón de arrepentimiento, términos y
  condiciones, privacidad y datos fiscales del vendedor (oportunidades del estudio de mercado para features siguientes).
- Búsqueda tolerante a errores de tipeo; ISBN, autor y editorial.
- Mapa en Contacto.
- Fotos reales de productos y datos reales del comercio; datos en Supabase de producción.
- Mercado Pago, ARCA, stock cuantitativo.
- Recomendaciones "También te puede interesar" en el detalle (spec 85; no está en la referencia).

## Dependencias y recursos

- `docs/referencia/sitio-referencia-blanco-shelf.md` — look and feel objetivo, contenido de cada página y catálogo de ejemplo.
- `docs/referencia/LIBRERIA_BLANCO_MASTER_SPEC_v0.4.md` — secciones 5, 12, 13, 15, 18, 51, 61, 67, 72, 76 a 85 y 88.
  La sección 51 (rutas) debe actualizarse a `/tienda` y `/producto/<slug>` (decisión del responsable).
- `docs/referencia/estudio-de-mercado.md` — sección 3.2, punto 2 ("Mandanos la lista").
- `tsoft-dev/base-nextjs/feature-doc.md` — pendientes técnicos heredados.
- Supabase local con Docker (para migraciones, datos de ejemplo y e2e del catálogo).
- `resources/` — Sin recursos adjuntos.

## Preguntas pendientes

Ninguna.

## Decisiones aprobadas

- 2026-12-02 (ronda 1, 1A): catálogo, categorías y configuración del comercio en tablas de Supabase creadas por
  migración, con RLS, cargadas con los 17 productos y 8 categorías de ejemplo del sitio de referencia, solo en local.
- 2026-12-02 (ronda 1, 2A, decisión del responsable): variantes como opciones de un producto, cada una con
  disponibilidad Sí/No; sin stock numérico. "✓ Disponible" / "Sin disponibilidad" en lugar de "En stock (50 disponibles)".
- 2026-12-02 (ronda 1, 3A): "Agregar al carrito" y el carrito del encabezado visibles pero inactivos, con
  "Próximamente" accesible; sin contador.
- 2026-12-02 (decisión del responsable): rutas `/tienda` y `/producto/<slug>` como la referencia; la spec 51 se actualiza.
- 2026-12-02 (ronda 2, 1A): "Destacados" de curación manual reemplaza a "Más vendidos".
- 2026-12-02 (ronda 2, 2A): lo no disponible se muestra con "Sin disponibilidad"; no se oculta.
- 2026-12-02 (ronda 2, 3A): datos de contacto/redes de ejemplo en la configuración, FAQ según reglas del MVP, franja de
  beneficios adaptada al MVP.
- 2026-12-02 (ronda 3, 1A): búsqueda por nombre, marca, SKU y categoría sin mayúsculas ni acentos; 5 órdenes; estado en
  la URL; mensajes para sin resultados y producto no encontrado; bloques vacíos ocultos.
- 2026-12-02 (ronda 3, 2C): bloque "lista de útiles por WhatsApp" en el inicio y barra informativa de la spec 78; el resto
  del estudio de mercado queda fuera de alcance.
- 2026-12-02 (ronda 3, 3A + condición): imagen genérica sin foto, bucket de Storage por migración, textos del hero en la
  configuración, sin mapa; ilustraciones del hero propias (SVG simples sobre `--hero-gradient`), sin copiar la referencia.
- 2026-12-02: task aprobada tal cual por el responsable del proyecto, incluidos los puntos completados durante el
  relevamiento (badge único OFERTA, disponibilidad de la card con variantes, manejo de errores y parámetros inválidos,
  fuente única del número de WhatsApp a definir por el Planificador, texto propuesto del mensaje de lista de útiles, e2e
  del catálogo contra Supabase local, actualización de la spec 51).

## Aprobación

Relevado con el IA Maker el 2026-12-02 y aprobado tal cual por el responsable del proyecto el 2026-12-02.
La firma del input (`node tsoft-kit/scripts/estado.mjs firmar tienda-publica input`) la registra el responsable en su
terminal; sin esa firma el Orquestador no arranca.
