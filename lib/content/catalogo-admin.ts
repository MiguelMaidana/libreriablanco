import type { AlicuotaIva, EstadoFiltroProductos } from "@/types/catalogo-admin";
import type { CodigoErrorCatalogo } from "@/types/admin";

/** Textos fijos del catálogo del panel (español rioplatense, lenguaje cotidiano). */

// --- Límites -------------------------------------------------------------------------------------------------------------

export const MAXIMO_FOTOS = 5;
export const BYTES_MAXIMOS_FOTO = 5 * 1024 * 1024;
export const TIPOS_FOTO_PERMITIDOS = ["image/jpeg", "image/png", "image/webp"] as const;

export const LIMITE_FILAS_PLANILLA = 500;
export const LIMITE_BYTES_PLANILLA = 512 * 1024;
export const TAMANO_LOTE_PLANILLA = 50;

export const LARGOS_CATALOGO = {
  nombre: 200,
  descripcion: 2000,
  marca: 80,
  sku: 60,
  codigoBarras: 32,
  autor: 120,
  editorial: 120,
  categoria: 60,
  emoji: 16,
  atributo: 60,
  valorVariante: 60,
  textoAlternativo: 160,
} as const;

export const MAXIMO_VARIANTES = 50;

// --- Mensajes de éxito ---------------------------------------------------------------------------------------------------

export const MENSAJE_PRODUCTO_GUARDADO = "Producto guardado.";
export const MENSAJE_PRODUCTO_CREADO = "Producto guardado.";
export const MENSAJE_PRECIOS_GUARDADOS = "Precios guardados.";
export const MENSAJE_PRODUCTO_DESHABILITADO = "Producto deshabilitado. Ya no se ve en la tienda.";
export const MENSAJE_PRODUCTO_REHABILITADO = "Producto rehabilitado.";
export const MENSAJE_PRODUCTO_ELIMINADO = "Producto eliminado.";
export const MENSAJE_CATEGORIA_GUARDADA = "Categoría guardada.";
export const MENSAJE_CATEGORIA_DESHABILITADA = "Categoría deshabilitada.";
export const MENSAJE_CATEGORIA_REHABILITADA = "Categoría rehabilitada.";
export const MENSAJE_CATEGORIA_ELIMINADA = "Categoría eliminada.";
export const MENSAJE_CATEGORIA_MOVIDA = "Listo, cambiamos el orden.";

// --- Estados vacíos -------------------------------------------------------------------------------------------------------

export const MENSAJE_SIN_PRODUCTOS = "Todavía no cargaste productos. Agregá el primero para empezar a armar tu tienda.";
export const MENSAJE_SIN_RESULTADOS = "No encontramos productos con esa búsqueda o esos filtros.";
export const MENSAJE_SIN_CATEGORIAS = "Todavía no creaste categorías. Agregá la primera para poder cargar productos.";

// --- Avisos ---------------------------------------------------------------------------------------------------------------

/** RF-10: salir de un formulario con cambios sin guardar. */
export const MENSAJE_SALIDA_SIN_GUARDAR = "Tenés cambios sin guardar. Si salís, se pierden. ¿Querés salir igual?";

/** D-17: publicar o rehabilitar un producto cuya categoría está deshabilitada. */
export const AVISO_CATEGORIA_DESHABILITADA = "No se verá en la tienda hasta rehabilitar la categoría.";

export function textoAvisoPerdida(perdida: number): string {
  return `⚠ El precio de venta es menor al costo. Vas a perder ${formatearImporte(perdida)} por unidad. ¿Querés guardar igualmente?`;
}

export function textoAvisoDeshabilitarCategoria(productos: number): string {
  if (productos === 0) return "Esta categoría no tiene productos. ¿Confirmás que querés deshabilitarla?";
  const plural = productos === 1 ? "1 producto dejará" : `${productos} productos dejarán`;
  return `${plural} de verse en la tienda. ¿Confirmás que querés deshabilitarla?`;
}

function formatearImporte(valor: number): string {
  return `$${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(valor)}`;
}

// --- Alícuota de IVA (D-18) -----------------------------------------------------------------------------------------------

export const ALICUOTA_POR_DEFECTO: AlicuotaIva = 21;

export const ALICUOTAS_IVA: ReadonlyArray<{ valor: AlicuotaIva; etiqueta: string }> = [
  { valor: 21, etiqueta: "21 %" },
  { valor: 10.5, etiqueta: "10,5 %" },
  { valor: 0, etiqueta: "Exento (0 %)" },
];

export function etiquetaAlicuota(valor: number): string {
  return ALICUOTAS_IVA.find((alicuota) => alicuota.valor === valor)?.etiqueta ?? `${valor} %`;
}

// --- Filtros de la lista ---------------------------------------------------------------------------------------------------

