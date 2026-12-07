import {
  BYTES_MAXIMOS_FOTO,
  LARGOS_CATALOGO,
  MAXIMO_FOTOS,
  MAXIMO_VARIANTES,
  MENSAJES_VALIDACION_CATALOGO,
} from "@/lib/content/catalogo-admin";
import { MENSAJES_VALIDACION } from "@/lib/content/compra";
import type { AlicuotaIva, DatosProductoSql } from "@/types/catalogo-admin";
import { extensionDeMime, type TipoImagen } from "@/utils/firmas-imagen";
import { parsearNumeroEs } from "@/utils/numeros-es";
import { eliminarCaracteresDeControl, esUuid, limpiarTextoMultilinea } from "@/utils/texto";
import { esObjeto, validarUuid, type Validacion } from "./campos";
import type { ResultadoValidacion } from "./admin";

/**
 * Validación del catálogo del panel. Mismo esquema en el navegador (UX) y en el servidor (seguridad). Reciben `unknown`,
 * nunca lanzan y devuelven `{ ok: true, datos }` o `{ ok: false, errores }` (mapa campo -> mensaje). Las funciones SQL
 * vuelven a validar todo: acá se evita un viaje a la base y se muestra el error junto al campo.
 *
 * Presencia de clave = intención: una clave ausente no cambia el dato; presente y vacía lo quita (oferta, costo, textos
 * opcionales). Los permisos de precio (y la comparación con el valor guardado) los decide la base.
 */

const MAXIMO_IMPORTE = 99_999_999.99;
const PATRON_ISBN = /^([0-9]{9}[0-9X]|[0-9]{13})$/;
const PATRON_CODIGO_BARRAS = /^[A-Za-z0-9]{1,32}$/;
const PATRON_RUTA_FOTO = /^productos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export const ALICUOTAS_VALIDAS: readonly AlicuotaIva[] = [21, 10.5, 0];

function error<T>(errores: Record<string, string>): ResultadoValidacion<T> {
  return { ok: false, errores };
}

function tiene(entrada: Record<string, unknown>, clave: string): boolean {
  return Object.prototype.hasOwnProperty.call(entrada, clave) && entrada[clave] !== undefined;
}

// --- Primitivas ------------------------------------------------------------------------------------------------------------

/** Importe de dinero (precio, oferta o costo): mayor a 0, con hasta 2 decimales y razonable. Acepta números y texto de Excel. */
export function validarImporte(valor: unknown, mensaje: string): Validacion<number> {
  const numero = parsearNumeroEs(valor);
  if (!numero.ok) return { ok: false, mensaje };
  const n = numero.valor;
  if (n <= 0 || n > MAXIMO_IMPORTE || Math.round(n * 100) / 100 !== n) return { ok: false, mensaje };
  return { ok: true, valor: n };
}

/** Importe opcional: vacío o ausente da `null`. */
function validarImporteOpcional(valor: unknown, mensaje: string): Validacion<number | null> {
  if (valor === null || valor === undefined || (typeof valor === "string" && valor.trim() === "")) return { ok: true, valor: null };
  return validarImporte(valor, mensaje);
}

/** Alícuota de IVA: solo 21, 10,5 o 0 (acepta número o texto con punto o coma decimal). */
export function validarAlicuota(valor: unknown): Validacion<AlicuotaIva> {
  let numero: number | null = null;
  if (typeof valor === "number") numero = valor;
  else if (typeof valor === "string") {
    const texto = valor.trim().replace(",", ".");
    if (/^\d+(\.\d+)?$/.test(texto)) numero = Number(texto);
  }
  const encontrada = ALICUOTAS_VALIDAS.find((alicuota) => alicuota === numero);
  if (encontrada === undefined) return { ok: false, mensaje: MENSAJES_VALIDACION_CATALOGO.alicuota };
  return { ok: true, valor: encontrada };
}

/** SKU normalizado: sin caracteres de control y recortado. Vacío da `null`. La unicidad la resuelve la base (`lower(btrim)`). */
export function normalizarSku(valor: string): string | null {
  const limpio = eliminarCaracteresDeControl(valor).trim();
  return limpio.length === 0 ? null : limpio;
}

