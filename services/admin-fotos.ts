import { MENSAJE_ERROR_GENERICO, mensajeErrorAdmin } from "@/lib/content/admin";
import { validarMetadatosFoto, validarRutaFoto } from "@/lib/validations/catalogo-admin";
import { esObjeto, validarUuid } from "@/lib/validations/campos";
import type { CodigoErrorAdmin, ContextoAdmin, LlamadaRpc } from "@/types/admin";
import { detectarTipoImagen, normalizarEtag, normalizarTamano } from "@/utils/firmas-imagen";

/**
 * Fotos de producto: reserva de subida, confirmación de contenido, descarte y limpieza. Puro, con dependencias inyectadas.
 *
 * El archivo nunca pasa por el servidor de Next: el navegador sube directo con una URL firmada. El path que llega del
 * navegador es dato no confiable: se valida su forma, la base resuelve la reserva PENDING del mismo actor y devuelve el path
 * canónico, y solo con ese path se lee o se borra en Storage.
 */

export type LecturaCabecera =
  | { ok: true; bytes: Uint8Array; etag: string | null; tamano: number | null }
  | { ok: false; noExiste: boolean };

export type DependenciasFotos = {
  rpc: LlamadaRpc;
  /** Emite el token de subida firmado (`upsert: false`) para un path que generó la base. */
  firmarSubida: (path: string) => Promise<{ ok: true; token: string } | { ok: false }>;
  /** Lee solo los primeros bytes del objeto (con `Range`) y su etag y tamaño total. Recibe únicamente un path canónico. */
  leerCabecera: (path: string) => Promise<LecturaCabecera>;
  /** Borra objetos del bucket. Lanza si falla. Recibe únicamente paths que salieron de la base. */
  borrarObjetos: (paths: string[]) => Promise<void>;
  /** Paths de la cola de borrado (`status = DELETE`), tal como están en la tabla de reservas. */
  pendientesDeBorrado: () => Promise<string[]>;
  registrarError: (contexto: string, error: unknown) => void;
};

const BYTES_DE_CABECERA = 16;

/** Tamaño total del objeto, desde `Content-Range` (`bytes 0-15/1234`) o, si el servidor ignoró el `Range`, `Content-Length`. */
function tamanoTotal(respuesta: Response): number | null {
  const rango = respuesta.headers.get("content-range");
  if (rango) {
    const coincidencia = /\/(\d+)$/.exec(rango.trim());
    return coincidencia ? Number(coincidencia[1]) : null;
  }
  if (respuesta.status === 200) {
    const largo = respuesta.headers.get("content-length");
    return largo !== null && /^\d+$/.test(largo) ? Number(largo) : null;
  }
  return null;
}

/**
 * Lee SOLO los primeros 16 bytes de un objeto por HTTP (`Range: bytes=0-15`). Si el servidor responde 200 sin respetar el
 * `Range`, corta el flujo a los 16 bytes. Devuelve también el etag y el tamaño total. La URL se arma siempre con un path
 * canónico (el que devolvió la base); acá no se decide qué leer.
 */
export async function leerCabeceraPorHttp(url: string, buscar: typeof fetch = fetch, tiempoMaximoMs = 10_000): Promise<LecturaCabecera> {
  const respuesta = await buscar(url, {
    headers: { Range: `bytes=0-${BYTES_DE_CABECERA - 1}` },
    cache: "no-store",
    signal: AbortSignal.timeout(tiempoMaximoMs),
  });
  try {
    if (respuesta.status === 404 || respuesta.status === 400) return { ok: false, noExiste: true };
    if ((respuesta.status !== 200 && respuesta.status !== 206) || !respuesta.body) return { ok: false, noExiste: false };

    const lector = respuesta.body.getReader();
    const bytes = new Uint8Array(BYTES_DE_CABECERA);
    let leidos = 0;
    while (leidos < BYTES_DE_CABECERA) {
      const { done, value } = await lector.read();
      if (done) break;
      const trozo = value.subarray(0, BYTES_DE_CABECERA - leidos);
      bytes.set(trozo, leidos);
      leidos += trozo.length;
    }
    await lector.cancel();
    return { ok: true, bytes: bytes.slice(0, leidos), etag: respuesta.headers.get("etag"), tamano: tamanoTotal(respuesta) };
  } finally {
    await respuesta.body?.cancel().catch(() => undefined);
  }
}