export const FILTROS_PRODUCTOS: ReadonlyArray<{ valor: EstadoFiltroProductos; etiqueta: string }> = [
  { valor: "todos", etiqueta: "Todos" },
  { valor: "publicados", etiqueta: "Publicados" },
  { valor: "no-publicados", etiqueta: "No publicados" },
  { valor: "no-disponibles", etiqueta: "No disponibles" },
  { valor: "destacados", etiqueta: "Destacados" },
  { valor: "deshabilitados", etiqueta: "Deshabilitados" },
];

// --- Planilla --------------------------------------------------------------------------------------------------------------

/** Encabezados de la plantilla, en el orden en que se descargan. */
export const ENCABEZADOS_PLANTILLA = [
  "sku",
  "nombre",
  "categoría",
  "precio",
  "oferta",
  "costo",
  "disponible",
  "publicado",
  "destacado",
  "novedad",
  "marca",
  "descripción",
  "isbn",
  "código de barras",
  "autor",
  "editorial",
  "iva",
] as const;

/** Fila de ejemplo de la plantilla (la alícuota va en 21). */
export const FILA_EJEMPLO_PLANTILLA: readonly string[] = [
  "EJEMPLO-001",
  "Producto de ejemplo",
  "Nombre de una categoría existente",
  "1500",
  "",
  "1000",
  "Sí",
  "No",
  "No",
  "No",
  "Marca ejemplo",
  "Descripción de ejemplo",
  "",
  "",
  "",
  "",
  "21",
];

export const NOMBRE_ARCHIVO_PLANTILLA = "plantilla-productos.csv";

export const TEXTOS_PLANILLA = {
  limites: `Hasta ${LIMITE_FILAS_PLANILLA} filas y ${Math.round(LIMITE_BYTES_PLANILLA / 1024)} KB por archivo. Se aceptan archivos CSV con separador ; o , y codificación UTF-8.`,
  sinArchivo: "Elegí un archivo CSV para continuar.",
  archivoVacio: "El archivo está vacío. Descargá la plantilla, completala y volvé a subirla.",
  sinSeparador: "No pudimos reconocer el formato del archivo. Guardalo como CSV separado por punto y coma (;) o por comas (,).",
  comillas: "El archivo tiene comillas sin cerrar. Revisalo y volvé a subirlo.",
  codificacion: "El archivo no está guardado en UTF-8. Guardalo como CSV (UTF-8) y volvé a subirlo.",
  demasiadoGrande: `El archivo supera los ${Math.round(LIMITE_BYTES_PLANILLA / 1024)} KB. Dividilo en partes más chicas.`,
  demasiadasFilas: `El archivo tiene más de ${LIMITE_FILAS_PLANILLA} filas. Dividilo en partes más chicas.`,
  sinFilas: "El archivo tiene encabezados pero ninguna fila de productos.",
  sinPermiso: "No tenés permiso para cargar productos por planilla.",
} as const;

/** Motivos de error por fila de la planilla (lenguaje simple, sin costos). */
export const MOTIVOS_PLANILLA = {
  skuRepetido: "El SKU aparece más de una vez en el archivo. Dejá una sola fila por producto.",
  faltaNombre: "Para un producto nuevo falta el nombre.",
  faltaCategoria: "Para un producto nuevo falta la categoría.",
  faltaPrecio: "Para un producto nuevo falta el precio.",
  categoriaInexistente: "La categoría no existe o está deshabilitada.",
  ofertaMayor: "La oferta tiene que ser menor al precio.",
  sinPermisoAlta: "No tenés permiso para crear productos.",
  sinPermisoEdicion: "No tenés permiso para editar productos.",
  sinPermisoPrecios: "No tenés permiso para cambiar precios ni costos.",
  noAplicada: "No pudimos guardar esta fila.",
} as const;

export const ADVERTENCIA_PRECIO_BAJO_COSTO = "El precio de venta queda por debajo del costo.";

/** Etiquetas de los campos que se muestran en la vista previa de la planilla. */
export const ETIQUETAS_CAMPOS_PLANILLA: Readonly<Record<string, string>> = {
  name: "Nombre",
  category: "Categoría",
  price: "Precio",
  promo_price: "Oferta",
  cost: "Costo",
  is_available: "Disponible",
  is_published: "Publicado",
  is_featured: "Destacado",
  is_new: "Novedad",
  brand: "Marca",
  description: "Descripción",
  isbn: "ISBN",
  barcode: "Código de barras",
  author: "Autor",
  publisher: "Editorial",
  vat_rate: "IVA",
};

export function mensajeEncabezados(desconocidos: readonly string[], faltantes: readonly string[], repetidos: readonly string[]): string {
  const partes: string[] = [];
  if (faltantes.length > 0) partes.push(`Falta la columna obligatoria: ${faltantes.join(", ")}.`);
  if (desconocidos.length > 0) partes.push(`Hay columnas que no conocemos: ${desconocidos.join(", ")}.`);
  if (repetidos.length > 0) partes.push(`Hay columnas repetidas: ${repetidos.join(", ")}.`);
  return `${partes.join(" ")} Descargá la plantilla para ver los encabezados correctos.`;
}

// --- Validación (campos del formulario) ----------------------------------------------------------------------------------

