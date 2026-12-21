# SEO para posicionar los productos — Librería Blanco (y futuros importados)

**Fecha:** 20/12/2026 · Complementa `02-marketing-digital-libreria-blanco.md`.
**Método:** auditoría del código de la tienda (`C:\dev\tsoft\libreriablanco`, rama `rehacer`), autocompletado
de Google Argentina (consultado el 20/12/2026) y documentación de Google y de terceros.

> Marcas: **[verificado]** = documentación oficial o varias fuentes coincidentes · **[estimado]** = fuentes
> secundarias · **[a validar]** = confirmar antes de decidir.

---

## 0. Resumen

1. **La gente ya busca la librería por nombre.** Google Argentina sugiere *"libreria blanco lugano"* y
   *"librería blanco lugano chilavert"*. Hay demanda de marca y es el primer resultado que tiene que ganar la tienda.
   Esto también indica que el local está en **Villa Lugano, sobre Chilavert**, y no en Mataderos o Liniers como se
   supuso antes. **Confirmar dirección y barrio.**
2. **Hay tres frentes de SEO, en este orden de rendimiento:**
   **(a) SEO local** (Maps y "librería + barrio"), **(b) Google Shopping gratis** (fichas de productos con
   Merchant Center) y **(c) SEO orgánico** de la tienda (productos, categorías y páginas de listas de útiles).
3. **La tienda tiene buena base técnica**: HTML renderizado en el servidor, URLs amigables (`/producto/cuaderno-…`),
   títulos con plantilla e idioma `es`. Pero **le falta casi todo lo demás**: sitemap, robots, canonical, datos
   estructurados (JSON-LD), Open Graph, imágenes optimizadas, código de barras (EAN/GTIN), **páginas de categoría
   indexables** y **dominio propio** (hoy es `libreriablanco.vercel.app`).
4. **Las búsquedas de temporada tienen patrones claros:** "lista de útiles + grado/colegio/año", "producto +
   atributo" (*carpeta n3 con ganchos*, *cuaderno a4 tapa dura*), "producto + personaje o marca" (*carpeta n3
   stitch*, *agenda 2027 mooving*) y "kit escolar + gremio" (*kit escolar la bancaria 2027*).
5. **Google con IA** (AI Overviews y AI Mode) baja los clics en búsquedas informativas. Hay cifras de −21% a −61%
   según la fuente, y Google lo niega [estimado]. Las búsquedas de compra se ven menos afectadas porque llevan a
   Shopping, Maps e imágenes [estimado]. **Conclusión: priorizar datos de producto estructurados y Merchant Center
   por sobre los artículos de blog.**
6. **En Mercado Libre, para los importados, el SEO es otro:** título claro sin relleno de palabras, **ficha técnica
   completa** (los filtros solo muestran publicaciones con atributos cargados), envío rápido y reputación.

---

## 1. Cómo busca la gente (autocompletado de Google Argentina, 20/12/2026)

| Intención | Lo que sugiere Google | Qué hacer |
|---|---|---|
| **Marca + barrio** | *libreria blanco lugano*, *librería blanco lugano chilavert* | Perfil de Google con dirección exacta; título del inicio "Librería Blanco — Librería en Villa Lugano"; datos estructurados `LocalBusiness` |
| **Librería + barrio** | *libreria mataderos*, *libreria liniers*, *libreria villa luro*, *libreria lugano*, *libreria villa lugano* | Página "Librería en Villa Lugano" y menciones de barrios cercanos en el contenido (sin páginas falsas por barrio) |
| **Cercanía y horario** | *libreria cerca de mi*, *libreria cercana*, *libreria cerca abierta*, *libreria escolar abierta hoy*, *abierta domingo* | **Horarios correctos y especiales** en el perfil de Google; horario visible en la web |
| **Lista de útiles** | *lista de utiles escolares 2026*, *…nivel inicial*, *…para primer grado primaria*, *lista de utiles colegio [nombre]*, *…ministerio de educacion* | Páginas por grado y por colegio: "Lista de útiles 1er grado 2027", "Lista de útiles [Colegio] 2027" |
| **Producto + atributo** | *cuaderno a4*, *cuaderno tapa dura*, *cuaderno abc*, *carpeta n3 con ganchos*, *carpeta n3 dos tapas*, *mochila escolar con carrito*, *mochila escolar reforzada*, *resma a4 75 gr* | Nombres de producto con el atributo buscado y filtros por atributo |
| **Producto + personaje o marca** | *carpeta n3 stitch / snoopy / stranger things*, *cartucheras mooving*, *agenda 2027 mooving / fw* | Marca y licencia en el nombre del producto y en el campo marca |
| **Segmento** | *mochila escolar adolescente / niña / nena*, *cartucheras grandes*, *cartuchera transparente* | Agrupar en categorías o colecciones |
| **Kits de gremios** | *kit escolar la bancaria 2027*, *kit escolar uom*, *utiles escolares uoyep 2027* | **Oportunidad B2B:** los gremios compran kits en volumen. No es SEO, es venta directa [a evaluar] |
| **Agendas** | *agenda 2027*, *agenda 2027 diaria*, *agenda 2027 personalizada* | Categoría "Agendas 2027" activa ya (hoy es temporada) |

