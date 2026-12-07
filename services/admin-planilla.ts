import { mensajeErrorAdmin, MENSAJE_ERROR_GENERICO } from "@/lib/content/admin";
import {
  ADVERTENCIA_PRECIO_BAJO_COSTO,
  ETIQUETAS_CAMPOS_PLANILLA,
  LIMITE_BYTES_PLANILLA,
  LIMITE_FILAS_PLANILLA,
  mensajeEncabezados,
  MOTIVOS_PLANILLA,
  TAMANO_LOTE_PLANILLA,
  TEXTOS_PLANILLA,
} from "@/lib/content/catalogo-admin";
import { claveNormalizada } from "@/lib/validations/catalogo-admin";
import type { ContextoAdmin, LlamadaRpc } from "@/types/admin";
import type {
  CambioPlanilla,
  ErrorFilaPlanilla,
  FilaPlanilla,
  FilaPlanillaPrevia,
  ResultadoAplicarPlanilla,
  ResultadoPrevisualizar,
  VistaPreviaPlanilla,
} from "@/types/catalogo-admin";
import { leerCsv } from "@/utils/csv";
import { leerFilaPlanilla, mapearEncabezados } from "@/utils/planilla";

/**
 * Carga masiva de productos por planilla CSV, pura y con dependencias inyectadas. Sin estado en el servidor: la vista previa
 * y la aplicación leen el archivo y recalculan todo (la aplicación nunca confía en lo que mostró la vista previa). La base
 * vuelve a validar cada fila (permisos, reglas, duplicados) dentro de su propia subtransacción.
 */

/** Producto ya guardado, con los nombres de columna de las funciones SQL (para detectar diferencias). */
export type ProductoExistentePlanilla = {
  sku: string;
  name: string;
  /** Nombre de la categoría. */
  category: string;
  price: number;
  promo_price: number | null;
  /** `undefined` si no se pidieron costos (la persona no tiene Precios -> Ver). */
  cost: number | null | undefined;
  is_available: boolean;
  is_published: boolean;
  is_featured: boolean;
  is_new: boolean;
  brand: string | null;
  description: string | null;
  isbn: string | null;
  barcode: string | null;
  author: string | null;
  publisher: string | null;
  vat_rate: number;
};

export type DependenciasPlanilla = {
  rpc: LlamadaRpc;
  /** Nombres de las categorías activas. */
  nombresCategoriasActivas: () => Promise<string[]>;
  /** Productos existentes cuyo SKU (sin distinguir mayúsculas ni espacios) está en la lista. `cost` solo si `conCostos`. */
  productosPorSku: (skus: string[], conCostos: boolean) => Promise<ProductoExistentePlanilla[]>;
  nuevoId: () => string;
  registrarError: (contexto: string, error: unknown) => void;
};

export type ArchivoPlanilla = { bytes: Uint8Array };

type FilaValida = { fila: FilaPlanilla; esAlta: boolean; cambios: CambioPlanilla[]; nombre: string; advertencias: string[] };

type Analisis =
  | { tipo: "archivo"; mensaje: string }
  | { tipo: "listo"; validas: FilaValida[]; errores: ErrorFilaPlanilla[]; sinCambios: number; totalFilas: number };

const FORMATO_NUMERO = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });

function formatear(valor: unknown): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  if (typeof valor === "boolean") return valor ? "Sí" : "No";
  if (typeof valor === "number") return FORMATO_NUMERO.format(valor);
  return String(valor);
}

function esNumero(valor: unknown): valor is number {
  return typeof valor === "number";
}

function iguales(clave: string, nuevo: unknown, actual: unknown): boolean {
  if (clave === "price" || clave === "promo_price" || clave === "cost" || clave === "vat_rate") {
    if (nuevo === null || actual === null || actual === undefined) return nuevo === null && (actual === null || actual === undefined);
    return Number(nuevo) === Number(actual);
  }
  if (typeof nuevo === "boolean") return nuevo === actual;
  if (clave === "category") return claveNormalizada(String(nuevo ?? "")) === claveNormalizada(String(actual ?? ""));
  return String(nuevo ?? "").trim() === String(actual ?? "").trim();
}

