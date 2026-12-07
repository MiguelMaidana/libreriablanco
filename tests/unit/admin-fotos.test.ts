import { describe, expect, it, vi } from "vitest";
import {
  confirmarSubida,
  descartarSubida,
  leerCabeceraPorHttp,
  limpiarFotos,
  solicitarSubida,
  type DependenciasFotos,
  type LecturaCabecera,
} from "@/services/admin-fotos";
import type { CodigoPermiso, ContextoAdmin, RespuestaRpc } from "@/types/admin";

const ACTOR_ID = "aaaaaaaa-0000-4000-8000-0000000000a1";
const SESION = "dddddddd-0000-4000-8000-0000000000d1";
const PATH = "productos/11111111-1111-4111-8111-111111111111.png";
const OTRO_PATH = "productos/22222222-2222-4222-8222-222222222222.png";

function actorCon(...permisos: CodigoPermiso[]): ContextoAdmin {
  return {
    perfil: { id: ACTOR_ID, email: "a@correo.example", nombre: "Ana", rolId: "rol", activo: true, debeCambiarContrasena: false },
    rolNombre: "Rol",
    permisos: new Set(permisos),
    esSuperadmin: false,
  };
}

const editor = actorCon("PRODUCTS:VIEW", "PRODUCTS:EDIT");
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
const TEXTO = Uint8Array.from(Array.from("esto no es una imagen").map((c) => c.charCodeAt(0)).slice(0, 16));

type Config = {
  rpc?: Record<string, RespuestaRpc>;
  cabecera?: LecturaCabecera;
  pendientes?: string[];
};

function crearDeps(config: Config = {}) {
  const llamadas: { funcion: string; argumentos: Record<string, unknown> }[] = [];
  const porDefecto: Record<string, RespuestaRpc> = {
    admin_catalog_issue_upload: { ok: true, data: PATH },
    admin_catalog_resolve_upload: { ok: true, data: PATH },
    admin_catalog_confirm_upload: { ok: true, data: null },
    admin_catalog_discard_upload: { ok: true, data: PATH },
    admin_catalog_sweep_uploads: { ok: true, data: 0 },
    admin_catalog_purge_uploads: { ok: true, data: 1 },
  };
  const deps = {
    rpc: vi.fn(async (funcion: string, argumentos: Record<string, unknown>): Promise<RespuestaRpc> => {
      llamadas.push({ funcion, argumentos });
      return config.rpc?.[funcion] ?? porDefecto[funcion] ?? { ok: true, data: null };
    }),
    firmarSubida: vi.fn(async () => ({ ok: true as const, token: "token-firmado" })),
    leerCabecera: vi.fn(async (): Promise<LecturaCabecera> => config.cabecera ?? { ok: true, bytes: PNG, etag: '"abc123"', tamano: 1234 }),
    borrarObjetos: vi.fn(async () => undefined),
    pendientesDeBorrado: vi.fn(async () => config.pendientes ?? []),
    registrarError: vi.fn(),
  } satisfies DependenciasFotos;
  return { deps, llamadas };
}

const subida = { tipo: "image/png", tamano: 1024, cantidadActual: 0, sesion: SESION };

