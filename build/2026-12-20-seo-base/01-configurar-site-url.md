# SEO base: configurar SITE_URL

Esta guía corresponde a `seo-base`. La configuración por ambiente y las comprobaciones las realiza el responsable del ambiente. No copiar valores reales de variables a documentación, tickets o logs.

## Configuración

Configurar `SITE_URL` como origen canónico del sitio, sin subruta, consulta ni fragmento. Debe usar HTTPS en los ambientes remotos. En local se admite HTTP en `localhost` o `127.0.0.1`.

- Local: cargar el origen del servidor local en la configuración privada del entorno y reiniciar el servidor.
- Preview: configurar el origen del dominio de preview en el ámbito Preview de Vercel.
- Production: configurar el dominio canónico en el ámbito Production de Vercel.

Los cambios de variables en Vercel requieren un nuevo deployment. `VERCEL_ENV=production` habilita los metadatos indexables y el sitemap. Preview y desarrollo quedan con `noindex`, `robots.txt` bloqueando todo y `/sitemap.xml` en HTTP 404.

## Comprobación local

1. En el servidor habitual de desarrollo, solicitar `/sitemap.xml` y comprobar HTTP 404 sin XML.
2. Para revisar el XML de producción, detener el servidor habitual si ocupa el puerto. Iniciar temporalmente `next dev` con `VERCEL_ENV=production`, `SITE_URL` apuntando al origen localhost de ese servidor y Supabase local de pruebas.
3. Solicitar `/sitemap.xml` y comprobar que devuelve XML con inicio, tienda, categorías activas, productos públicos y las seis páginas informativas. Los productos publicados no disponibles siguen incluidos.
4. Detener el servidor temporal, volver a desarrollo y comprobar de nuevo HTTP 404.
5. Verificar en escritorio y móvil las canónicas, descripción, Open Graph y Twitter en inicio, tienda, categoría, producto y páginas informativas. Confirmar que `/admin`, carrito, checkout y compra exitosa tienen `noindex`.

No resetear la base. La inspección usa la base local de pruebas existente.

## Comprobación por ambiente

- Preview debe exponer `robots.txt` con `Disallow: /`, sin línea Sitemap, y responder 404 en `/sitemap.xml`.
- Production debe permitir la tienda pública, bloquear `/admin`, `/api`, `/carrito`, `/checkout` y `/compra-exitosa`, e incluir la URL absoluta del sitemap.
- En Production con URL inválida, `robots.txt` bloquea todo y omite Sitemap; `/sitemap.xml` responde 5xx. Corregir `SITE_URL` y generar un deployment nuevo antes de habilitar indexación.
- Confirmar que la fila principal `settings.id = 1` corresponde a Murguiondo. Solo sus campos configurados de dirección y teléfono pueden aparecer en JSON-LD; horarios no se publican como datos estructurados.

## Registro por ambiente

- [ ] Local de pruebas — fecha: ____ · responsable: ____
- [ ] Preview — fecha: ____ · responsable: ____
- [ ] Production — fecha: ____ · responsable: ____
