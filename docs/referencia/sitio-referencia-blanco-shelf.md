# Sitio de referencia: blanco-shelf.lovable.app

Relevado el 2026-12-02. Es el **look and feel objetivo** de la tienda pública. Es un prototipo: datos de ejemplo, sin pago real
ni facturación. El rubro es **librería escolar y comercial** (útiles, papelería, arte, mochilas); libros es una categoría más.

## Identidad visual
- Color principal **rojo** (botones, precios, badge "OFERTA", franja de beneficios); fondo general blanco/gris muy claro;
  secciones alternadas con fondo rosado muy suave; footer gris oscuro casi negro.
- Logo circular rojo (diana) + "Librería Blanco" en negrita. Tipografía sans geométrica para títulos (estilo Montserrat) y
  sans neutra para texto.
- Tarjetas blancas con borde suave y esquinas redondeadas. Botón flotante verde de WhatsApp abajo a la derecha.

## Encabezado (todas las páginas)
Logo a la izquierda · menú centrado: Inicio · Tienda · Contacto · Preguntas frecuentes (el activo en rojo) · a la derecha
lupa (búsqueda) y carrito con contador rojo.

## Inicio (`/`)
1. **Hero** a todo el ancho: fondo rojo con ilustraciones de útiles (manzana, regla, lápiz, escuadra, libros), título
   "Librería Blanco", subtítulo "Sucursal Murguiondo — Todo para el estudio, la oficina y el arte", botón blanco/rojo
   "Ver productos →".
2. **Franja roja de beneficios** con íconos: Envíos y retiro en local · Transferencia y efectivo · Atención por WhatsApp.
3. **Categorías**: 8 tarjetas con ícono y nombre: Cuadernos, Escritura, Papelería, Arte, Mochilas y Cartucheras, Agendas,
   Carpetas y Repuestos, Libros.
4. **Más vendidos** (con "Ver todo →"), **🔥 Ofertas** y **✨ Novedades**: grillas de 4 tarjetas de producto.

## Tarjeta de producto
Foto grande · badge arriba a la izquierda (OFERTA rojo / NUEVO verde) · marca en mayúsculas gris (RIVADAVIA, BIC…) ·
nombre · precio en rojo y, si hay oferta, precio anterior tachado · botón rojo cuadrado con ícono de carrito.

## Tienda (`/tienda`)
Título "Tienda" · buscador "Buscar productos…" · botón "Filtros" que despliega: categoría ("Todas las categorías") y orden
("Destacados", etc.) · contador "17 productos" · grilla de tarjetas.

## Detalle de producto (`/producto/<slug>`)
"← Volver a la tienda" · foto grande a la izquierda · a la derecha: marca, nombre, precio rojo, descripción, **variantes**
(p. ej. Tipo: Rayado / Cuadriculado / Liso como botones), "✓ En stock (50 disponibles)", selector de cantidad − 1 +,
botón rojo "Agregar al carrito", botón "Consultar por WhatsApp", SKU. Al agregar: aviso (toast) "… agregado al carrito".

## Carrito (`/carrito`)
"Seguir comprando" · líneas con producto, precio, cantidad y subtotal · resumen: Subtotal, Envío "A calcular", Total ·
botón "Finalizar compra".

## Contacto (`/contacto`)
Dirección, teléfono, horarios (L a V 9-18, sáb 9-13), email, mapa (pendiente de integrar) y botón de WhatsApp.

## Preguntas frecuentes (`/faq`)
Acordeón: ¿Hacen envíos? · ¿Qué medios de pago aceptan? · ¿Puedo cambiar o devolver un producto? · ¿Los precios incluyen
IVA? · ¿Cómo sé si un producto tiene stock? · ¿Emiten factura? · ¿Tienen lista de útiles escolares?

## Footer
Librería Blanco · Sucursal Murguiondo · texto corto · Navegación · Contacto (dirección, teléfono, horario) · Seguinos
(Facebook, Instagram) · "© 2026 Librería Blanco — Sucursal Murguiondo. Todos los derechos reservados."

## Administración (`/admin`)
Pantalla de login centrada ("Panel de Administración — Librería Blanco", email y contraseña, botón rojo "Ingresar").
El panel en sí no se relevó.

## Catálogo de ejemplo (17 productos)
Cuadernos Rivadavia, Éxito Nº3, Ledesma espiral A4, Triunfante universitario · Lapicera BIC Cristal x10 · Resaltadores
Stabilo x6 · Marcadores Filgo x10 · Resma Ledesma A4 · Sobres manila x25 · Acuarelas y lápices Faber Castell · Mochila
escolar 18" · Cartuchera de lona · Agenda A5 · Carpeta Nº3 · Repuesto Rivadavia Nº3 · El Principito.

## Tokens exactos (extraídos del CSS publicado del sitio, 2026-12-02)
Tipografías (Google Fonts): **Montserrat** para títulos (`font-family: Montserrat, sans-serif`) y **Open Sans** para el
texto (`body`). Variables en HSL (convención shadcn/ui, se usan como `hsl(var(--primary))`):

| Token | HSL | Uso |
|---|---|---|
| `--background` | `0 0% 99%` | fondo general |
| `--foreground` | `0 0% 12%` | texto |
| `--card` / `--popover` | `0 0% 100%` | tarjetas |
| `--primary` | `0 72% 51%` | rojo principal (botones, precios, franja) |
| `--primary-foreground` | `0 0% 100%` | texto sobre rojo |
| `--secondary` | `0 0% 96%` | fondos secundarios |
| `--muted` / `--muted-foreground` | `0 0% 95%` / `0 0% 45%` | textos grises (marca del producto) |
| `--accent` / `--accent-foreground` | `0 85% 96%` / `0 72% 41%` | rosado suave de secciones / rojo oscuro |
| `--destructive` | `0 84.2% 60.2%` | errores |
| `--border` / `--input` | `0 0% 90%` | bordes |
| `--ring` | `0 72% 51%` | foco |
| `--radius` | `.5rem` | esquinas |
| `--hero-gradient` | `linear-gradient(135deg, hsl(0 72% 51%) 0%, hsl(0 80% 40%) 100%)` | hero |
| `--card-shadow` | `0 2px 12px -2px hsl(0 0% 0% / .08)` | sombra de tarjeta |
| `--card-shadow-hover` | `0 8px 24px -4px hsl(0 0% 0% / .12)` | sombra al pasar el mouse |

El badge "NUEVO" es verde y el botón de WhatsApp verde (#25D366 de WhatsApp); no figuran como variables.