/** Clave de comparación de un SKU o de un valor de variante: sin espacios en los extremos y sin distinguir mayúsculas. */
export function claveNormalizada(valor: string): string {
  return valor.trim().toLowerCase();
}

/** ISBN guardado: sin guiones ni espacios, 10 caracteres (X final permitida) o 13 dígitos. Vacío da `null`. */
export function validarIsbn(valor: unknown): Validacion<string | null> {
  if (valor === null || valor === undefined) return { ok: true, valor: null };
  if (typeof valor !== "string") return { ok: false, mensaje: MENSAJES_VALIDACION_CATALOGO.isbn };
  const limpio = eliminarCaracteresDeControl(valor).replace(/[\s-]/g, "").toUpperCase();
  if (limpio.length === 0) return { ok: true, valor: null };
  if (!PATRON_ISBN.test(limpio)) return { ok: false, mensaje: MENSAJES_VALIDACION_CATALOGO.isbn };
  return { ok: true, valor: limpio };
}

function validarTextoCatalogo(valor: unknown, maximo: number, opciones: { multilinea?: boolean; obligatorio?: string } = {}): Validacion<string | null> {
  if (valor === undefined || valor === null) {
    return opciones.obligatorio ? { ok: false, mensaje: opciones.obligatorio } : { ok: true, valor: null };
  }
  if (typeof valor !== "string") return { ok: false, mensaje: MENSAJES_VALIDACION.formularioInvalido };
  const limpio = opciones.multilinea ? limpiarTextoMultilinea(valor) : eliminarCaracteresDeControl(valor).trim();
  if (limpio.length === 0) return opciones.obligatorio ? { ok: false, mensaje: opciones.obligatorio } : { ok: true, valor: null };
  if (limpio.length > maximo) return { ok: false, mensaje: MENSAJES_VALIDACION_CATALOGO.textoLargo(maximo) };
  return { ok: true, valor: limpio };
}

/** Forma de la ruta de una foto subida: `productos/<uuid>.<jpg|png|webp>`, sin `..`, barras extra ni mayúsculas. */
export function validarRutaFoto(valor: unknown): Validacion<string> {
  if (typeof valor !== "string" || !PATRON_RUTA_FOTO.test(valor)) return { ok: false, mensaje: MENSAJES_VALIDACION_CATALOGO.fotoRuta };
  return { ok: true, valor };
}

/**
 * Ruta de una foto al guardar el producto: la forma estricta vale para las subidas nuevas (la base lo exige); una foto ya
 * asociada puede venir de datos anteriores, así que acá solo se descarta lo que no puede ser una ruta del bucket.
 */
function validarRutaFotoGuardada(valor: unknown): Validacion<string> {
  if (
    typeof valor !== "string" ||
    valor.length === 0 ||
    valor.length > 300 ||
    valor.startsWith("/") ||
    valor.includes("..") ||
    valor.includes("\\") ||
    eliminarCaracteresDeControl(valor) !== valor
  ) {
    return { ok: false, mensaje: MENSAJES_VALIDACION_CATALOGO.fotoRuta };
  }
  return { ok: true, valor };
}

export type MetadatosFoto = { tipo: unknown; tamano: unknown };

/** Tipo (JPG, PNG o WebP), tamaño (hasta 5 MB) y cantidad (hasta 5 por producto) de una foto antes de pedir la subida. */
export function validarMetadatosFoto(metadatos: MetadatosFoto, cantidadActual: number): Validacion<TipoImagen> {
  const extension = extensionDeMime(metadatos.tipo);
  if (extension === null) return { ok: false, mensaje: MENSAJES_VALIDACION_CATALOGO.fotoTipo };
  const tamano = metadatos.tamano;
  if (typeof tamano !== "number" || !Number.isFinite(tamano) || tamano <= 0) return { ok: false, mensaje: MENSAJES_VALIDACION_CATALOGO.fotoTipo };
  if (tamano > BYTES_MAXIMOS_FOTO) return { ok: false, mensaje: MENSAJES_VALIDACION_CATALOGO.fotoPeso };
  if (cantidadActual >= MAXIMO_FOTOS) return { ok: false, mensaje: MENSAJES_VALIDACION_CATALOGO.fotoCantidad };
  return { ok: true, valor: extension };
}

