import { LARGOS_CATALOGO, MENSAJES_VALIDACION_CATALOGO } from "@/lib/content/catalogo-admin";
import { validarImporte, validarIsbn } from "@/lib/validations/catalogo-admin";
import type { ClaveColumnaPlanilla, FilaPlanilla } from "@/types/catalogo-admin";
import { normalizarTexto } from "./busqueda";
import { eliminarCaracteresDeControl, limpiarTextoMultilinea } from "./texto";

/**
 * Columnas, encabezados y lectura de filas de la planilla de productos (CSV). Pura: sin Next ni Supabase.
 * Una celda vacía no cambia el dato (la clave queda ausente); `sin oferta` quita la oferta.
 */

type DefinicionColumna = { clave: ClaveColumnaPlanilla; etiqueta: string; alias: readonly string[]; obligatoria: boolean };

export const COLUMNAS_PLANILLA: readonly DefinicionColumna[] = [
  { clave: "sku", etiqueta: "sku", alias: ["sku"], obligatoria: true },
  { clave: "nombre", etiqueta: "nombre", alias: ["nombre", "producto"], obligatoria: false },
  { clave: "categoria", etiqueta: "categoría", alias: ["categoria"], obligatoria: false },
  { clave: "precio", etiqueta: "precio", alias: ["precio"], obligatoria: false },
  { clave: "oferta", etiqueta: "oferta", alias: ["oferta", "precio de oferta"], obligatoria: false },
  { clave: "costo", etiqueta: "costo", alias: ["costo"], obligatoria: false },
  { clave: "disponible", etiqueta: "disponible", alias: ["disponible"], obligatoria: false },
  { clave: "publicado", etiqueta: "publicado", alias: ["publicado"], obligatoria: false },
  { clave: "destacado", etiqueta: "destacado", alias: ["destacado"], obligatoria: false },
  { clave: "novedad", etiqueta: "novedad", alias: ["novedad"], obligatoria: false },
  { clave: "marca", etiqueta: "marca", alias: ["marca"], obligatoria: false },
  { clave: "descripcion", etiqueta: "descripción", alias: ["descripcion"], obligatoria: false },
  { clave: "isbn", etiqueta: "isbn", alias: ["isbn"], obligatoria: false },
  { clave: "codigoBarras", etiqueta: "código de barras", alias: ["codigo de barras", "codigo barras", "codigobarras"], obligatoria: false },
  { clave: "autor", etiqueta: "autor", alias: ["autor"], obligatoria: false },
  { clave: "editorial", etiqueta: "editorial", alias: ["editorial"], obligatoria: false },
  { clave: "iva", etiqueta: "iva", alias: ["iva", "alicuota", "alicuota iva", "alicuota de iva"], obligatoria: false },
];