function tieneClave(data: Record<string, unknown>, clave: string): boolean {
  return Object.prototype.hasOwnProperty.call(data, clave);
}

/** Decodifica el archivo, valida encabezados y calcula, fila por fila, altas, actualizaciones y errores (sin escribir). */
async function analizar(actor: ContextoAdmin, archivo: ArchivoPlanilla, deps: DependenciasPlanilla): Promise<Analisis> {
  if (archivo.bytes.length === 0) return { tipo: "archivo", mensaje: TEXTOS_PLANILLA.archivoVacio };
  if (archivo.bytes.length > LIMITE_BYTES_PLANILLA) return { tipo: "archivo", mensaje: TEXTOS_PLANILLA.demasiadoGrande };

  let texto: string;
  try {
    texto = new TextDecoder("utf-8", { fatal: true }).decode(archivo.bytes);
  } catch {
    return { tipo: "archivo", mensaje: TEXTOS_PLANILLA.codificacion };
  }

  const lectura = leerCsv(texto);
  if (!lectura.ok) {
    if (lectura.motivo === "vacio") return { tipo: "archivo", mensaje: TEXTOS_PLANILLA.archivoVacio };
    if (lectura.motivo === "comillas") return { tipo: "archivo", mensaje: TEXTOS_PLANILLA.comillas };
    return { tipo: "archivo", mensaje: TEXTOS_PLANILLA.sinSeparador };
  }

  const [encabezados, ...datos] = lectura.filas;
  const mapa = mapearEncabezados(encabezados ?? []);
  if (!mapa.ok) return { tipo: "archivo", mensaje: mensajeEncabezados(mapa.desconocidos, mapa.faltantes, mapa.repetidos) };
  if (datos.length === 0) return { tipo: "archivo", mensaje: TEXTOS_PLANILLA.sinFilas };
  if (datos.length > LIMITE_FILAS_PLANILLA) return { tipo: "archivo", mensaje: TEXTOS_PLANILLA.demasiadasFilas };

  const conCostos = actor.permisos.has("PRICES:VIEW");
  const lecturas = datos.map((celdas, indice) => leerFilaPlanilla(celdas, mapa.indices, indice + 2));

  // SKU repetido: todas las repeticiones son error.
  const repeticiones = new Map<string, number>();
  for (const item of lecturas) {
    const sku = item.ok ? item.fila.sku : item.sku;
    if (sku) repeticiones.set(claveNormalizada(sku), (repeticiones.get(claveNormalizada(sku)) ?? 0) + 1);
  }

  const skus = lecturas.flatMap((item) => (item.ok ? [item.fila.sku] : []));
  const existentes = new Map<string, ProductoExistentePlanilla>();
  for (const producto of skus.length > 0 ? await deps.productosPorSku(skus, conCostos) : []) {
    existentes.set(claveNormalizada(producto.sku), producto);
  }
  const categorias = new Set((await deps.nombresCategoriasActivas()).map(claveNormalizada));

  const errores: ErrorFilaPlanilla[] = [];
  const validas: FilaValida[] = [];
  let sinCambios = 0;

  for (const item of lecturas) {
    if (!item.ok) {
      errores.push({ linea: item.linea, sku: item.sku, motivo: item.motivos.join(" ") });
      continue;
    }
    const { fila } = item;
    const motivos: string[] = [];
    if ((repeticiones.get(claveNormalizada(fila.sku)) ?? 0) > 1) {
      errores.push({ linea: fila.linea, sku: fila.sku, motivo: MOTIVOS_PLANILLA.skuRepetido });
      continue;
    }
    const data = fila.data;
    const actual = existentes.get(claveNormalizada(fila.sku));
    const esAlta = actual === undefined;

    if (esAlta) {
      if (!actor.permisos.has("PRODUCTS:CREATE") || !actor.permisos.has("PRICES:CREATE")) motivos.push(MOTIVOS_PLANILLA.sinPermisoAlta);
      if (typeof data.name !== "string" || data.name === "") motivos.push(MOTIVOS_PLANILLA.faltaNombre);
      if (typeof data.category !== "string" || data.category === "") motivos.push(MOTIVOS_PLANILLA.faltaCategoria);
      if (!esNumero(data.price)) motivos.push(MOTIVOS_PLANILLA.faltaPrecio);
    } else {
      if (!actor.permisos.has("PRODUCTS:EDIT")) motivos.push(MOTIVOS_PLANILLA.sinPermisoEdicion);
      const precioDistinto = tieneClave(data, "price") && !iguales("price", data.price, actual.price);
      const ofertaDistinta = tieneClave(data, "promo_price") && !iguales("promo_price", data.promo_price, actual.promo_price);
      if ((precioDistinto || ofertaDistinta || tieneClave(data, "cost")) && !actor.permisos.has("PRICES:EDIT")) {
        motivos.push(MOTIVOS_PLANILLA.sinPermisoPrecios);
      }
    }
    if (tieneClave(data, "category") && typeof data.category === "string" && !categorias.has(claveNormalizada(data.category))) {
      motivos.push(MOTIVOS_PLANILLA.categoriaInexistente);
    }

    // Oferta menor al precio: solo si la fila cambia el precio o la oferta.
    const precioNuevo = tieneClave(data, "price") ? data.price : actual?.price;
    const ofertaNueva = tieneClave(data, "promo_price") ? data.promo_price : (actual?.promo_price ?? null);
    const cambiaPrecio = esAlta ? tieneClave(data, "price") : tieneClave(data, "price") && !iguales("price", data.price, actual?.price);
    const cambiaOferta = esAlta ? tieneClave(data, "promo_price") : tieneClave(data, "promo_price") && !iguales("promo_price", data.promo_price, actual?.promo_price);
    if ((cambiaPrecio || cambiaOferta) && esNumero(precioNuevo) && esNumero(ofertaNueva) && ofertaNueva >= precioNuevo) {
      motivos.push(MOTIVOS_PLANILLA.ofertaMayor);
    }

    if (motivos.length > 0) {
      errores.push({ linea: fila.linea, sku: fila.sku, motivo: motivos.join(" ") });
      continue;
    }

    const advertencias: string[] = [];
    const costoNuevo = tieneClave(data, "cost") ? data.cost : actual?.cost;
    const precioEfectivo = esNumero(ofertaNueva) ? ofertaNueva : precioNuevo;
    if (esNumero(costoNuevo) && esNumero(precioEfectivo) && precioEfectivo < costoNuevo) advertencias.push(ADVERTENCIA_PRECIO_BAJO_COSTO);

    const cambios: CambioPlanilla[] = [];
    if (actual) {
      for (const [clave, valor] of Object.entries(data)) {
        if (clave === "sku") continue;
        const guardado = (actual as Record<string, unknown>)[clave];
        if (iguales(clave, valor, guardado)) continue;
        cambios.push({
          campo: ETIQUETAS_CAMPOS_PLANILLA[clave] ?? clave,
          antes: clave === "cost" && guardado === undefined ? "—" : clave === "promo_price" && guardado === null ? "sin oferta" : formatear(guardado),
          despues: clave === "promo_price" && valor === null ? "sin oferta" : formatear(valor),
        });
      }
      if (cambios.length === 0) {
        sinCambios += 1;
        continue;
      }
    }
    const nombre = typeof data.name === "string" && data.name !== "" ? data.name : (actual?.name ?? "");
    validas.push({ fila, esAlta, cambios, nombre, advertencias });
  }

  return { tipo: "listo", validas, errores, sinCambios, totalFilas: datos.length };
}

