# Feature: Experiencia mobile tipo app (experiencia-mobile)

Estado: Aprobado por IA Maker  
Fecha de creación: 2026-12-08  
Última actualización: 2026-12-14

Fecha de aprobación: 2026-12-08

Estado de implementación (revisión 2026-12-14): Cerrada e integrada en `rehacer` el 2026-12-09 (`a13ad6a`). Teclado e instalación en dispositivos reales: a confirmar.

El contenido aprobado se conserva como registro del alcance y del contexto de su relevamiento; las referencias a «hoy», borradores o pasos no iniciados describen ese momento. Esta cabecera no registra nuevas aprobaciones ni firmas del kit.

## Resumen

Que el portal público, visto desde un celular, se use como una app: navegación con una barra inferior fija, acciones
principales siempre a la vista (agregar al carrito, finalizar compra, confirmar pedido), carrito compacto, filtros
deslizables, sin el footer de sitio web e instalable en la pantalla de inicio. En tablet y escritorio el portal queda
como está.

## Problema

La mayoría de los clientes entra desde el celular. Hoy, en mobile:

- El carrito ocupa ~150 px por producto (nombre, precio unitario, cantidad, subtotal y "Eliminar" en filas separadas): con
  5 productos el botón "Finalizar compra" queda varias pantallas más abajo.
- En el detalle de producto el botón "Agregar al carrito" queda fuera de la primera pantalla.
- En el checkout el botón "Confirmar pedido" está al final de un formulario largo.
- Los filtros de la tienda son un panel desplegable con selectores y botón "Aplicar", propio de un sitio de escritorio.
- El footer (marca, navegación, contacto, redes) es largo y propio de una web; el responsable quiere que en mobile se
  sienta una app.
- El botón flotante de WhatsApp tapa contenido (botones de las tarjetas, partes del formulario).

## Objetivo

Que un comprador desde un celular (360 a 430 px de ancho) pueda navegar, buscar, filtrar, agregar al carrito y finalizar la
compra con las acciones principales siempre al alcance del pulgar, sin footer web, y que pueda instalar el portal en su
pantalla de inicio con el ícono de Librería Blanco.

## Actores involucrados

- Comprador invitado desde un celular: usa el portal público sin login.
- Librería Blanco (responsable): define qué va en la navegación y aprueba el resultado.
- Backoffice (`/admin`): fuera de alcance; no cambia.

## Estado actual verificado

- La estructura común del portal está en `components/store/EstructuraTienda.tsx`: barra informativa, `Encabezado`,
  `<main>`, `PieDePagina`, `WhatsAppFlotante` y `AvisoCarrito`. La usan el layout del grupo `(store)` y el 404 global.
- Menú principal: `components/store/NavegacionPrincipal.tsx` (Inicio, Tienda, Contacto, Preguntas frecuentes), en una
  segunda fila del encabezado en mobile.
- Footer: `components/store/PieDePagina.tsx`. Es el único lugar del portal con el enlace "Botón de arrepentimiento"
  (`/arrepentimiento`), verificado por `tests/e2e/ajustes-tienda.spec.ts` (CA-14 de carrito-checkout) en todas las rutas
  públicas.
- Carrito: `components/store/ContenidoCarrito.tsx`; líneas en columna en mobile y resumen (`aside`) debajo.
- Checkout: `components/store/FormularioCheckout.tsx`; desde el segundo ajuste mobile del 2026-12-08, en mobile muestra el total arriba de "Confirmar pedido"; el resumen del pedido queda debajo.
- Filtros: `components/store/FiltrosTienda.tsx`, formulario GET sin JavaScript (búsqueda + `<details>` con categoría,
  orden y "Aplicar").
- Botón flotante: `components/store/WhatsAppFlotante.tsx`; en mobile es más chico y se oculta en `/checkout` (ajuste del
  2026-12-08).
- No existe `manifest` de aplicación ni íconos de app (no hay `app/manifest.*`, `app/icon.*`, `app/apple-icon.*` ni
  carpeta `public/`).
- Los E2E corren con viewport de escritorio (`playwright.config.ts`, `devices["Desktop Chrome"]`); no hay proyecto mobile.

