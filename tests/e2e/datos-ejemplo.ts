/**
 * Contrato de los datos de ejemplo (`supabase/seed.sql`), compartido por los specs.
 * Si cambia el seed, cambia acá.
 */

export const SETTINGS_EJEMPLO = {
  storeName: "Librería Blanco",
  branchName: "Sucursal Murguiondo",
  address: "Av. Murguiondo 1234, Lugano, CABA (ejemplo)",
  phone: "+54 11 5555-0123 (ejemplo)",
  phoneHref: "tel:+541155550123",
  email: "contacto@libreriablanco.example",
  openingHours: "Lunes a viernes de 9 a 18 · Sábados de 9 a 13 (ejemplo)",
  facebookUrl: "https://facebook.example/libreria-blanco-ejemplo",
  instagramUrl: "https://instagram.example/libreria-blanco-ejemplo",
  whatsappNumber: "541155550123",
  heroTitle: "Librería Blanco",
  heroSubtitle: "Sucursal Murguiondo — Todo para el estudio, la oficina y el arte",
  heroButtonText: "Ver productos →",
} as const;

export const BARRA_LARGA = "Retirá gratis por nuestro local · ¿Necesitás envío? Consultanos por WhatsApp";
export const BARRA_CORTA = "Retirá gratis por nuestro local · Envíos por WhatsApp";

export const MENSAJE_CONSULTA_GENERAL = "Hola, quería hacer una consulta.";
export const MENSAJE_LISTA_UTILES = "Hola, quiero mandarles mi lista de útiles para que me la armen.";

export const CATEGORIAS_VISIBLES = [
  { slug: "cuadernos", nombre: "Cuadernos" },
  { slug: "escritura", nombre: "Escritura" },
  { slug: "papeleria", nombre: "Papelería" },
  { slug: "arte", nombre: "Arte" },
  { slug: "mochilas-y-cartucheras", nombre: "Mochilas y Cartucheras" },
  { slug: "agendas", nombre: "Agendas" },
  { slug: "carpetas-y-repuestos", nombre: "Carpetas y Repuestos" },
  { slug: "libros", nombre: "Libros" },
] as const;

/** Productos visibles: 17 reales + 12 de relleno. */
export const TOTAL_VISIBLES = 29;
export const TAMANO_PAGINA = 24;

export const PRODUCTOS = {
  rivadavia: { slug: "cuaderno-rivadavia-a4", nombre: "Cuaderno Rivadavia A4" },
  exito: { slug: "cuaderno-exito-n3", nombre: "Cuaderno Éxito Nº3" },
  ledesmaEspiral: { slug: "cuaderno-ledesma-espiral-a4", nombre: "Cuaderno Ledesma espiral A4" },
  triunfante: { slug: "cuaderno-triunfante-universitario", nombre: "Cuaderno Triunfante universitario" },
  bic: { slug: "lapicera-bic-cristal-x10", nombre: "Lapicera BIC Cristal x10" },
  resaltadores: { slug: "resaltadores-stabilo-x6", nombre: "Resaltadores Stabilo x6" },
  marcadores: { slug: "marcadores-filgo-x10", nombre: "Marcadores Filgo x10" },
  resma: { slug: "resma-ledesma-a4", nombre: "Resma Ledesma A4" },
  sobres: { slug: "sobres-manila-x25", nombre: "Sobres manila x25" },
  acuarelas: { slug: "acuarelas-faber-castell", nombre: "Acuarelas Faber-Castell" },
  lapices: { slug: "lapices-de-colores-faber-castell", nombre: "Lápices de colores Faber-Castell" },
  mochila: { slug: "mochila-escolar-18", nombre: 'Mochila escolar 18"' },
  cartuchera: { slug: "cartuchera-de-lona", nombre: "Cartuchera de lona" },
  agenda: { slug: "agenda-a5", nombre: "Agenda A5" },
  carpeta: { slug: "carpeta-n3", nombre: "Carpeta Nº3" },
  repuesto: { slug: "repuesto-rivadavia-n3", nombre: "Repuesto Rivadavia Nº3" },
  principito: { slug: "el-principito", nombre: "El Principito" },
} as const;