export type ResultadoSubida =
  | { tipo: "ok"; path: string; token: string }
  | { tipo: "error"; mensaje: string; codigo?: CodigoErrorAdmin };

export type ResultadoFoto = { tipo: "ok" } | { tipo: "error"; mensaje: string; codigo?: CodigoErrorAdmin };

function error(codigo: CodigoErrorAdmin): { tipo: "error"; mensaje: string; codigo: CodigoErrorAdmin } {
  return { tipo: "error", mensaje: mensajeErrorAdmin(codigo), codigo };
}

function errorGenerico(): { tipo: "error"; mensaje: string } {
  return { tipo: "error", mensaje: MENSAJE_ERROR_GENERICO };
}

function puedeSubir(actor: ContextoAdmin): boolean {
  return actor.permisos.has("PRODUCTS:CREATE") || actor.permisos.has("PRODUCTS:EDIT");
}

function extensionDe(path: string): string {
  return path.slice(path.lastIndexOf(".") + 1);
}

/**
 * Paso 1: valida tipo, tamaño y cantidad, pide la reserva y la URL firmada. `entrada`: `{ tipo, tamano, cantidadActual,
 * sesion, productoId? }` (todo `unknown`).
 */
export async function solicitarSubida(actor: ContextoAdmin, entrada: unknown, deps: DependenciasFotos): Promise<ResultadoSubida> {
  try {
    if (!puedeSubir(actor)) return error("admin_sin_permiso");
    if (!esObjeto(entrada)) return error("catalogo_datos_invalidos");
    const cantidad = typeof entrada.cantidadActual === "number" && Number.isInteger(entrada.cantidadActual) && entrada.cantidadActual >= 0 ? entrada.cantidadActual : null;
    const sesion = validarUuid(entrada.sesion);
    if (cantidad === null || !sesion.ok) return error("catalogo_datos_invalidos");
    let productoId: string | null = null;
    if (entrada.productoId !== undefined && entrada.productoId !== null) {
      const producto = validarUuid(entrada.productoId);
      if (!producto.ok) return error("catalogo_datos_invalidos");
      productoId = producto.valor;
    }
    const metadatos = validarMetadatosFoto({ tipo: entrada.tipo, tamano: entrada.tamano }, cantidad);
    if (!metadatos.ok) return { tipo: "error", mensaje: metadatos.mensaje };

    const reserva = await deps.rpc("admin_catalog_issue_upload", {
      p_actor: actor.perfil.id,
      p_session: sesion.valor,
      p_product_id: productoId,
      p_ext: metadatos.valor,
    });
    if (!reserva.ok) return error(reserva.codigo === "desconocido" ? "catalogo_datos_invalidos" : reserva.codigo);
    const path = validarRutaFoto(reserva.data);
    if (!path.ok) {
      deps.registrarError("admin.fotos.reserva", "la base devolvió un path con forma inválida");
      return errorGenerico();
    }
    const firmada = await deps.firmarSubida(path.valor);
    if (!firmada.ok) {
      // La reserva queda PENDING sin objeto: la limpieza la retira a las 3 horas.
      return errorGenerico();
    }
    return { tipo: "ok", path: path.valor, token: firmada.token };
  } catch (falla) {
    deps.registrarError("admin.fotos.solicitar", falla);
    return errorGenerico();
  }
}

/** Resuelve en la base la reserva del actor. Con un path inválido, ajeno o inexistente no se llama a Storage. */
async function resolver(actor: ContextoAdmin, ruta: unknown, deps: DependenciasFotos): Promise<{ ok: true; path: string } | { ok: false; resultado: ResultadoFoto }> {
  if (!puedeSubir(actor)) return { ok: false, resultado: error("admin_sin_permiso") };
  const forma = validarRutaFoto(ruta);
  if (!forma.ok) return { ok: false, resultado: error("catalogo_foto_invalida") };
  const respuesta = await deps.rpc("admin_catalog_resolve_upload", { p_actor: actor.perfil.id, p_path: forma.valor });
  if (!respuesta.ok) return { ok: false, resultado: error(respuesta.codigo === "desconocido" ? "admin_no_encontrado" : respuesta.codigo) };
  const canonico = validarRutaFoto(respuesta.data);
  if (!canonico.ok) {
    deps.registrarError("admin.fotos.resolver", "la base devolvió un path con forma inválida");
    return { ok: false, resultado: errorGenerico() };
  }
  return { ok: true, path: canonico.valor };
}