## Conocimiento aportado por el IA Maker

- La mayoría de los usuarios va a entrar desde mobile; la usabilidad mobile tiene que ser excelente (2026-12-08).
- En mobile el footer "no va": es propio de una web; debe desaparecer o parecerse a una app mobile (2026-12-08).
- El carrito es una lista larga innecesaria en mobile y el botón queda al final de todo (2026-12-08).
- Los filtros y el checkout se ven raros en mobile (2026-12-08).
- Se está investigando en paralelo publicar apps en Play Store / App Store (`libreriablanco-docs/investigaciones/01-apps-mobile.md`).

## Flujo principal

1. El comprador entra desde el celular a cualquier página pública y ve abajo una barra fija de navegación.
2. Navega a la tienda, filtra por categoría deslizando y tocando una categoría, y cambia el orden sin botón "Aplicar".
3. Abre un producto: ve una barra fija abajo con el precio y "Agregar al carrito".
4. Va al carrito desde la barra inferior (con contador): ve líneas compactas y una barra fija con el total y "Finalizar compra".
5. En el checkout completa sus datos y ve fija abajo la barra con el total y "Confirmar pedido" / "Pagar con Mercado Pago".
6. Opcionalmente instala el portal en la pantalla de inicio desde el navegador; al abrirlo se ve con el ícono y sin la
   barra del navegador.

## Requerimientos funcionales

- RF-01: En mobile, barra de navegación inferior fija en todas las páginas públicas con Inicio, Tienda, Carrito, WhatsApp
  y Más; indicación del ítem activo y contador del carrito. El botón flotante de WhatsApp no se muestra en mobile.
- RF-02: En mobile, el footer web no se muestra; su contenido (contacto, horarios, redes, navegación secundaria) queda
  accesible desde la navegación (por ejemplo una sección "Más").
- RF-03: El enlace al "Botón de arrepentimiento" y los datos del comercio que hoy están en el footer siguen siendo
  accesibles en mobile, con la visibilidad que exige la normativa (ver RN-01).
- RF-04: Detalle de producto en mobile: barra fija inferior con precio y "Agregar al carrito", respetando variantes,
  cantidad y disponibilidad que ya existen.
- RF-05: Carrito en mobile: líneas compactas (nombre, variante, cantidad, subtotal y quitar en un espacio reducido) y barra
  fija con total y "Finalizar compra".
- RF-06: Checkout en mobile: barra fija con el total y el botón de confirmar/pagar; los mensajes de error y avisos de
  cambios de precio siguen visibles.
- RF-07: Tienda en mobile: categorías como chips deslizables horizontalmente y orden que se aplica al elegirlo; la URL
  sigue reflejando búsqueda, categoría y orden.
- RF-08: Ninguna barra o botón fijo tapa contenido ni acciones: el contenido deja espacio para las barras fijas.
- RF-09: El portal se puede instalar en la pantalla de inicio (manifest con nombre, colores e íconos de Librería Blanco).

## Reglas de negocio

- RN-01: Botón de arrepentimiento (Resolución SCI 424/2020): el enlace debe estar en un lugar destacado y de fácil acceso.
  No puede quedar solo dentro de un menú secundario en mobile. Ubicación aprobada: final del inicio, carrito y "Más".
- RN-02: "Mobile" es menos de 768 px (incluye tablets en vertical). Desde 768 px el portal no cambia.
- RN-03: El checkout, el carrito y los textos de compra mantienen sus reglas actuales (validaciones, precios, medios de
  pago, compra pausada / no disponible).

## Contratos y datos conocidos

- Rutas públicas actuales sin cambios: `/`, `/tienda`, `/producto/<slug>`, `/carrito`, `/checkout`, `/compra-exitosa`,
  `/contacto`, `/faq`, `/arrepentimiento`.
- Parámetros de `/tienda` sin cambios: `q`, `categoria`, `orden`, `pagina`.
- `data-testid` y nombres accesibles usados por los E2E existentes deben mantenerse o actualizarse junto con los tests.

## Casos borde y manejo de errores