// --- Producto --------------------------------------------------------------------------------------------------------------

export type DatosProducto = { sql: DatosProductoSql; confirmarPerdida: boolean };

type OpcionesProducto = { modo: "crear" | "editar" };

function validarVariantes(entrada: Record<string, unknown>, errores: Record<string, string>): Pick<DatosProductoSql, "atributo" | "variantes"> {
  if (!tiene(entrada, "variantes")) return { atributo: null, variantes: null };
  const lista = entrada.variantes;
  if (!Array.isArray(lista)) {
    errores.variantes = MENSAJES_VALIDACION.formularioInvalido;
    return { atributo: null, variantes: null };
  }
  if (lista.length === 0) return { atributo: null, variantes: [] };
  if (lista.length > MAXIMO_VARIANTES) {
    errores.variantes = MENSAJES_VALIDACION_CATALOGO.demasiadasVariantes;
    return { atributo: null, variantes: null };
  }

  const atributo = validarTextoCatalogo(entrada.atributo, LARGOS_CATALOGO.atributo, { obligatorio: MENSAJES_VALIDACION_CATALOGO.atributo });
  if (!atributo.ok) errores.atributo = atributo.mensaje;

  const variantes: { id?: string; value: string; is_available: boolean }[] = [];
  const vistos = new Set<string>();
  for (const elemento of lista) {
    if (!esObjeto(elemento)) {
      errores.variantes = MENSAJES_VALIDACION.formularioInvalido;
      continue;
    }
    const valor = validarTextoCatalogo(elemento.valor, LARGOS_CATALOGO.valorVariante, { obligatorio: MENSAJES_VALIDACION_CATALOGO.valorVariante });
    if (!valor.ok || valor.valor === null) {
      errores.variantes = valor.ok ? MENSAJES_VALIDACION_CATALOGO.valorVariante : valor.mensaje;
      continue;
    }
    const clave = claveNormalizada(valor.valor);
    if (vistos.has(clave)) {
      errores.variantes = MENSAJES_VALIDACION_CATALOGO.varianteRepetida;
      continue;
    }
    vistos.add(clave);
    const variante: { id?: string; value: string; is_available: boolean } = {
      value: valor.valor,
      is_available: elemento.disponible !== false,
    };
    if (elemento.id !== undefined && elemento.id !== null) {
      if (!esUuid(elemento.id)) errores.variantes = MENSAJES_VALIDACION.formularioInvalido;
      else variante.id = elemento.id.toLowerCase();
    }
    variantes.push(variante);
  }
  return { atributo: atributo.ok ? atributo.valor : null, variantes };
}

function validarFotos(entrada: Record<string, unknown>, errores: Record<string, string>): DatosProductoSql["fotos"] {
  if (!tiene(entrada, "fotos")) return null;
  const lista = entrada.fotos;
  if (!Array.isArray(lista)) {
    errores.fotos = MENSAJES_VALIDACION.formularioInvalido;
    return null;
  }
  if (lista.length > MAXIMO_FOTOS) {
    errores.fotos = MENSAJES_VALIDACION_CATALOGO.fotoCantidad;
    return null;
  }
  const fotos: { path: string; alt: string | null }[] = [];
  const rutas = new Set<string>();
  for (const elemento of lista) {
    if (!esObjeto(elemento)) {
      errores.fotos = MENSAJES_VALIDACION_CATALOGO.fotoRuta;
      continue;
    }
    const ruta = validarRutaFotoGuardada(elemento.path);
    const alt = validarTextoCatalogo(elemento.alt, LARGOS_CATALOGO.textoAlternativo);
    if (!ruta.ok || rutas.has(ruta.valor)) {
      errores.fotos = MENSAJES_VALIDACION_CATALOGO.fotoRuta;
      continue;
    }
    if (!alt.ok) {
      errores.fotos = alt.mensaje;
      continue;
    }
    rutas.add(ruta.valor);
    fotos.push({ path: ruta.valor, alt: alt.valor });
  }
  return fotos;
}