describe("reserva de la subida", () => {
  it("pide la reserva a la base y la URL firmada; devuelve path y token", async () => {
    const { deps, llamadas } = crearDeps();
    expect(await solicitarSubida(editor, subida, deps)).toEqual({ tipo: "ok", path: PATH, token: "token-firmado" });
    expect(llamadas[0]).toMatchObject({
      funcion: "admin_catalog_issue_upload",
      argumentos: { p_actor: ACTOR_ID, p_session: SESION, p_product_id: null, p_ext: "png" },
    });
    expect(deps.firmarSubida).toHaveBeenCalledWith(PATH);
  });

  it("la extensión sale del tipo declarado", async () => {
    const { deps, llamadas } = crearDeps();
    await solicitarSubida(editor, { ...subida, tipo: "image/webp" }, deps);
    await solicitarSubida(editor, { ...subida, tipo: "image/jpeg" }, deps);
    expect(llamadas.map((llamada) => llamada.argumentos.p_ext)).toEqual(["webp", "jpg"]);
  });

  it("rechaza 6 MB, PDF, la sexta foto y entradas inválidas sin llamar a la base ni a Storage", async () => {
    const { deps, llamadas } = crearDeps();
    expect((await solicitarSubida(editor, { ...subida, tamano: 6 * 1024 * 1024 }, deps)).tipo).toBe("error");
    expect((await solicitarSubida(editor, { ...subida, tipo: "application/pdf" }, deps)).tipo).toBe("error");
    expect((await solicitarSubida(editor, { ...subida, cantidadActual: 5 }, deps)).tipo).toBe("error");
    expect((await solicitarSubida(editor, { ...subida, sesion: "no" }, deps)).tipo).toBe("error");
    expect((await solicitarSubida(editor, "texto", deps)).tipo).toBe("error");
    expect(llamadas).toEqual([]);
    expect(deps.firmarSubida).not.toHaveBeenCalled();
  });

  it("sin Productos: Crear ni Editar se rechaza", async () => {
    const { deps, llamadas } = crearDeps();
    expect(await solicitarSubida(actorCon("PRODUCTS:VIEW"), subida, deps)).toMatchObject({ tipo: "error", codigo: "admin_sin_permiso" });
    expect(llamadas).toEqual([]);
  });

  it("el tope de la base (reservas pendientes) llega como mensaje amigable", async () => {
    const { deps } = crearDeps({ rpc: { admin_catalog_issue_upload: { ok: false, codigo: "catalogo_demasiadas_subidas" } } });
    expect(await solicitarSubida(editor, subida, deps)).toMatchObject({ tipo: "error", codigo: "catalogo_demasiadas_subidas" });
    expect(deps.firmarSubida).not.toHaveBeenCalled();
  });

  it("si la base devolviera un path con forma inválida no se firma nada", async () => {
    const { deps } = crearDeps({ rpc: { admin_catalog_issue_upload: { ok: true, data: "../x.png" } } });
    expect((await solicitarSubida(editor, subida, deps)).tipo).toBe("error");
    expect(deps.firmarSubida).not.toHaveBeenCalled();
  });

  it("una falla al firmar da el mensaje genérico", async () => {
    const { deps } = crearDeps();
    deps.firmarSubida.mockResolvedValueOnce({ ok: false } as never);
    expect((await solicitarSubida(editor, subida, deps)).tipo).toBe("error");
  });
});

describe("confirmación y descarte: no se toca Storage con un path que no resolvió la base", () => {
  const FORMAS_INVALIDAS = ["../x.png", "productos/x.exe", "productos/../x.png", "productos/a/b.png", "productos/11111111-1111-4111-8111-111111111111.PNG", "", 12, null, undefined];

  it("un path con forma inválida se rechaza antes de la base y de Storage", async () => {
    const { deps, llamadas } = crearDeps();
    for (const ruta of FORMAS_INVALIDAS) {
      expect(await confirmarSubida(editor, ruta, deps)).toMatchObject({ tipo: "error", codigo: "catalogo_foto_invalida" });
      expect(await descartarSubida(editor, ruta, deps)).toMatchObject({ tipo: "error", codigo: "catalogo_foto_invalida" });
    }
    expect(llamadas).toEqual([]);
    expect(deps.leerCabecera).not.toHaveBeenCalled();
    expect(deps.borrarObjetos).not.toHaveBeenCalled();
  });

  it("una reserva ajena o inexistente se rechaza sin leer ni borrar nada (aunque el archivo ajeno sea inválido)", async () => {
    const { deps, llamadas } = crearDeps({
      rpc: { admin_catalog_resolve_upload: { ok: false, codigo: "admin_no_encontrado" } },
      cabecera: { ok: true, bytes: TEXTO, etag: '"x"', tamano: 10 },
    });
    expect(await confirmarSubida(editor, OTRO_PATH, deps)).toMatchObject({ tipo: "error", codigo: "admin_no_encontrado" });
    expect(await descartarSubida(editor, OTRO_PATH, deps)).toMatchObject({ tipo: "error", codigo: "admin_no_encontrado" });
    expect(llamadas.map((llamada) => llamada.funcion)).toEqual(["admin_catalog_resolve_upload", "admin_catalog_resolve_upload"]);
    expect(deps.leerCabecera).not.toHaveBeenCalled();
    expect(deps.borrarObjetos).not.toHaveBeenCalled();
  });

  it("sin Productos: Crear ni Editar no se resuelve ni se toca Storage", async () => {
    const { deps, llamadas } = crearDeps();
    const sinPermiso = actorCon("PRODUCTS:VIEW");
    expect(await confirmarSubida(sinPermiso, PATH, deps)).toMatchObject({ codigo: "admin_sin_permiso" });
    expect(await descartarSubida(sinPermiso, PATH, deps)).toMatchObject({ codigo: "admin_sin_permiso" });
    expect(llamadas).toEqual([]);
    expect(deps.leerCabecera).not.toHaveBeenCalled();
    expect(deps.borrarObjetos).not.toHaveBeenCalled();
  });

  it("Storage recibe el path canónico que devolvió la base, no el que mandó el navegador", async () => {
    const CANONICO = "productos/33333333-3333-4333-8333-333333333333.png";
    const { deps } = crearDeps({ rpc: { admin_catalog_resolve_upload: { ok: true, data: CANONICO }, admin_catalog_discard_upload: { ok: true, data: CANONICO } } });
    await confirmarSubida(editor, PATH, deps);
    expect(deps.leerCabecera).toHaveBeenCalledWith(CANONICO);
    await descartarSubida(editor, PATH, deps);
    expect(deps.borrarObjetos).toHaveBeenCalledWith([CANONICO]);
  });

  it("si la base devolviera un path canónico con forma inválida no se lee ni se borra", async () => {
    const { deps } = crearDeps({ rpc: { admin_catalog_resolve_upload: { ok: true, data: "../../otro.png" } } });
    expect((await confirmarSubida(editor, PATH, deps)).tipo).toBe("error");
    expect((await descartarSubida(editor, PATH, deps)).tipo).toBe("error");
    expect(deps.leerCabecera).not.toHaveBeenCalled();
    expect(deps.borrarObjetos).not.toHaveBeenCalled();
  });
});