/** Borra el objeto propio y pasa la reserva a la cola de borrado; una falla de Storage queda para la próxima limpieza. */
async function descartarObjeto(actor: ContextoAdmin, path: string, deps: DependenciasFotos): Promise<void> {
  const descarte = await deps.rpc("admin_catalog_discard_upload", { p_actor: actor.perfil.id, p_path: path });
  if (!descarte.ok) {
    deps.registrarError("admin.fotos.descartar-reserva", `código ${descarte.codigo}`);
    return;
  }
  try {
    await deps.borrarObjetos([path]);
    await deps.rpc("admin_catalog_purge_uploads", { p_paths: [path] });
  } catch (falla) {
    deps.registrarError("admin.fotos.borrar-objeto", falla);
  }
}

/**
 * Paso 2: verifica el contenido real (primeros 16 bytes). Si no es JPEG, PNG o WebP, o no coincide con la extensión de la
 * reserva, borra el archivo propio y rechaza. Si coincide, informa a la base el etag y el tamaño observados.
 */
export async function confirmarSubida(actor: ContextoAdmin, ruta: unknown, deps: DependenciasFotos): Promise<ResultadoFoto> {
  try {
    const resolucion = await resolver(actor, ruta, deps);
    if (!resolucion.ok) return resolucion.resultado;
    const path = resolucion.path;

    const lectura = await deps.leerCabecera(path);
    if (!lectura.ok) return lectura.noExiste ? error("catalogo_foto_no_subida") : errorGenerico();

    const tipo = detectarTipoImagen(lectura.bytes);
    if (tipo === null || tipo !== extensionDe(path)) {
      await descartarObjeto(actor, path, deps);
      return error("catalogo_foto_invalida");
    }

    const etag = normalizarEtag(lectura.etag);
    const tamano = normalizarTamano(lectura.tamano);
    if (etag === "" || tamano === null) return error("catalogo_foto_modificada");

    const confirmacion = await deps.rpc("admin_catalog_confirm_upload", {
      p_actor: actor.perfil.id,
      p_path: path,
      p_etag: etag,
      p_size: tamano,
    });
    if (!confirmacion.ok) return error(confirmacion.codigo === "desconocido" ? "catalogo_foto_modificada" : confirmacion.codigo);
    return { tipo: "ok" };
  } catch (falla) {
    deps.registrarError("admin.fotos.confirmar", falla);
    return errorGenerico();
  }
}

/** Descarta una subida propia no guardada (Cancelar o quitar una foto recién subida). */
export async function descartarSubida(actor: ContextoAdmin, ruta: unknown, deps: DependenciasFotos): Promise<ResultadoFoto> {
  try {
    const resolucion = await resolver(actor, ruta, deps);
    if (!resolucion.ok) return resolucion.resultado;
    await descartarObjeto(actor, resolucion.path, deps);
    return { tipo: "ok" };
  } catch (falla) {
    deps.registrarError("admin.fotos.descartar", falla);
    return errorGenerico();
  }
}

/**
 * Limpieza oportunista: pasa a la cola las reservas vencidas, borra en Storage lo que está en la cola y borra esas filas.
 * Nunca lanza: si Storage falla, las filas quedan para la próxima limpieza.
 */
export async function limpiarFotos(deps: DependenciasFotos): Promise<number> {
  try {
    const barrido = await deps.rpc("admin_catalog_sweep_uploads", {});
    if (!barrido.ok) deps.registrarError("admin.fotos.barrer", `código ${barrido.codigo}`);
    // La tabla de reservas solo admite paths con la forma estricta (CHECK), pero igual se revalida antes de borrar.
    const paths = (await deps.pendientesDeBorrado()).filter((path) => validarRutaFoto(path).ok);
    if (paths.length === 0) return 0;
    await deps.borrarObjetos(paths);
    const purga = await deps.rpc("admin_catalog_purge_uploads", { p_paths: paths });
    return purga.ok && typeof purga.data === "number" ? purga.data : paths.length;
  } catch (falla) {
    deps.registrarError("admin.fotos.limpiar", falla);
    return 0;
  }
}
