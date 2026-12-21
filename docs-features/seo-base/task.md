# Feature: SEO base

Estado: Aprobado por IA Maker  
Fecha de creación: 2026-12-20  
Última actualización: 2026-12-20  
Fecha de aprobación: 2026-12-20

## Resumen

Dejar la tienda pública preparada para que Google la encuentre e indexe bien, y para que los enlaces compartidos por
WhatsApp, Instagram o Facebook se vean con título, descripción y foto. Es la base técnica de SEO para el lanzamiento
(~3/1/2027), antes de tener dominio propio: todo toma la URL del sitio de la configuración del ambiente.

## Problema

Hoy la tienda no tiene `sitemap.xml`, `robots.txt`, URL base para metadatos (`metadataBase`), URL canónica, Open Graph
ni datos estructurados. Google no sabe qué páginas indexar ni cuál es la versión "oficial" de cada una, las versiones de
prueba de Vercel podrían indexarse, y al compartir un producto por WhatsApp no sale foto ni precio.

## Objetivo

- Google puede descubrir e indexar inicio, tienda, categorías (vía `?categoria=`), fichas de producto y páginas
  informativas, y **no** indexa admin, carrito, checkout, compra exitosa ni versiones de prueba.
- Cada página pública tiene título y descripción propios, y URL canónica absoluta.
- Compartir cualquier página (en especial una ficha de producto) muestra título, descripción y una imagen.
- Fichas de producto, el local y la navegación exponen datos estructurados válidos (JSON-LD).

## Actores involucrados

- **Visitante** que llega desde Google o desde un enlace compartido.
- **Buscadores y redes** (Google, Meta/WhatsApp) que leen la tienda.
- **IA Maker / quien despliega:** configura la URL del sitio en cada ambiente.

## Estado actual verificado

- **URL del sitio:** ya existe la variable de ambiente `SITE_URL` (validada en `lib/notificaciones-mail/plantillas.ts`,
  `urlBase()`: solo https, o http en localhost), usada hoy por los mails. No hay `metadataBase`.
- **Metadatos:** `app/layout.tsx` define título por plantilla `"%s | Librería Blanco"` y una descripción genérica. Las
  páginas de la tienda tienen `metadata` estática (título); la ficha (`app/(store)/producto/[slug]/page.tsx`) usa
  `generateMetadata` con nombre y descripción del producto (si no tiene descripción: "<nombre> en Librería Blanco.").
- **No existen** `app/sitemap.ts`, `app/robots.ts`, imágenes Open Graph ni JSON-LD en ninguna página.
- **Categorías:** solo como filtro `/tienda?categoria=<slug>` (la spec maestra no tiene `/categoria/[slug]`).
- **404:** la ficha de un producto inexistente ya devuelve 404 (`notFound()`, sin `loading.tsx` a propósito).
  `DatosNoDisponibles` (falla de datos) se renderiza con estado 200.
- **Imágenes:** las fotos de producto están en Supabase Storage.

## Conocimiento aportado por el IA Maker

- El dominio propio (`.com.ar`, NIC Argentina) todavía no está comprado; la tienda tiene que funcionar con la URL que se
  configure en cada ambiente y pasar al dominio sin tocar código.
- Análisis previo: `resources/03-seo-posicionamiento-productos.md` (auditoría técnica, secciones de SEO técnico y datos
  estructurados). Es material de referencia: el alcance es el de este documento.

## Flujo principal

1. Google lee `robots.txt`, encuentra `sitemap.xml` y recorre las URLs públicas.
2. Cada página devuelve título, descripción, canónica absoluta y Open Graph.
3. La ficha de producto incluye JSON-LD `Product` con precio en ARS y disponibilidad, y `BreadcrumbList`.
4. Al compartir un enlace, WhatsApp/Meta muestran la tarjeta con imagen.

## Requerimientos funcionales

- RF-01: `robots.txt` que permite la tienda pública y bloquea `/admin`, `/api`, `/carrito`, `/checkout`,
  `/compra-exitosa`; incluye la URL del sitemap.
- RF-02: `sitemap.xml` generado desde la base con inicio, tienda, una URL por categoría visible, cada producto publicado
  y las páginas informativas (contacto, FAQ, legales).
- RF-03: `metadataBase` y canónica absoluta tomadas de `SITE_URL`.
- RF-04: Título y descripción propios para inicio, tienda, tienda filtrada por categoría y ficha de producto.
- RF-05: Open Graph y Twitter card en todas las páginas públicas; en la ficha, la foto principal del producto.
- RF-06: JSON-LD `Product` + `Offer` en la ficha, `BreadcrumbList` en ficha y tienda por categoría, y datos del local
  (`Store`/`LocalBusiness`) en inicio o contacto.