describe("verificación de contenido", () => {
  it("contenido válido: informa etag normalizado y tamaño, y la reserva queda verificada", async () => {
    const { deps, llamadas } = crearDeps();
    expect(await confirmarSubida(editor, PATH, deps)).toEqual({ tipo: "ok" });
    expect(llamadas.map((llamada) => llamada.funcion)).toEqual(["admin_catalog_resolve_upload", "admin_catalog_confirm_upload"]);
    expect(llamadas[1].argumentos).toEqual({ p_actor: ACTOR_ID, p_path: PATH, p_etag: "abc123", p_size: 1234 });
    expect(deps.borrarObjetos).not.toHaveBeenCalled();
  });

  it("el etag con prefijo débil también se normaliza", async () => {
    const { deps, llamadas } = crearDeps({ cabecera: { ok: true, bytes: PNG, etag: 'W/"abc123"', tamano: 99 } });
    await confirmarSubida(editor, PATH, deps);
    expect(llamadas[1].argumentos).toMatchObject({ p_etag: "abc123", p_size: 99 });
  });

  it("contenido que no es imagen: borra el archivo propio, descarta la reserva y rechaza", async () => {
    const { deps, llamadas } = crearDeps({ cabecera: { ok: true, bytes: TEXTO, etag: '"x"', tamano: 10 } });
    expect(await confirmarSubida(editor, PATH, deps)).toMatchObject({ tipo: "error", codigo: "catalogo_foto_invalida" });
    expect(llamadas.map((llamada) => llamada.funcion)).toEqual([
      "admin_catalog_resolve_upload",
      "admin_catalog_discard_upload",
      "admin_catalog_purge_uploads",
    ]);
    expect(deps.borrarObjetos).toHaveBeenCalledWith([PATH]);
  });

  it("una imagen de otro tipo que la extensión de la reserva se rechaza (JPEG guardado como .png)", async () => {
    const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const { deps } = crearDeps({ cabecera: { ok: true, bytes: JPEG, etag: '"x"', tamano: 10 } });
    expect(await confirmarSubida(editor, PATH, deps)).toMatchObject({ codigo: "catalogo_foto_invalida" });
    expect(deps.borrarObjetos).toHaveBeenCalledWith([PATH]);
  });

  it("si Storage falla al borrar el archivo inválido, el rechazo se mantiene y la fila queda para la limpieza", async () => {
    const { deps, llamadas } = crearDeps({ cabecera: { ok: true, bytes: TEXTO, etag: '"x"', tamano: 10 } });
    deps.borrarObjetos.mockRejectedValueOnce(new Error("storage caído"));
    expect(await confirmarSubida(editor, PATH, deps)).toMatchObject({ codigo: "catalogo_foto_invalida" });
    expect(deps.registrarError).toHaveBeenCalled();
    expect(llamadas.map((llamada) => llamada.funcion)).not.toContain("admin_catalog_purge_uploads");
  });

  it("el objeto no existe en Storage: catalogo_foto_no_subida; falla de lectura: mensaje genérico", async () => {
    expect(await confirmarSubida(editor, PATH, crearDeps({ cabecera: { ok: false, noExiste: true } }).deps)).toMatchObject({ codigo: "catalogo_foto_no_subida" });
    expect(await confirmarSubida(editor, PATH, crearDeps({ cabecera: { ok: false, noExiste: false } }).deps)).toMatchObject({ tipo: "error" });
  });

  it("sin etag o sin tamaño no se confirma", async () => {
    const { deps, llamadas } = crearDeps({ cabecera: { ok: true, bytes: PNG, etag: null, tamano: 10 } });
    expect(await confirmarSubida(editor, PATH, deps)).toMatchObject({ codigo: "catalogo_foto_modificada" });
    expect(llamadas.map((llamada) => llamada.funcion)).not.toContain("admin_catalog_confirm_upload");
  });

  it("si la base detecta que el objeto cambió, devuelve catalogo_foto_modificada", async () => {
    const { deps } = crearDeps({ rpc: { admin_catalog_confirm_upload: { ok: false, codigo: "catalogo_foto_modificada" } } });
    expect(await confirmarSubida(editor, PATH, deps)).toMatchObject({ codigo: "catalogo_foto_modificada" });
  });
});