/** Minúsculas, sin acentos y con guiones bajos o medios como espacios: "Código_de-barras" -> "codigo de barras". */
export function normalizarEncabezado(texto: string): string {
  return normalizarTexto(eliminarCaracteresDeControl(texto))
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type MapaEncabezados = Map<ClaveColumnaPlanilla, number>;

export type ResultadoEncabezados =
  | { ok: true; indices: MapaEncabezados }
  | { ok: false; desconocidos: string[]; faltantes: string[]; repetidos: string[] };

/** Reconoce los encabezados del archivo. Desconocidos, repetidos y faltantes obligatorios rechazan el archivo. */
export function mapearEncabezados(encabezados: readonly string[]): ResultadoEncabezados {
  const indices: MapaEncabezados = new Map();
  const desconocidos: string[] = [];
  const repetidos: string[] = [];

  encabezados.forEach((crudo, indice) => {
    const normalizado = normalizarEncabezado(crudo);
    const columna = COLUMNAS_PLANILLA.find((candidata) => candidata.alias.includes(normalizado));
    if (!columna) {
      desconocidos.push(crudo.trim().length > 0 ? crudo.trim() : `(columna ${indice + 1} sin nombre)`);
    } else if (indices.has(columna.clave)) {
      repetidos.push(columna.etiqueta);
    } else {
      indices.set(columna.clave, indice);
    }
  });

  const faltantes = COLUMNAS_PLANILLA.filter((columna) => columna.obligatoria && !indices.has(columna.clave)).map((columna) => columna.etiqueta);
  if (desconocidos.length > 0 || repetidos.length > 0 || faltantes.length > 0) return { ok: false, desconocidos, faltantes, repetidos };
  return { ok: true, indices };
}

const VALORES_SI = new Set(["si", "s", "1", "true", "verdadero", "x"]);
const VALORES_NO = new Set(["no", "n", "0", "false", "falso"]);

/** Sí/No como lo escribe una persona. `undefined` si no es ninguno de los dos. */
export function leerSiNo(texto: string): boolean | undefined {
  const normalizado = normalizarTexto(texto).trim();
  if (VALORES_SI.has(normalizado)) return true;
  if (VALORES_NO.has(normalizado)) return false;
  return undefined;
}

/**
 * Alícuota de IVA de una celda: solo los valores exactos `21`, `10,5`, `10.5` y `0`. No usa el lector numérico general
 * porque `10.5` sería ambiguo allí. Cualquier otro valor (`12`, `21%`, texto) es `undefined`.
 */
export function leerAlicuota(texto: string): 21 | 10.5 | 0 | undefined {
  const valor = texto.trim();
  if (valor === "21") return 21;
  if (valor === "10,5" || valor === "10.5") return 10.5;
  if (valor === "0") return 0;
  return undefined;
}

const MENSAJE_SI_NO = "Escribí Sí o No.";
const MENSAJE_IVA = "La alícuota de IVA tiene que ser 21, 10,5 o 0.";

export type LecturaFila = { ok: true; fila: FilaPlanilla } | { ok: false; linea: number; sku: string; motivos: string[] };

/**
 * Lee una fila de datos. `linea` es el número de fila en el archivo (la primera de datos es la 2). Devuelve todos los
 * motivos de error de la fila, en lenguaje simple y sin costos.
 */
export function leerFilaPlanilla(celdas: readonly string[], indices: MapaEncabezados, linea: number): LecturaFila {
  const celda = (clave: ClaveColumnaPlanilla): string => {
    const indice = indices.get(clave);
    return indice === undefined ? "" : (celdas[indice] ?? "");
  };
  const motivos: string[] = [];
  const data: Record<string, unknown> = {};

  const sku = eliminarCaracteresDeControl(celda("sku")).trim();
  if (sku.length === 0) motivos.push("Falta el SKU.");
  else if (sku.length > LARGOS_CATALOGO.sku) motivos.push(`El SKU es demasiado largo (máximo ${LARGOS_CATALOGO.sku} caracteres).`);

  const texto = (clave: ClaveColumnaPlanilla, columna: string, maximo: number, etiqueta: string, multilinea = false) => {
    const limpio = multilinea ? limpiarTextoMultilinea(celda(clave)) : eliminarCaracteresDeControl(celda(clave)).trim();
    if (limpio.length === 0) return;
    if (limpio.length > maximo) motivos.push(`${etiqueta}: es demasiado largo (máximo ${maximo} caracteres).`);
    else data[columna] = limpio;
  };
  texto("nombre", "name", LARGOS_CATALOGO.nombre, "Nombre");
  texto("categoria", "category", LARGOS_CATALOGO.categoria, "Categoría");
  texto("marca", "brand", LARGOS_CATALOGO.marca, "Marca");
  texto("descripcion", "description", LARGOS_CATALOGO.descripcion, "Descripción", true);
  texto("autor", "author", LARGOS_CATALOGO.autor, "Autor");
  texto("editorial", "publisher", LARGOS_CATALOGO.editorial, "Editorial");

  const codigo = eliminarCaracteresDeControl(celda("codigoBarras")).trim();
  if (codigo.length > 0) {
    if (!/^[A-Za-z0-9]{1,32}$/.test(codigo)) motivos.push(`Código de barras: ${MENSAJES_VALIDACION_CATALOGO.codigoBarras}`);
    else data.barcode = codigo;
  }

  const isbnCrudo = celda("isbn");
  if (isbnCrudo.trim().length > 0) {
    const isbn = validarIsbn(isbnCrudo);
    if (!isbn.ok) motivos.push(`ISBN: ${isbn.mensaje}`);
    else data.isbn = isbn.valor;
  }

  const precio = celda("precio").trim();
  if (precio.length > 0) {
    const resultado = validarImporte(precio, "");
    if (!resultado.ok) motivos.push("Precio: escribí un número mayor a 0 (por ejemplo 12500 o 12.500,50).");
    else data.price = resultado.valor;
  }
  const oferta = celda("oferta").trim();
  if (oferta.length > 0) {
    if (normalizarTexto(oferta) === "sin oferta") data.promo_price = null;
    else {
      const resultado = validarImporte(oferta, "");
      if (!resultado.ok) motivos.push("Oferta: escribí un número mayor a 0 o 'sin oferta'.");
      else data.promo_price = resultado.valor;
    }
  }
  const costo = celda("costo").trim();
  if (costo.length > 0) {
    const resultado = validarImporte(costo, "");
    if (!resultado.ok) motivos.push("Costo: escribí un número mayor a 0.");
    else data.cost = resultado.valor;
  }
  if (typeof data.price === "number" && typeof data.promo_price === "number" && data.promo_price >= data.price) {
    motivos.push(`Oferta: ${MENSAJES_VALIDACION_CATALOGO.oferta}`);
  }

  for (const [clave, columna, etiqueta] of [
    ["disponible", "is_available", "Disponible"],
    ["publicado", "is_published", "Publicado"],
    ["destacado", "is_featured", "Destacado"],
    ["novedad", "is_new", "Novedad"],
  ] as const) {
    const bruto = celda(clave).trim();
    if (bruto.length === 0) continue;
    const valor = leerSiNo(bruto);
    if (valor === undefined) motivos.push(`${etiqueta}: ${MENSAJE_SI_NO}`);
    else data[columna] = valor;
  }

  const iva = celda("iva").trim();
  if (iva.length > 0) {
    const alicuota = leerAlicuota(iva);
    if (alicuota === undefined) motivos.push(`IVA: ${MENSAJE_IVA}`);
    else data.vat_rate = alicuota;
  }

  if (motivos.length > 0) return { ok: false, linea, sku, motivos };
  return { ok: true, fila: { linea, sku, data } };
}