/**
 * Producto del formulario (alta o edición). En el alta el nombre, la categoría y el precio son obligatorios; en la edición
 * solo se validan las claves presentes. El resultado usa los nombres de las funciones SQL.
 */
export function validarProducto(entrada: unknown, opciones: OpcionesProducto): ResultadoValidacion<DatosProducto> {
  if (!esObjeto(entrada)) return error({ general: MENSAJES_VALIDACION.formularioInvalido });
  const crear = opciones.modo === "crear";
  const errores: Record<string, string> = {};
  const data: Record<string, unknown> = {};

  const texto = (clave: string, columna: string, maximo: number, extra: { multilinea?: boolean; obligatorio?: string } = {}) => {
    if (!crear && !tiene(entrada, clave)) return;
    if (crear && !tiene(entrada, clave) && !extra.obligatorio) return;
    const resultado = validarTextoCatalogo(entrada[clave], maximo, extra);
    if (!resultado.ok) errores[clave] = resultado.mensaje;
    else data[columna] = resultado.valor;
  };

  texto("nombre", "name", LARGOS_CATALOGO.nombre, { obligatorio: MENSAJES_VALIDACION_CATALOGO.nombre });
  texto("descripcion", "description", LARGOS_CATALOGO.descripcion, { multilinea: true });
  texto("marca", "brand", LARGOS_CATALOGO.marca);
  texto("autor", "author", LARGOS_CATALOGO.autor);
  texto("editorial", "publisher", LARGOS_CATALOGO.editorial);

  if (tiene(entrada, "sku")) {
    const sku = validarTextoCatalogo(entrada.sku, LARGOS_CATALOGO.sku);
    if (!sku.ok) errores.sku = sku.mensaje;
    else data.sku = sku.valor;
  }
  if (tiene(entrada, "isbn")) {
    const isbn = validarIsbn(entrada.isbn);
    if (!isbn.ok) errores.isbn = isbn.mensaje;
    else data.isbn = isbn.valor;
  }
  if (tiene(entrada, "codigoBarras")) {
    const codigo = validarTextoCatalogo(entrada.codigoBarras, LARGOS_CATALOGO.codigoBarras);
    if (!codigo.ok) errores.codigoBarras = codigo.mensaje;
    else if (codigo.valor !== null && !PATRON_CODIGO_BARRAS.test(codigo.valor)) errores.codigoBarras = MENSAJES_VALIDACION_CATALOGO.codigoBarras;
    else data.barcode = codigo.valor;
  }

  if (crear || tiene(entrada, "categoriaId")) {
    const categoria = validarUuid(entrada.categoriaId);
    if (!categoria.ok) errores.categoriaId = MENSAJES_VALIDACION_CATALOGO.categoria;
    else data.category_id = categoria.valor;
  }

  let precio: number | null = null;
  if (crear || tiene(entrada, "precio")) {
    const resultado = validarImporte(entrada.precio, MENSAJES_VALIDACION_CATALOGO.precio);
    if (!resultado.ok) errores.precio = resultado.mensaje;
    else {
      precio = resultado.valor;
      data.price = precio;
    }
  }
  if (tiene(entrada, "oferta")) {
    const oferta = validarImporteOpcional(entrada.oferta, MENSAJES_VALIDACION_CATALOGO.oferta);
    if (!oferta.ok) errores.oferta = oferta.mensaje;
    else {
      if (oferta.valor !== null && precio !== null && oferta.valor >= precio) errores.oferta = MENSAJES_VALIDACION_CATALOGO.oferta;
      else data.promo_price = oferta.valor;
    }
  }
  if (tiene(entrada, "costo")) {
    const costo = validarImporteOpcional(entrada.costo, MENSAJES_VALIDACION_CATALOGO.costo);
    if (!costo.ok) errores.costo = costo.mensaje;
    else data.cost = costo.valor;
  }
  if (tiene(entrada, "alicuota")) {
    const alicuota = validarAlicuota(entrada.alicuota);
    if (!alicuota.ok) errores.alicuota = alicuota.mensaje;
    else data.vat_rate = alicuota.valor;
  }

  for (const [clave, columna] of [
    ["publicado", "is_published"],
    ["disponible", "is_available"],
    ["destacado", "is_featured"],
    ["novedad", "is_new"],
  ] as const) {
    if (!tiene(entrada, clave)) continue;
    if (typeof entrada[clave] !== "boolean") errores[clave] = MENSAJES_VALIDACION.formularioInvalido;
    else data[columna] = entrada[clave];
  }
  if (tiene(entrada, "prioridad")) {
    const bruta = entrada.prioridad;
    if (bruta === null || (typeof bruta === "string" && bruta.trim() === "")) data.featured_order = null;
    else {
      const numero = typeof bruta === "number" ? bruta : typeof bruta === "string" && /^\d+$/.test(bruta.trim()) ? Number(bruta.trim()) : NaN;
      if (!Number.isInteger(numero) || numero < 1 || numero > 9999) errores.prioridad = MENSAJES_VALIDACION_CATALOGO.prioridad;
      else data.featured_order = numero;
    }
  }

  const { atributo, variantes } = validarVariantes(entrada, errores);
  const fotos = validarFotos(entrada, errores);

  if (Object.keys(errores).length > 0) return error(errores);
  return { ok: true, datos: { sql: { data, atributo, variantes, fotos }, confirmarPerdida: entrada.confirmarPerdida === true } };
}