/** Orden "Destacados" (los 4 destacados primero, según su orden). */
export const ORDEN_DESTACADOS = [
  PRODUCTOS.rivadavia.nombre,
  PRODUCTOS.bic.nombre,
  PRODUCTOS.ledesmaEspiral.nombre,
  PRODUCTOS.acuarelas.nombre,
];

/** Orden "Novedades": las 5 novedades de la más nueva a la más vieja. */
export const ORDEN_NOVEDADES = [
  PRODUCTOS.agenda.nombre,
  PRODUCTOS.acuarelas.nombre,
  PRODUCTOS.resaltadores.nombre,
  PRODUCTOS.bic.nombre,
  PRODUCTOS.rivadavia.nombre,
];

/** Bloques del inicio (de la más nueva a la más vieja, 4 como máximo). */
export const BLOQUE_OFERTAS = [PRODUCTOS.bic.nombre, PRODUCTOS.mochila.nombre, PRODUCTOS.resma.nombre, PRODUCTOS.exito.nombre];
export const BLOQUE_NOVEDADES = ORDEN_NOVEDADES.slice(0, 4);

/** Productos que el público no debe ver. */
export const SLUGS_OCULTOS = [
  "producto-no-publicado-ejemplo",
  "producto-inactivo-ejemplo",
  "producto-categoria-inactiva-ejemplo",
] as const;
export const SLUG_CATEGORIA_INACTIVA = "categoria-inactiva-ejemplo";

export const PREGUNTAS_FAQ = [
  "¿Hacen envíos?",
  "¿Qué medios de pago aceptan?",
  "¿Puedo cambiar o devolver un producto?",
  "¿Los precios incluyen IVA?",
  "¿Cómo sé si un producto tiene stock?",
  "¿Emiten factura?",
  "¿Tienen lista de útiles escolares?",
] as const;

/** Rutas públicas de la tienda. */
export const RUTAS_TIENDA = [
  { ruta: "/", menu: "Inicio" },
  { ruta: "/tienda", menu: "Tienda" },
  { ruta: `/producto/${PRODUCTOS.rivadavia.slug}`, menu: "Tienda" },
  { ruta: "/contacto", menu: "Contacto" },
  { ruta: "/faq", menu: "Preguntas frecuentes" },
] as const;

/** Datos de transferencia de ejemplo del seed (`update public.settings`). */
export const TRANSFERENCIA_EJEMPLO = {
  alias: "libreria.blanco.ejemplo",
  cbu: "0000003100012345678901",
  holder: "Librería Blanco S.R.L. (ejemplo)",
  bank: "Banco Ejemplo (ejemplo)",
  instructions: "Indicá tu nombre y el número de pedido en el concepto de la transferencia (ejemplo).",
} as const;

/** Textos por defecto de la migración `carrito_checkout` (RF-09c). */
export const TEXTOS_COMPRA = {
  plantillaComprobante: "Hola, hice el pedido {pedido} por {total}. Te envío el comprobante de la transferencia.",
  plantillaEnvio: "Hola, quisiera consultar si pueden enviar mi compra.",
  textoRetiro: "Retirás en el local una vez confirmada la transferencia. Te avisamos por WhatsApp cuándo podés acercarte.",
  compraNoDisponible: "La compra online no está disponible por el momento. Consultanos por teléfono o email.",
  retiroYEnvio: "Retiro en el local. ¿Necesitás envío? Consultanos por WhatsApp.",
  transferenciaPorWhatsApp: "Te enviamos los datos de transferencia por WhatsApp",
  errorAmigable: "No pudimos completar la operación. Intentá nuevamente.",
} as const;

/** Formato de los pedidos y dominio de los emails de prueba (los helpers limpian por este dominio). */
export const FORMATO_PEDIDO = /^LB-(\d+)$/;
export const DOMINIO_EMAIL_PRUEBA = "e2e.example";

/** Precios vigentes del seed (en pesos) usados por los specs del carrito. */
export const PRECIOS = {
  rivadavia: 8500,
  ledesmaEspiral: 9800,
} as const;

export const ROJO_PRIMARIO = "rgb(220, 40, 40)";
export const VERDE_WHATSAPP = "rgb(37, 211, 102)";

/** Decodifica el parámetro `text` de un enlace de wa.me. */
export function textoDeWhatsApp(href: string | null): string | null {
  if (!href) return null;
  return new URL(href).searchParams.get("text");
}
