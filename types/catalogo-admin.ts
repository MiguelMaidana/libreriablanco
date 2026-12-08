/** Tipos del catálogo del panel (productos, fotos, variantes, categorías y planilla). Sin dependencias de Next ni de Supabase. */

/** Alícuotas de IVA admitidas (D-18): 21, 10,5 y 0 (exento). Solo se guarda el dato. */
export type AlicuotaIva = 21 | 10.5 | 0;

export type EstadoFiltroProductos = "todos" | "publicados" | "no-publicados" | "no-disponibles" | "destacados" | "deshabilitados";

export type FiltrosProductos = {
  q: string;
  /** Slug de la categoría o `null` para todas. */
  categoria: string | null;
  estado: EstadoFiltroProductos;
  pagina: number;
};

/** Una fila de la lista de productos. Nunca incluye el costo. */
export type FilaProducto = {
  id: string;
  nombre: string;
  marca: string | null;
  sku: string | null;
  categoriaId: string;
  categoriaNombre: string;
  categoriaActiva: boolean;
  precio: number;
  oferta: number | null;
  rutaImagen: string | null;
  publicado: boolean;
  activo: boolean;
  /** Disponibilidad efectiva: con variantes, disponible si alguna lo está. */
  disponible: boolean;
  destacado: boolean;
  novedad: boolean;
  tieneVariantes: boolean;
};

export type ListaProductosAdmin = {
  filas: FilaProducto[];
  total: number;
  pagina: number;
};

export type VarianteAdmin = {
  /** Nulo en una variante nueva (todavía sin guardar). */
  id: string | null;
  valor: string;
  disponible: boolean;
};

export type FotoAdmin = {
  path: string;
  alt: string;
};

export type CampoHistorial = "PRICE" | "PROMO_PRICE" | "COST";

export type EntradaHistorial = {
  id: number;
  fecha: string;
  persona: string;
  campo: CampoHistorial;
  antes: number | null;
  despues: number | null;
};

/** Producto completo para el formulario de edición. `costo` es `undefined` si la persona no tiene Precios -> Ver. */
export type ProductoAdmin = {
  id: string;
  slug: string;
  nombre: string;
  categoriaId: string;
  descripcion: string;
  marca: string;
  sku: string;
  isbn: string;
  codigoBarras: string;
  autor: string;
  editorial: string;
  precio: number;
  oferta: number | null;
  costo: number | null | undefined;
  alicuota: AlicuotaIva;
  publicado: boolean;
  activo: boolean;
  disponible: boolean;
  destacado: boolean;
  prioridad: number | null;
  novedad: boolean;
  atributo: string;
  variantes: VarianteAdmin[];
  fotos: FotoAdmin[];
};

export type CategoriaAdmin = {
  id: string;
  slug: string;
  nombre: string;
  icono: string | null;
  orden: number;
  activa: boolean;
  productos: number;
  /** Solo se informa en el detalle: productos publicados y activos que hoy se ven en la tienda. */
  productosVisibles?: number;
};

export type OpcionCategoria = { id: string; nombre: string; activa: boolean };

/** Lo que el servicio de productos manda a las funciones SQL (claves por presencia: ausente = no cambia). */
export type DatosProductoSql = {
  data: Record<string, unknown>;
  atributo: string | null;
  variantes: { id?: string; value: string; is_available: boolean }[] | null;
  fotos: { path: string; alt: string | null }[] | null;
};

// --- Planilla ----------------------------------------------------------------------------------------------------------

export type ClaveColumnaPlanilla =
  | "sku"
  | "nombre"
  | "categoria"
  | "precio"
  | "oferta"
  | "costo"
  | "disponible"
  | "publicado"
  | "destacado"
  | "novedad"
  | "marca"
  | "descripcion"
  | "isbn"
  | "codigoBarras"
  | "autor"
  | "editorial"
  | "iva";

/** Una fila de la planilla ya leída: `data` usa los nombres de las funciones SQL (ausente = celda vacía = no cambia). */
export type FilaPlanilla = {
  linea: number;
  sku: string;
  data: Record<string, unknown>;
};

export type ErrorFilaPlanilla = { linea: number; sku: string; motivo: string };

export type CambioPlanilla = { campo: string; antes: string; despues: string };

export type FilaPlanillaPrevia = {
  linea: number;
  sku: string;
  nombre: string;
  /** Cambios de una actualización (vacío en una alta). */
  cambios: CambioPlanilla[];
  advertencias: string[];
};

export type VistaPreviaPlanilla = {
  altas: FilaPlanillaPrevia[];
  actualizaciones: FilaPlanillaPrevia[];
  /** Filas válidas cuyos valores ya coinciden con lo guardado: no se aplican. */
  sinCambios: number;
  errores: ErrorFilaPlanilla[];
};

export type ResultadoPrevisualizar =
  | { tipo: "previa"; previa: VistaPreviaPlanilla; totalFilas: number }
  | { tipo: "archivo"; mensaje: string }
  | { tipo: "error"; mensaje: string };

export type ResultadoAplicarPlanilla =
  | { tipo: "aplicada"; altas: number; actualizaciones: number; errores: ErrorFilaPlanilla[] }
  | { tipo: "archivo"; mensaje: string }
  | { tipo: "error"; mensaje: string };