/** Precio y oferta del diálogo de la lista: ambos se envían (oferta vacía = sin oferta) y la oferta es menor al precio. */
export function validarPrecios(entrada: unknown): ResultadoValidacion<{ precio: number; oferta: number | null; confirmarPerdida: boolean }> {
  if (!esObjeto(entrada)) return error({ general: MENSAJES_VALIDACION.formularioInvalido });
  const errores: Record<string, string> = {};
  const precio = validarImporte(entrada.precio, MENSAJES_VALIDACION_CATALOGO.precio);
  if (!precio.ok) errores.precio = precio.mensaje;
  const oferta = validarImporteOpcional(entrada.oferta, MENSAJES_VALIDACION_CATALOGO.oferta);
  if (!oferta.ok) errores.oferta = oferta.mensaje;
  else if (precio.ok && oferta.valor !== null && oferta.valor >= precio.valor) errores.oferta = MENSAJES_VALIDACION_CATALOGO.oferta;
  if (!precio.ok || !oferta.ok || errores.oferta) return error(errores);
  return { ok: true, datos: { precio: precio.valor, oferta: oferta.valor, confirmarPerdida: entrada.confirmarPerdida === true } };
}

// --- Categoría -------------------------------------------------------------------------------------------------------------

export type DatosCategoria = { nombre: string; icono: string | null };

export function validarCategoria(entrada: unknown): ResultadoValidacion<DatosCategoria> {
  if (!esObjeto(entrada)) return error({ general: MENSAJES_VALIDACION.formularioInvalido });
  const errores: Record<string, string> = {};
  const nombre = validarTextoCatalogo(entrada.nombre, LARGOS_CATALOGO.categoria, { obligatorio: MENSAJES_VALIDACION_CATALOGO.categoriaNombre });
  if (!nombre.ok) errores.nombre = nombre.mensaje;
  const icono = validarTextoCatalogo(entrada.icono, LARGOS_CATALOGO.emoji);
  if (!icono.ok) errores.icono = icono.mensaje;
  if (!nombre.ok || nombre.valor === null || !icono.ok) return error(errores);
  return { ok: true, datos: { nombre: nombre.valor, icono: icono.valor } };
}

export function validarDireccionMovimiento(valor: unknown): Validacion<"UP" | "DOWN"> {
  if (valor === "UP" || valor === "DOWN") return { ok: true, valor };
  return { ok: false, mensaje: MENSAJES_VALIDACION.formularioInvalido };
}