- RF-07: Fuera de producción (previews de Vercel, desarrollo) todas las páginas van con `noindex` y `robots.txt` bloquea
  todo.
- RF-08: Las páginas de error de datos (`DatosNoDisponibles`) van con `noindex`.

## Reglas de negocio

- Solo se listan e indexan productos y categorías visibles en la tienda (mismas reglas de publicación que hoy).
- El precio del JSON-LD es el mismo que muestra la ficha (fuente: base de datos, nunca el navegador).
- No se inventan datos: si un producto no tiene foto o descripción, se usa el valor por defecto acordado.

## Contratos y datos conocidos

- Variable de ambiente: `SITE_URL` (ya existe). Distinguir producción de previews con la variable de Vercel
  correspondiente (a definir en el plan).
- Sin migraciones ni cambios de base previstos.

## Casos borde y manejo de errores

- `SITE_URL` vacía o inválida: no se rompe la página; se omiten canónica/OG absolutas y se marca `noindex`.
- Producto sin foto: Open Graph usa la imagen genérica de la tienda.
- Producto sin descripción: descripción armada con nombre, categoría y "Librería Blanco".
- Falla de base al generar el sitemap: responde un error, no un sitemap vacío que haga desindexar.

## Restricciones técnicas ya decididas

- Next.js 16 App Router: `app/sitemap.ts`, `app/robots.ts`, `generateMetadata`, imágenes OG por convención de archivos.
- Sin dependencias nuevas.
- No se crean rutas nuevas de categoría (`/categoria/[slug]`): queda para otra etapa.

## Criterios de aceptación

- [ ] CA-01: `/robots.txt` en producción permite la tienda, bloquea admin/api/carrito/checkout/compra-exitosa y apunta al
  sitemap; en preview bloquea todo.
- [ ] CA-02: `/sitemap.xml` lista inicio, tienda, categorías visibles, productos publicados y páginas informativas, con
  URLs absolutas de `SITE_URL`, y no lista productos ocultos.
- [ ] CA-03: Cada página pública tiene título, descripción y canónica absoluta propios.
- [ ] CA-04: Una ficha de producto tiene Open Graph con su foto, y JSON-LD `Product`/`Offer` (precio ARS) y
  `BreadcrumbList` válidos.
- [ ] CA-05: Las páginas no públicas y las de error de datos tienen `noindex`.
- [ ] CA-06: Cambiar `SITE_URL` cambia todas las URLs absolutas sin tocar código.
- [ ] CA-07: Nada de lo existente (compra, panel, mails) cambia de comportamiento.

## Fuera de alcance

- Rutas propias por categoría (`/categoria/[slug]`) y navegación facetada.
- Campo GTIN / código de barras y Google Merchant Center.
- Píxel de Meta, Conversions API, Google Analytics / Tag Manager (feature aparte de medición).
- Alta en Search Console y Google Business Profile (tareas manuales del IA Maker, no código).
- Optimización de imágenes (`unoptimized`) y rendimiento.
- Datos de Chilavert en el JSON-LD (depende de `sucursales-informativas`; se suma después).

## Dependencias y recursos

- `resources/03-seo-posicionamiento-productos.md` — investigación SEO (referencia).
- Corre en paralelo con `sucursales-informativas`; ambas tocan metadatos de `/contacto` y el pie de página solo de forma
  menor: integrar con cuidado.

## Preguntas pendientes

Ninguna

## Decisiones aprobadas

- 2026-12-20 — Alcance aprobado por el IA Maker: sitemap, robots, URL base y canónica desde `SITE_URL`, títulos y
  descripciones, Open Graph, JSON-LD de producto/local/navegación, `noindex` en previews y 404 correctos. Fuera: rutas por
  categoría, GTIN y medición.
- 2026-12-20 — Título de la ficha: "<Producto> — <Categoría> | Librería Blanco".
- 2026-12-20 — Imagen genérica para compartir: tarjeta generada por código (logo, nombre y "Librería y papelería · Villa
  Lugano" en los colores de la marca); se usa en inicio, tienda y productos sin foto.
- 2026-12-20 — Tienda con búsqueda, orden o paginación: `noindex` y canónica a la tienda sin filtros o a la categoría; se
  indexan solo la tienda sin filtros y cada categoría.
- 2026-12-20 — Datos del local en JSON-LD: por ahora solo Murguiondo (dirección, teléfono, horarios de `settings`).
- 2026-12-20 — Disponibilidad en JSON-LD: "InStock" si el producto está publicado y disponible; "OutOfStock" si está
  marcado como no disponible.