describe("lectura de los primeros 16 bytes por HTTP", () => {
  /** Respuesta con un flujo que cuenta cuántos bytes se leyeron y si se canceló. */
  function respuestaConFlujo(estado: number, contenido: Uint8Array, encabezados: Record<string, string>) {
    const estadoFlujo = { enviados: 0, cancelado: false };
    let posicion = 0;
    const flujo = new ReadableStream<Uint8Array>({
      pull(controlador) {
        if (posicion >= contenido.length) {
          controlador.close();
          return;
        }
        const trozo = contenido.slice(posicion, posicion + 8);
        posicion += trozo.length;
        estadoFlujo.enviados += trozo.length;
        controlador.enqueue(trozo);
      },
      cancel() {
        estadoFlujo.cancelado = true;
      },
    });
    return { respuesta: new Response(flujo, { status: estado, headers: encabezados }), estadoFlujo };
  }

  it("pide solo 16 bytes con Range y toma etag y tamaño total de Content-Range", async () => {
    const { respuesta } = respuestaConFlujo(206, PNG, { "content-range": "bytes 0-15/4096", etag: '"e-1"' });
    const buscar = vi.fn(async () => respuesta);
    const lectura = await leerCabeceraPorHttp("http://almacen.test/obj", buscar as unknown as typeof fetch);
    expect(buscar).toHaveBeenCalledTimes(1);
    expect((buscar.mock.calls[0] as unknown as [string, RequestInit])[1].headers).toEqual({ Range: "bytes=0-15" });
    expect(lectura).toMatchObject({ ok: true, etag: '"e-1"', tamano: 4096 });
    if (lectura.ok) expect(Array.from(lectura.bytes)).toEqual(Array.from(PNG));
  });

  it("si el servidor responde 200 sin Range, lee 16 bytes, cancela el flujo y toma el tamaño de Content-Length", async () => {
    const grande = new Uint8Array(100_000).fill(7);
    grande.set(PNG);
    const { respuesta, estadoFlujo } = respuestaConFlujo(200, grande, { "content-length": "100000", etag: "abc" });
    const lectura = await leerCabeceraPorHttp("http://almacen.test/obj", (async () => respuesta) as unknown as typeof fetch);
    expect(lectura).toMatchObject({ ok: true, etag: "abc", tamano: 100000 });
    if (lectura.ok) expect(lectura.bytes).toHaveLength(16);
    expect(estadoFlujo.cancelado).toBe(true);
    expect(estadoFlujo.enviados).toBeLessThan(100);
  });

  it("un objeto inexistente (404 o 400) y un error del servidor se distinguen", async () => {
    const noEncontrado = async () => new Response("{}", { status: 404 });
    const pedidoInvalido = async () => new Response("{}", { status: 400 });
    const caido = async () => new Response("", { status: 503 });
    expect(await leerCabeceraPorHttp("http://almacen.test/x", noEncontrado as typeof fetch)).toEqual({ ok: false, noExiste: true });
    expect(await leerCabeceraPorHttp("http://almacen.test/x", pedidoInvalido as typeof fetch)).toEqual({ ok: false, noExiste: true });
    expect(await leerCabeceraPorHttp("http://almacen.test/x", caido as typeof fetch)).toEqual({ ok: false, noExiste: false });
  });

  it("un archivo más corto que 16 bytes devuelve los bytes que hay (la firma no coincidirá)", async () => {
    const { respuesta } = respuestaConFlujo(200, Uint8Array.from([1, 2, 3]), { "content-length": "3", etag: "z" });
    const lectura = await leerCabeceraPorHttp("http://almacen.test/x", (async () => respuesta) as unknown as typeof fetch);
    expect(lectura).toMatchObject({ ok: true, tamano: 3 });
    if (lectura.ok) expect(lectura.bytes).toHaveLength(3);
  });
});