**Herramientas gratuitas para seguir investigando:** Google Trends (estacionalidad), Planificador de palabras
clave de Google Ads (volúmenes, requiere cuenta), Search Console (qué búsquedas ya traen visitas, una vez
conectado) y el buscador de Mercado Libre (sus sugerencias muestran cómo nombra la gente los productos).

---

## 2. Dónde puede aparecer un producto en Google

| Lugar | Cómo se entra | Costo |
|---|---|---|
| **Paquete local y Maps** | Perfil de Empresa de Google, reseñas, cercanía | Gratis |
| **Pestaña Shopping y fichas de producto** en Búsqueda, Imágenes, Lens y YouTube | Merchant Center + feed o datos estructurados. Fichas gratuitas en Argentina desde 2020 [verificado] | Gratis (anuncios aparte) |
| **"Disponible cerca" (inventario local)** | Fichas locales gratuitas en Merchant Center | Gratis [a validar requisitos] |
| **Resultados orgánicos** | Páginas de producto, categoría y listas con buen contenido y técnica | Gratis |
| **Resultados enriquecidos** (precio, stock y envío en el resultado) | JSON-LD `Product` + `Offer` [verificado] | Gratis |
| **AI Overviews y AI Mode** | Contenido claro, datos estructurados, reseñas; Google cita fuentes | Gratis, difícil de controlar |

---

## 3. Auditoría técnica de la tienda (rama `rehacer`, 20/12/2026)

### Lo que está bien

- Páginas renderizadas en el servidor (Next.js App Router): Google ve el contenido sin ejecutar JavaScript.
- URLs amigables en español (`/producto/[slug]`, con un formato de slug validado en la base).
- `title` con plantilla `"%s | Librería Blanco"` y `lang="es"` (`app/layout.tsx`).
- `generateMetadata` en la ficha de producto, con nombre y descripción (`app/(store)/producto/[slug]/page.tsx`).
- `h1` con el nombre del producto; marca visible; datos de autor, editorial e ISBN en libros.
- `next/image` con `alt` (texto alternativo de la foto, o el nombre del producto).
- El 404 de un producto inexistente devuelve 404 de verdad (hay un comentario explícito en el código).

### Lo que falta o hay que corregir