- Configuración no disponible: la barra inferior se muestra con lo fijo de marca (como hoy el encabezado y el footer).
- Sin número de WhatsApp válido: no aparece ningún acceso a WhatsApp.
- Teclado abierto en el checkout: la barra fija no debe tapar el campo en edición.
- Carrito vacío: la barra del carrito no muestra "Finalizar compra".
- Compra pausada / no disponible: la barra del checkout muestra el estado en lugar del botón.
- Página 404: usa la misma estructura mobile.
- Pantallas de 320 px: nada se corta ni requiere scroll horizontal.

## Restricciones técnicas ya decididas

- Ninguna. (Se mantiene el stack actual: Next.js 16, Tailwind 4.)

## Criterios de aceptación

- [ ] CA-01: A 360 y 390 px, todas las páginas públicas muestran la barra inferior fija con el ítem activo marcado y el
  contador del carrito actualizado.
- [ ] CA-02: A 360 px no se muestra el footer web; contacto, horarios, redes y navegación secundaria son accesibles desde
  la navegación.
- [ ] CA-03: En mobile, el enlace "Botón de arrepentimiento" se ve al final del inicio, en el carrito y en "Más" (RN-01).
- [ ] CA-04: En el detalle de producto a 360 px, precio y "Agregar al carrito" son visibles sin hacer scroll, con
  variantes y cantidad funcionando como hoy.
- [ ] CA-05: En el carrito a 360 px con 5 productos, "Finalizar compra" y el total son visibles sin hacer scroll y cada
  línea ocupa como máximo ~90 px de alto.
- [ ] CA-06: En el checkout a 360 px, el total y el botón de confirmar están siempre visibles y no tapan el campo que se
  está editando.
- [ ] CA-07: En la tienda a 360 px, elegir una categoría o un orden actualiza resultados y URL sin botón "Aplicar".
- [ ] CA-08: Ningún elemento fijo tapa botones o contenido al llegar al final de cada página.
- [ ] CA-09: El portal es instalable (manifest válido con nombre, `theme_color` e íconos) y abre en modo standalone.
- [ ] CA-10: A 1280 px las páginas se ven igual que antes de la feature.
- [ ] CA-11: Los E2E existentes siguen pasando y se agrega un proyecto E2E mobile (360 px) que cubre CA-01 a CA-09.
- [ ] CA-12: Áreas táctiles de la navegación y las barras de al menos 44×44 px; campos de formulario con texto de 16 px.

## Fuera de alcance

- Apps nativas o publicación en Play Store / App Store (es la investigación 1).
- Notificaciones push y funcionamiento offline.
- Cambios en el backoffice `/admin`.
- Cambios de reglas de negocio, precios, medios de pago o textos legales.

## Dependencias y recursos

- `resources/` — sin recursos adjuntos.
- Ajustes mobile previos del 2026-12-08 (commits `7a2facb` y `c9ed0bb`) en `docs/registro-cambios.md`.
- Logo actual: SVG "diana roja" en `components/store/Encabezado.tsx`.

## Preguntas pendientes

Ninguna.

## Decisiones aprobadas

- 2026-12-08: el ajuste compacto del carrito se deja para esta feature (no se hace como ajuste previo).
- 2026-12-08: barra inferior con 5 ítems: Inicio · Tienda · Carrito (con contador) · WhatsApp · Más. En mobile no se
  muestra el botón flotante de WhatsApp. Sin número de WhatsApp válido, el ítem WhatsApp no aparece.
- 2026-12-08: "Botón de arrepentimiento" en mobile: enlace visible al final del inicio y en la pantalla del carrito,
  además de dentro de "Más".
- 2026-12-08: la instalación en la pantalla de inicio entra en versión básica (manifest: nombre, colores, íconos, modo
  standalone). Push y offline quedan fuera.
- 2026-12-08: "mobile" = menos de 768 px; desde 768 px sin cambios.
- 2026-12-08: ícono de la app generado a partir del logo actual (diana roja, SVG de `Encabezado.tsx`); se reemplaza
  cuando haya un logo oficial.
- 2026-12-08: aprobada la task como input del Orquestador.