function aPrevia(valida: FilaValida): FilaPlanillaPrevia {
  return { linea: valida.fila.linea, sku: valida.fila.sku, nombre: valida.nombre, cambios: valida.cambios, advertencias: valida.advertencias };
}

/** Vista previa: altas, actualizaciones con sus cambios, errores por fila y advertencias. No escribe nada. */
export async function previsualizarPlanilla(actor: ContextoAdmin, archivo: ArchivoPlanilla, deps: DependenciasPlanilla): Promise<ResultadoPrevisualizar> {
  try {
    if (!actor.permisos.has("PRODUCTS:CREATE") && !actor.permisos.has("PRODUCTS:EDIT")) return { tipo: "error", mensaje: TEXTOS_PLANILLA.sinPermiso };
    const analisis = await analizar(actor, archivo, deps);
    if (analisis.tipo === "archivo") return analisis;
    const previa: VistaPreviaPlanilla = {
      altas: analisis.validas.filter((valida) => valida.esAlta).map(aPrevia),
      actualizaciones: analisis.validas.filter((valida) => !valida.esAlta).map(aPrevia),
      sinCambios: analisis.sinCambios,
      errores: analisis.errores,
    };
    return { tipo: "previa", previa, totalFilas: analisis.totalFilas };
  } catch (falla) {
    deps.registrarError("admin.planilla.previsualizar", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}

type FilaDeLote = { line: number; sku: string; data: Record<string, unknown> };

function esFilaError(valor: unknown): valor is { line: number; code: string } {
  return typeof valor === "object" && valor !== null && "line" in valor && "code" in valor;
}

/** Aplica las filas válidas en lotes de 50 (cada fila en su subtransacción en la base). Recalcula todo desde el archivo. */
export async function aplicarPlanilla(actor: ContextoAdmin, archivo: ArchivoPlanilla, deps: DependenciasPlanilla): Promise<ResultadoAplicarPlanilla> {
  try {
    if (!actor.permisos.has("PRODUCTS:CREATE") && !actor.permisos.has("PRODUCTS:EDIT")) return { tipo: "error", mensaje: TEXTOS_PLANILLA.sinPermiso };
    const analisis = await analizar(actor, archivo, deps);
    if (analisis.tipo === "archivo") return analisis;

    const idCarga = deps.nuevoId();
    const errores: ErrorFilaPlanilla[] = [...analisis.errores];
    const porLinea = new Map(analisis.validas.map((valida) => [valida.fila.linea, valida]));
    let altas = 0;
    let actualizaciones = 0;

    for (let inicio = 0; inicio < analisis.validas.length; inicio += TAMANO_LOTE_PLANILLA) {
      const lote = analisis.validas.slice(inicio, inicio + TAMANO_LOTE_PLANILLA);
      const filas: FilaDeLote[] = lote.map((valida) => ({ line: valida.fila.linea, sku: valida.fila.sku, data: valida.fila.data }));
      const respuesta = await deps.rpc("admin_catalog_import_apply", {
        p_actor: actor.perfil.id,
        p_import_id: idCarga,
        p_rows: filas,
        p_confirm_loss: true,
      });
      if (!respuesta.ok) {
        const motivo = mensajeErrorAdmin(respuesta.codigo);
        for (const valida of lote) errores.push({ linea: valida.fila.linea, sku: valida.fila.sku, motivo });
        continue;
      }
      const resultado = respuesta.data;
      if (typeof resultado !== "object" || resultado === null) {
        deps.registrarError("admin.planilla.aplicar", "respuesta inesperada de la base");
        for (const valida of lote) errores.push({ linea: valida.fila.linea, sku: valida.fila.sku, motivo: MOTIVOS_PLANILLA.noAplicada });
        continue;
      }
      const datos = resultado as { created?: unknown; updated?: unknown; errors?: unknown };
      altas += typeof datos.created === "number" ? datos.created : 0;
      actualizaciones += typeof datos.updated === "number" ? datos.updated : 0;
      for (const fallo of Array.isArray(datos.errors) ? datos.errors : []) {
        if (!esFilaError(fallo)) continue;
        const valida = porLinea.get(Number(fallo.line));
        errores.push({
          linea: Number(fallo.line),
          sku: valida?.fila.sku ?? "",
          motivo: fallo.code === "desconocido" ? MOTIVOS_PLANILLA.noAplicada : mensajeErrorAdmin(fallo.code),
        });
      }
    }

    errores.sort((a, b) => a.linea - b.linea);
    return { tipo: "aplicada", altas, actualizaciones, errores };
  } catch (falla) {
    deps.registrarError("admin.planilla.aplicar", falla);
    return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
  }
}