| # | Problema | Dónde | Impacto | Solución |
|---|---|---|---|---|
| 1 | **Sin dominio propio** (`libreriablanco.vercel.app`) | Infraestructura | **Alto**: la autoridad se construye sobre un subdominio ajeno; confunde a la marca | Registrar `libreriablanco.com.ar` (NIC Argentina) y conectarlo en Vercel **antes** de empezar con SEO |
| 2 | **Sin `sitemap.xml` ni `robots.txt`** | `app/` | Alto | `app/sitemap.ts` (productos publicados, categorías y páginas) y `app/robots.ts` (bloquear `/admin`, `/carrito`, `/checkout`, `/compra-exitosa` y parámetros de orden) |
| 3 | **Sin `metadataBase` ni canonical** | `app/layout.tsx` y páginas | Alto | `metadataBase` con el dominio; `alternates.canonical` en cada página |
| 4 | **Las categorías solo existen como filtro `/tienda?categoria=x`** con el mismo `h1` "Tienda" | `app/(store)/tienda/page.tsx` | **Alto**: no hay páginas de categoría que posicionen ("cuadernos", "mochilas escolares") | Páginas de categoría con URL propia (por ejemplo `/categoria/cuadernos` o `/tienda/cuadernos`), con `h1`, texto introductorio y título propios. **Ojo:** la spec dice explícitamente "no hay `/categoria/[slug]`". Es una decisión a revisar con el responsable del proyecto |
| 5 | **Filtros, orden y página generan URLs duplicadas** (`?orden=`, `?pagina=`, `?q=`) | `/tienda` | Medio | Canonical a la versión limpia; `noindex` en resultados de búsqueda interna; orden por robots o fragmento [verificado: guía de Google sobre navegación por facetas] |
| 6 | **Sin datos estructurados JSON-LD** | Producto, inicio y contacto | Alto | `Product` + `Offer` (precio, moneda ARS, disponibilidad, marca, GTIN, imagen); `BreadcrumbList`; `LocalBusiness`/`Store` (dirección, horario, teléfono, mapa); `Organization` con `MerchantReturnPolicy` (el botón de arrepentimiento ya define la política) [verificado: Google Search Central] |
| 7 | **Sin Open Graph ni imagen para compartir** | Layout y producto | Alto para WhatsApp | `openGraph` con la foto del producto, nombre y precio; `opengraph-image` por defecto con el logo |
| 8 | **Imágenes sin optimizar** (`unoptimized`) | `components/store/ImagenProducto.tsx`, `GaleriaProducto.tsx` | Medio (velocidad en celulares) | Activar la optimización de Next (configurar `images.remotePatterns` para el Storage de Supabase) o servir versiones redimensionadas; WebP o AVIF |
| 9 | **Sin campo EAN/GTIN** (solo `sku`) | Tabla `products` | Medio-alto para Shopping | Agregar `gtin` (código de barras) al producto y a la variante. Merchant Center lo pide en productos de marca. Se carga con el lector del local o por planilla |
| 10 | **Descripción de respaldo genérica** ("X en Librería Blanco.") | `generateMetadata` | Medio | Plantilla con marca, atributo y beneficio; cargar descripciones reales en los productos más importantes |
| 11 | **Título de producto = solo el nombre** | `generateMetadata` | Medio | `"{Nombre} {marca} {atributo clave} | Librería Blanco"`, hasta unos 60 caracteres |
| 12 | **Todo es `force-dynamic`**: cada visita consulta la base | `app/(store)/layout.tsx` | Medio (tiempo de respuesta, Core Web Vitals) | Evaluar caché o revalidación por tiempo para catálogo y producto [a evaluar con el equipo: hoy se eligió así para que los cambios se vean al instante] |
| 13 | **Error de datos ("datos no disponibles") posiblemente con estado 200** | `DatosNoDisponibles` | Bajo | Devolver 503 para que Google no indexe una página de error [a verificar] |
| 14 | **Previews de Vercel indexables** | Vercel | Bajo | Vercel suele mandar `noindex` en los previews [a verificar]; el dominio de producción es el único canonical |
| 15 | **Sin Search Console, Merchant Center ni Bing Webmaster Tools** | Cuentas | Alto | Darlas de alta con el dominio propio y enviar el sitemap. Bing alimenta a varios asistentes de IA [estimado] |

---

## 4. SEO de la ficha de producto (lo que se carga en el panel)

**Nombre del producto** (es el `h1` y la base del título):
`[Tipo de producto] [Marca] [Modelo o licencia] [Atributo clave] [Medida o cantidad]`

| Mal | Bien |
|---|---|
| Carpeta Stitch | Carpeta N°3 Mooving Stitch con ganchos, 2 tapas |
| Cuaderno ABC | Cuaderno ABC Rivadavia tapa dura 50 hojas rayadas |
| Resma | Resma A4 75 g Boreal 500 hojas |
| Mochila | Mochila escolar con carrito 18" reforzada — nena |