export const MENSAJES_VALIDACION_CATALOGO = {
  nombre: "Completá el nombre del producto.",
  categoria: "Elegí una categoría.",
  precio: "Ingresá el precio de venta. Tiene que ser mayor a 0.",
  oferta: "El precio de oferta tiene que ser mayor a 0 y menor al precio.",
  costo: "El costo tiene que ser mayor a 0.",
  alicuota: "Elegí una alícuota de IVA válida: 21 %, 10,5 % o exento.",
  isbn: "El ISBN tiene que tener 10 caracteres o 13 dígitos.",
  codigoBarras: "El código de barras solo puede tener letras y números, hasta 32.",
  prioridad: "La prioridad es un número entero entre 1 y 9999.",
  atributo: "Indicá cómo se llama la variante (por ejemplo, Tipo o Color).",
  valorVariante: "Completá cada valor de variante.",
  varianteRepetida: "Los valores de las variantes no se pueden repetir.",
  demasiadasVariantes: `Podés cargar hasta ${MAXIMO_VARIANTES} variantes.`,
  fotoTipo: "Esa foto no se puede usar: tiene que ser JPG, PNG o WebP.",
  fotoPeso: "Esa foto pesa más de 5 MB. Elegí una más liviana.",
  fotoCantidad: `Cada producto puede tener hasta ${MAXIMO_FOTOS} fotos.`,
  fotoRuta: "Una de las fotos no es válida. Quitala y subila de nuevo.",
  textoLargo: (maximo: number) => `Es demasiado largo (máximo ${maximo} caracteres).`,
  categoriaNombre: "Completá el nombre de la categoría.",
} as const;

// --- Mensajes de error por código ----------------------------------------------------------------------------------------

export const MENSAJES_ERROR_CATALOGO: Record<CodigoErrorCatalogo, string> = {
  catalogo_datos_invalidos: "Hay datos que no son válidos. Revisalos e intentá nuevamente.",
  catalogo_precio_invalido: MENSAJES_VALIDACION_CATALOGO.precio,
  catalogo_oferta_invalida: MENSAJES_VALIDACION_CATALOGO.oferta,
  catalogo_precio_menor_oferta: "El precio no puede quedar por debajo de la oferta guardada. Cambiá primero la oferta.",
  catalogo_costo_invalido: MENSAJES_VALIDACION_CATALOGO.costo,
  catalogo_precio_bajo_costo: "El precio de venta es menor al costo.",
  catalogo_sku_duplicado: "Ya existe un producto con ese SKU",
  catalogo_categoria_duplicada: "Ya existe una categoría con ese nombre",
  catalogo_producto_con_pedidos: "Este producto tiene ventas registradas. Podés ocultarlo de la tienda, pero no eliminar su historial.",
  catalogo_categoria_con_productos:
    "Esta categoría tiene productos. Primero movelos a otra categoría o deshabilitá la categoría.",
  catalogo_categoria_inactiva: "Elegí una categoría activa: la que tenía este producto está deshabilitada.",
  catalogo_tiene_variantes: "Este producto tiene variantes: elegí cuáles están disponibles desde la edición.",
  catalogo_variante_repetida: MENSAJES_VALIDACION_CATALOGO.varianteRepetida,
  catalogo_isbn_invalido: MENSAJES_VALIDACION_CATALOGO.isbn,
  catalogo_iva_invalido: MENSAJES_VALIDACION_CATALOGO.alicuota,
  catalogo_foto_invalida: "Ese archivo no es una imagen válida. Subí una foto JPG, PNG o WebP.",
  catalogo_foto_modificada: "La foto cambió después de subirla. Quitala y subila de nuevo.",
  catalogo_demasiadas_fotos: MENSAJES_VALIDACION_CATALOGO.fotoCantidad,
  catalogo_demasiadas_subidas: "Tenés muchas fotos pendientes de guardar. Guardá el producto o quitá alguna antes de subir más.",
  catalogo_foto_no_subida: "No encontramos la foto que subiste. Subila de nuevo.",
  catalogo_planilla_invalida: "La planilla no es válida. Revisala e intentá nuevamente.",
};

/** Campo del formulario al que corresponde un error de código (para mostrarlo junto al campo). */
export const CAMPO_DE_ERROR_CATALOGO: Partial<Record<CodigoErrorCatalogo, string>> = {
  catalogo_precio_invalido: "precio",
  catalogo_oferta_invalida: "oferta",
  catalogo_precio_menor_oferta: "precio",
  catalogo_costo_invalido: "costo",
  catalogo_sku_duplicado: "sku",
  catalogo_categoria_duplicada: "nombre",
  catalogo_categoria_inactiva: "categoriaId",
  catalogo_variante_repetida: "variantes",
  catalogo_isbn_invalido: "isbn",
  catalogo_iva_invalido: "alicuota",
  catalogo_foto_invalida: "fotos",
  catalogo_foto_modificada: "fotos",
  catalogo_demasiadas_fotos: "fotos",
  catalogo_demasiadas_subidas: "fotos",
  catalogo_foto_no_subida: "fotos",
};