describe("descarte y limpieza", () => {
  it("descartar borra el archivo propio y quita la fila de la cola", async () => {
    const { deps, llamadas } = crearDeps();
    expect(await descartarSubida(editor, PATH, deps)).toEqual({ tipo: "ok" });
    expect(deps.borrarObjetos).toHaveBeenCalledWith([PATH]);
    expect(llamadas.map((llamada) => llamada.funcion)).toEqual([
      "admin_catalog_resolve_upload",
      "admin_catalog_discard_upload",
      "admin_catalog_purge_uploads",
    ]);
  });

  it("si Storage falla al descartar, la fila queda en la cola y el resultado es ok", async () => {
    const { deps, llamadas } = crearDeps();
    deps.borrarObjetos.mockRejectedValueOnce(new Error("storage caído"));
    expect(await descartarSubida(editor, PATH, deps)).toEqual({ tipo: "ok" });
    expect(deps.registrarError).toHaveBeenCalled();
    expect(llamadas.map((llamada) => llamada.funcion)).not.toContain("admin_catalog_purge_uploads");
  });

  it("limpiar: barre las vencidas, borra la cola y purga las filas", async () => {
    const { deps, llamadas } = crearDeps({ pendientes: [PATH, OTRO_PATH] });
    expect(await limpiarFotos(deps)).toBe(1);
    expect(llamadas.map((llamada) => llamada.funcion)).toEqual(["admin_catalog_sweep_uploads", "admin_catalog_purge_uploads"]);
    expect(deps.borrarObjetos).toHaveBeenCalledWith([PATH, OTRO_PATH]);
    expect(llamadas[1].argumentos).toEqual({ p_paths: [PATH, OTRO_PATH] });
  });

  it("limpiar sin nada pendiente no llama a Storage", async () => {
    const { deps } = crearDeps();
    expect(await limpiarFotos(deps)).toBe(0);
    expect(deps.borrarObjetos).not.toHaveBeenCalled();
  });

  it("limpiar ignora paths con forma inválida y nunca lanza si Storage falla (las filas quedan para la próxima)", async () => {
    const { deps, llamadas } = crearDeps({ pendientes: ["../x.png", PATH] });
    expect(await limpiarFotos(deps)).toBe(1);
    expect(deps.borrarObjetos).toHaveBeenCalledWith([PATH]);

    const falla = crearDeps({ pendientes: [PATH] });
    falla.deps.borrarObjetos.mockRejectedValueOnce(new Error("storage caído"));
    expect(await limpiarFotos(falla.deps)).toBe(0);
    expect(falla.deps.registrarError).toHaveBeenCalled();
    expect(falla.llamadas.map((llamada) => llamada.funcion)).not.toContain("admin_catalog_purge_uploads");
    expect(llamadas.length).toBeGreaterThan(0);
  });
});