**Descripción** (mínimo 3 o 4 líneas propias; no copiar la del fabricante tal cual):
1. Para qué sirve y para quién (1–2 líneas).
2. Características: medidas, hojas, gramaje, material, colores.
3. Qué incluye.
4. Retiro en el local de Villa Lugano o envío; la consulta por WhatsApp.

**Fotos:** la primera con fondo blanco y el producto solo; luego detalle, en uso y escala. El nombre del archivo
y el texto alternativo describen el producto (`carpeta-n3-mooving-stitch.jpg`).
**Datos:** marca, EAN, categoría correcta, variantes (color, rayado o cuadriculado), disponibilidad real.

**Prioridad:** primero los **50 productos de temporada que más se venden** (los de las listas), no todo el catálogo.

---

## 5. Arquitectura de contenidos

### Mapa de palabras clave → página

| Página | Búsqueda objetivo | Tipo |
|---|---|---|
| Inicio | librería blanco, librería villa lugano, librería escolar caba | Marca y local |
| `/libreria-villa-lugano` (o la página de contacto ampliada) | librería en villa lugano, librería cerca, abierta hoy | Local |
| Categoría Cuadernos | cuaderno a4, cuaderno tapa dura, cuaderno abc | Categoría |
| Categoría Carpetas | carpeta n3, carpeta n3 con ganchos | Categoría |
| Categoría Mochilas | mochila escolar, mochila con carrito, mochila adolescente | Categoría |
| Categoría Agendas | agenda 2027, agenda 2027 diaria | Categoría de temporada |
| Categoría Resmas y oficina | resma a4, resma a4 75 g | Categoría (B2B) |
| `/listas/1er-grado-2027` (y otros grados) | lista de útiles 1er grado 2027, lista de útiles nivel inicial | Lista y guía |
| `/listas/[colegio]-2027` | lista de útiles [colegio] 2027 | Lista por colegio (oportunidad de poca competencia) |
| `/kits/...` | kit escolar primaria | Kits |

### Reglas

- **Una página = una intención.** No crear páginas casi iguales por barrio ("librería en Mataderos",
  "librería en Liniers") si el local está en un solo lugar: Google lo considera spam de páginas de entrada.
- **Enlazado interno:** inicio → categorías → productos; cada producto con migas de pan (`BreadcrumbList`) y
  "productos relacionados"; cada lista de útiles enlaza a los productos que contiene.
- **Contenido útil, no relleno:** una guía corta por categoría de temporada ("Cómo elegir la mochila escolar",
  "Lista de útiles 1er grado: qué es imprescindible y qué se reutiliza"). Responden preguntas que Google con IA
  puede citar.
- **Las listas por colegio son el diferencial** del estudio de mercado. Además son el mejor activo de SEO: poca
  competencia, intención de compra alta y se reutilizan cada año (se cambia el año en la URL y el título).

---

## 6. SEO local (lo que más rinde en el corto plazo)

- **Perfil de Empresa de Google** completo (ver el estudio de marketing): categoría "Librería", dirección exacta
  en Villa Lugano, **horarios especiales de temporada** (la gente busca "abierta hoy" o "abierta domingo"),
  productos, fotos y publicaciones.
- **Reseñas:** Google las usa como factor de posicionamiento local [estimado]. Pedir una a cada cliente. Meta:
  30 o más antes de marzo.
- **Mismo nombre, dirección y teléfono en todos lados** (web, Google, Instagram, Mercado Libre, directorios).
  Cualquier diferencia resta.
- **JSON-LD `LocalBusiness` / `Store`** en la web con los mismos datos y el link al perfil de Google.
- **Directorios:** Apple Maps (Apple Business Connect), Bing Places y Waze. Gratis, cargar una vez.

---

## 7. Google Merchant Center (productos gratis en Shopping)

1. Crear la cuenta de Merchant Center con el **dominio propio verificado**.
2. Cargar los productos con un **feed** (archivo XML o CSV generado por la tienda, o lectura automática de los
   datos estructurados). Campos clave: id, título, descripción, link, imagen, precio en ARS, disponibilidad, marca,
   **GTIN**, condición "nuevo" y envío.
3. Activar **fichas gratuitas** (vienen activadas por defecto en cuentas nuevas) [verificado] y, si se puede,
   **fichas locales** ("disponible en la tienda").
4. Mantener precio y stock **iguales en la web y en el feed**: si difieren, Google rechaza los productos.
5. Revisar semanalmente en la pestaña de diagnóstico los productos rechazados.

Después, si funciona, se pueden probar **anuncios de Shopping** con el mismo feed.

---

## 8. SEO para buscadores con IA (AI Overviews, AI Mode, ChatGPT)

- El efecto en el tráfico está en discusión. Ahrefs mide −34,5% de clics cuando aparece un AI Overview y Google
  dice que el tráfico total es estable [estimado, fuentes en conflicto]. Para un comercio local el riesgo es menor:
  las búsquedas de compra terminan en Maps, Shopping y fichas.
- Qué ayuda a ser citado: **datos estructurados completos**, información clara y verificable (dirección, horarios,
  medios de pago, envíos, política de cambios), **preguntas frecuentes reales** en la web y reseñas.
- El tráfico que llega desde asistentes de IA es chico, pero convierte bien según Ahrefs [estimado]. No justifica
  invertir aparte: sale solo si se hace bien lo anterior.

---

## 9. SEO en Mercado Libre (para los productos importados)

- **Título:** `Producto + marca + modelo + atributo clave` (por ejemplo, *Organizador de escritorio acrílico 5
  divisiones transparente*). Sin relleno ni palabras repetidas: ML lo detecta y puede penalizar [estimado]. Los
  títulos largos se cortan en el listado; el límite depende de la categoría.
- **Ficha técnica completa:** cada categoría tiene atributos obligatorios y opcionales. Los **filtros laterales
  solo muestran publicaciones con esos atributos cargados** [estimado, jaguarsheet y base.blog]. Completar el 100%.
- **Fotos:** la primera con fondo blanco; luego uso, medidas y detalle. Video si la categoría lo admite.
- **Ventas y reputación** empujan el posicionamiento; también la velocidad de respuesta a preguntas [estimado].
- **Envío:** Mercado Envíos Full y el envío gratis mejoran la exposición [estimado, fuente comercial].
- **Mercado Ads:** recién con reputación y ventas orgánicas (ver el estudio de marketing).
- Herramientas de análisis de ML (Nubimetrics, Real Trends) son pagas; para arrancar alcanza con el buscador y
  los "más vendidos" (prompt 02 del detector del curso).

---

## 10. Medición

| Indicador | Herramienta | Meta inicial |
|---|---|---|
| Páginas indexadas / con error | Search Console → Indexación | Todas las de productos publicados indexadas |
| Impresiones y clics por búsqueda | Search Console → Rendimiento | Crecer mes a mes; detectar búsquedas nuevas |
| Búsquedas de marca ("librería blanco") | Search Console | Posición 1 |
| Productos aprobados en Shopping | Merchant Center | Más del 90% aprobados |
| Vistas, llamadas y "cómo llegar" | Perfil de Empresa | Subir en ene–mar |
| Velocidad (Core Web Vitals) | Search Console / PageSpeed Insights | Aprobado en celulares |
| Ventas desde búsqueda orgánica | Analítica + UTM + "¿cómo nos conociste?" | Medible desde el día 1 |

---

## 11. Plan priorizado

**Antes de temporada (dic–ene), lo urgente:**
1. Confirmar dirección y barrio; **perfil de Google** completo con horarios de temporada.
2. **Dominio propio** conectado a la tienda.
3. Desarrollo en la tienda: `sitemap` y `robots`, `metadataBase` y canonical, **Open Graph** por producto,
   **JSON-LD** `Product` / `Offer` / `BreadcrumbList` / `LocalBusiness`.
4. Search Console y Bing Webmaster Tools; enviar el sitemap.
5. Nombres, descripciones y fotos de los **50 productos de temporada**; categoría "Agendas 2027".

**En temporada (feb–mar):**
6. Páginas de **listas por grado y por colegio** (aunque sean simples).
7. Merchant Center con fichas gratuitas (requiere GTIN en los productos de marca: agregar el campo).

**Después (abr en adelante):**
8. Páginas de categoría con URL propia (decisión de arquitectura a revisar con la spec).
9. Optimización de imágenes y caché; guías por categoría; Apple y Bing Places.
10. Para importados: SEO de publicaciones en Mercado Libre desde el día 1.

Cada punto de desarrollo es una feature para relevar en el repo de la librería con el TSOFT AI Dev Kit.
**No se modificó ese repo.**

---

## 12. Actualización (20/12/2026): dos sucursales

Miguel confirmó que hay **dos sucursales: Murguiondo y Chilavert**. Consecuencias para el SEO local:
- **Un Perfil de Empresa de Google por sucursal** (cada uno con su dirección, horario, fotos y reseñas).
- **Una página por sucursal** en la web (dirección, mapa, horario, WhatsApp) y un `LocalBusiness`/`Store` por cada una,
  con la marca común (`Organization` "Librería Blanco"). Al haber dos locales reales, las páginas por barrio **sí**
  tienen sentido (una por sucursal, no por cada barrio cercano).
- Mismo nombre comercial en los dos perfiles; el nombre de la sucursal va en la página y en el perfil solo si es parte
  del nombre real del comercio (Google penaliza agregar palabras clave al nombre).

## 13. Pendientes para validar

- Dirección exacta y barrio del local (las sugerencias de Google indican Villa Lugano, calle Chilavert).
- Si ya existe un perfil de Google de la librería y quién lo administra.
- Disponibilidad de `libreriablanco.com.ar` en NIC Argentina.
- Requisitos vigentes de las fichas locales de Merchant Center en Argentina.
- Comportamiento de `DatosNoDisponibles` (estado HTTP) y del `noindex` en los previews de Vercel.

---

## Fuentes (consultadas el 20/12/2026)

- Autocompletado de Google Argentina (`suggestqueries.google.com`, `hl=es-419`, `gl=ar`), 20/12/2026: datos propios.
- Datos estructurados de producto para comercios: https://developers.google.com/search/docs/appearance/structured-data/merchant-listing · Política de devoluciones: https://developers.google.com/search/docs/appearance/structured-data/return-policy · Política de envíos: https://developers.google.com/search/docs/appearance/structured-data/shipping-policy · Introducción a `Product`: https://developers.google.com/search/docs/advanced/structured-data/product
- Atributos de Merchant Center: https://support.google.com/merchants/answer/6386198 · Especificación de datos de producto: https://support.google.com/merchants/answer/7052112 · Fichas gratuitas: https://support.google.com/merchants/answer/13889434?hl=es-419
- Navegación por facetas: https://developers.google.com/crawling/docs/faceted-navigation?hl=es · https://developers.google.com/search/blog/2024/12/crawling-december-faceted-nav · https://vercel.com/i/faceted-navigation-seo · https://scandiweb.com/blog/faceted-navigation-seo/
- IA y búsqueda: https://blog.google/intl/es-419/noticias-de-la-empresa/la-ia-en-el-buscador-esta-generando-mas-consultas-y-clics-de-mayor-calidad/ · https://ahrefs.com/blog/es/impacto-de-ia-en-seo · https://ahrefs.com/blog/es/ai-mode-google · https://ecosistemastartup.com/google-ai-overviews-43-trafico-organico-cae-61-en-2026/
- SEO en Mercado Libre: https://jaguarsheet.com/es/blog/seo-mercado-libre · https://base.com/es-AR/blog/atributos-publicacion-mercado-libre/ · https://base.com/es-AR/blog/algoritmo-de-mercado-libre-guia-de-seo-y-reputacion-para-vendedores/ · https://algoritmodigital.com.ar/optimizacion-publicaciones-mercado-libre/ · https://academia.nubimetrics.com/crear-titulos-mercado-libre
