import { describe, expect, it, vi } from "vitest";
import { LIMITE_BYTES_PLANILLA, LIMITE_FILAS_PLANILLA, TEXTOS_PLANILLA } from "@/lib/content/catalogo-admin";
import {
  aplicarPlanilla,
  previsualizarPlanilla,
  type DependenciasPlanilla,
  type ProductoExistentePlanilla,
} from "@/services/admin-planilla";
import type { CodigoPermiso, ContextoAdmin, RespuestaRpc } from "@/types/admin";

const ACTOR_ID = "aaaaaaaa-0000-4000-8000-0000000000a1";

function actorCon(...permisos: CodigoPermiso[]): ContextoAdmin {
  return {
    perfil: { id: ACTOR_ID, email: "a@correo.example", nombre: "Ana", rolId: "rol", activo: true, debeCambiarContrasena: false },
    rolNombre: "Rol",
    permisos: new Set(permisos),
    esSuperadmin: false,
  };
}

const completo = actorCon(
  "PRODUCTS:VIEW",
  "PRODUCTS:CREATE",
  "PRODUCTS:EDIT",
  "PRICES:VIEW",
  "PRICES:CREATE",
  "PRICES:EDIT",
);

const EXISTENTE: ProductoExistentePlanilla = {
  sku: "CUAD-1",
  name: "Cuaderno",
  category: "Cuadernos",
  price: 1500,
  promo_price: null,
  cost: 1000,
  is_available: true,
  is_published: false,
  is_featured: false,
  is_new: false,
  brand: null,
  description: null,
  isbn: null,
  barcode: null,
  author: null,
  publisher: null,
  vat_rate: 21,
};

function crearDeps(opciones: { existentes?: ProductoExistentePlanilla[]; rpc?: (argumentos: Record<string, unknown>) => RespuestaRpc } = {}) {
  const lotes: Record<string, unknown>[] = [];
  const deps: DependenciasPlanilla = {
    rpc: vi.fn(async (funcion, argumentos): Promise<RespuestaRpc> => {
      lotes.push({ funcion, ...argumentos });
      if (opciones.rpc) return opciones.rpc(argumentos);
      const filas = argumentos.p_rows as { data: Record<string, unknown> }[];
      return { ok: true, data: { created: filas.length, updated: 0, errors: [] } };
    }),
    nombresCategoriasActivas: vi.fn(async () => ["Cuadernos", "Arte"]),
    productosPorSku: vi.fn(async (_skus: string[], conCostos: boolean) =>
      (opciones.existentes ?? []).map((producto) => ({ ...producto, cost: conCostos ? producto.cost : undefined })),
    ),
    nuevoId: () => "eeeeeeee-0000-4000-8000-0000000000e1",
    registrarError: vi.fn(),
  };
  return { deps, lotes };
}

const ENCABEZADO = "sku;nombre;categoría;precio;oferta;costo;iva";
const archivo = (texto: string) => ({ bytes: new TextEncoder().encode(texto) });
const csv = (...filas: string[]) => archivo([ENCABEZADO, ...filas].join("\n"));

describe("rechazo del archivo completo", () => {
  it("vacío, solo espacios, sin filas, sin separador y con comillas sin cerrar", async () => {
    const { deps, lotes } = crearDeps();
    expect(await previsualizarPlanilla(completo, { bytes: new Uint8Array(0) }, deps)).toEqual({ tipo: "archivo", mensaje: TEXTOS_PLANILLA.archivoVacio });
    expect(await previsualizarPlanilla(completo, archivo("  \n "), deps)).toEqual({ tipo: "archivo", mensaje: TEXTOS_PLANILLA.archivoVacio });
    expect(await previsualizarPlanilla(completo, archivo(ENCABEZADO), deps)).toEqual({ tipo: "archivo", mensaje: TEXTOS_PLANILLA.sinFilas });
    expect(await previsualizarPlanilla(completo, archivo("sku\tnombre\nA\tB"), deps)).toEqual({ tipo: "archivo", mensaje: TEXTOS_PLANILLA.sinSeparador });
    expect(await previsualizarPlanilla(completo, archivo(`${ENCABEZADO}\nA;"abierta`), deps)).toEqual({ tipo: "archivo", mensaje: TEXTOS_PLANILLA.comillas });
    expect(lotes).toEqual([]);
  });

  it("encabezados desconocidos o faltantes: el mensaje los nombra y no se aplica nada", async () => {
    const { deps, lotes } = crearDeps();
    const desconocido = await aplicarPlanilla(completo, archivo("sku;nombre;color\nA;B;rojo"), deps);
    expect(desconocido).toMatchObject({ tipo: "archivo", mensaje: expect.stringContaining("color") });
    const faltante = await aplicarPlanilla(completo, archivo("nombre;precio\nA;1"), deps);
    expect(faltante).toMatchObject({ tipo: "archivo", mensaje: expect.stringContaining("sku") });
    expect(lotes).toEqual([]);
  });

  it("codificación que no es UTF-8 y archivo demasiado grande", async () => {
    const { deps } = crearDeps();
    const latin1 = Uint8Array.from([...new TextEncoder().encode(`${ENCABEZADO}\nA;Ca`), 0xf1, ...new TextEncoder().encode(";Arte;1;;;21")]);
    expect(await previsualizarPlanilla(completo, { bytes: latin1 }, deps)).toEqual({ tipo: "archivo", mensaje: TEXTOS_PLANILLA.codificacion });
    expect(await previsualizarPlanilla(completo, { bytes: new Uint8Array(LIMITE_BYTES_PLANILLA + 1).fill(65) }, deps)).toEqual({
      tipo: "archivo",
      mensaje: TEXTOS_PLANILLA.demasiadoGrande,
    });
  });

  it("más de 500 filas se rechaza", async () => {
    const { deps } = crearDeps();
    const filas = Array.from({ length: LIMITE_FILAS_PLANILLA + 1 }, (_, i) => `S${i};P;Arte;1;;;`);
    expect(await previsualizarPlanilla(completo, csv(...filas), deps)).toEqual({ tipo: "archivo", mensaje: TEXTOS_PLANILLA.demasiadasFilas });
  });

  it("sin Productos: Crear ni Editar no se ofrece", async () => {
    const { deps } = crearDeps();
    expect(await previsualizarPlanilla(actorCon("PRODUCTS:VIEW"), csv("A;B;Arte;1;;;"), deps)).toEqual({ tipo: "error", mensaje: TEXTOS_PLANILLA.sinPermiso });
    expect(await aplicarPlanilla(actorCon("PRODUCTS:VIEW"), csv("A;B;Arte;1;;;"), deps)).toEqual({ tipo: "error", mensaje: TEXTOS_PLANILLA.sinPermiso });
  });
});

describe("vista previa", () => {
  it("separa altas, actualizaciones con cambios, filas sin cambios y errores, sin escribir", async () => {
    const { deps, lotes } = crearDeps({ existentes: [EXISTENTE, { ...EXISTENTE, sku: "IGUAL", name: "Igual" }] });
    const resultado = await previsualizarPlanilla(
      completo,
      csv("NUEVO;Lápiz;Arte;300;;;10,5", "cuad-1;;;2000;sin oferta;;", "IGUAL;Igual;;;;;", "MAL;;;;;;"),
      deps,
    );
    expect(resultado.tipo).toBe("previa");
    if (resultado.tipo !== "previa") return;
    expect(resultado.totalFilas).toBe(4);
    expect(resultado.previa.altas).toMatchObject([{ sku: "NUEVO", nombre: "Lápiz", cambios: [] }]);
    expect(resultado.previa.actualizaciones).toHaveLength(1);
    expect(resultado.previa.actualizaciones[0]).toMatchObject({ sku: "cuad-1", nombre: "Cuaderno" });
    expect(resultado.previa.actualizaciones[0].cambios).toEqual([{ campo: "Precio", antes: "1.500", despues: "2.000" }]);
    expect(resultado.previa.sinCambios).toBe(1);
    expect(resultado.previa.errores).toHaveLength(1);
    expect(resultado.previa.errores[0]).toMatchObject({ linea: 5, sku: "MAL" });
    expect(lotes).toEqual([]);
  });

  it("un SKU repetido en el archivo marca todas las repeticiones como error", async () => {
    const { deps } = crearDeps();
    const resultado = await previsualizarPlanilla(completo, csv("X;A;Arte;1;;;", "x ;B;Arte;2;;;", "Y;C;Arte;3;;;"), deps);
    if (resultado.tipo !== "previa") throw new Error("se esperaba la vista previa");
    expect(resultado.previa.errores.map((error) => error.linea)).toEqual([2, 3]);
    expect(resultado.previa.altas.map((fila) => fila.sku)).toEqual(["Y"]);
  });

  it("categoría inexistente o deshabilitada y alta incompleta son error de fila", async () => {
    const { deps } = crearDeps();
    const resultado = await previsualizarPlanilla(completo, csv("A;Uno;Papeles;1;;;", "B;;Arte;1;;;", "C;Tres;Arte;;;;"), deps);
    if (resultado.tipo !== "previa") throw new Error("se esperaba la vista previa");
    expect(resultado.previa.altas).toEqual([]);
    expect(resultado.previa.errores).toHaveLength(3);
    expect(resultado.previa.errores[0].motivo).toContain("categoría");
    expect(resultado.previa.errores[1].motivo).toContain("nombre");
    expect(resultado.previa.errores[2].motivo).toContain("precio");
  });

  it("la oferta tiene que ser menor al precio solo si la fila cambia precio u oferta", async () => {
    const legado = { ...EXISTENTE, price: 1000, promo_price: 1200 };
    const { deps } = crearDeps({ existentes: [legado] });
    const resultado = await previsualizarPlanilla(completo, csv("A;Nuevo;Arte;100;100;;", "CUAD-1;Cuaderno nuevo;;;;;"), deps);
    if (resultado.tipo !== "previa") throw new Error("se esperaba la vista previa");
    expect(resultado.previa.errores).toHaveLength(1);
    expect(resultado.previa.errores[0].motivo).toContain("oferta");
    expect(resultado.previa.actualizaciones[0].cambios).toEqual([{ campo: "Nombre", antes: "Cuaderno", despues: "Cuaderno nuevo" }]);
  });

  it("advierte cuando el precio queda por debajo del costo, sin mostrar importes", async () => {
    const { deps } = crearDeps({ existentes: [EXISTENTE] });
    const resultado = await previsualizarPlanilla(completo, csv("CUAD-1;;;500;;;", "N;Barato;Arte;100;;300;"), deps);
    if (resultado.tipo !== "previa") throw new Error("se esperaba la vista previa");
    const advertencias = [...resultado.previa.altas, ...resultado.previa.actualizaciones].flatMap((fila) => fila.advertencias);
    expect(advertencias).toHaveLength(2);
    expect(advertencias.every((texto) => !/\d/.test(texto))).toBe(true);
  });
});

describe("alícuota de IVA (columna iva)", () => {
  it("21, 10,5, 10.5 y 0 se aceptan", async () => {
    const { deps } = crearDeps();
    const resultado = await previsualizarPlanilla(completo, csv("A;A;Arte;1;;;21", "B;B;Arte;1;;;10,5", "C;C;Arte;1;;;10.5", "D;D;Arte;1;;;0"), deps);
    if (resultado.tipo !== "previa") throw new Error("se esperaba la vista previa");
    expect(resultado.previa.altas).toHaveLength(4);
    expect(resultado.previa.errores).toEqual([]);
  });

  it("12, 21% y texto son error de esa fila y no se aplican", async () => {
    const { deps, lotes } = crearDeps();
    const resultado = await aplicarPlanilla(completo, csv("A;A;Arte;1;;;12", "B;B;Arte;1;;;21%", "C;C;Arte;1;;;iva", "OK;Ok;Arte;1;;;21"), deps);
    if (resultado.tipo !== "aplicada") throw new Error("se esperaba la aplicación");
    expect(resultado.errores.map((error) => error.linea)).toEqual([2, 3, 4]);
    expect(lotes).toHaveLength(1);
    expect((lotes[0].p_rows as { sku: string }[]).map((fila) => fila.sku)).toEqual(["OK"]);
  });

  it("celda vacía en una actualización no cambia la alícuota y en un alta no manda la clave (la base usa 21)", async () => {
    const { deps, lotes } = crearDeps({ existentes: [{ ...EXISTENTE, vat_rate: 10.5 }] });
    const resultado = await aplicarPlanilla(completo, csv("CUAD-1;;;1600;;;", "NUEVO;Nuevo;Arte;1;;;"), deps);
    expect(resultado).toMatchObject({ tipo: "aplicada" });
    const filas = lotes[0].p_rows as { sku: string; data: Record<string, unknown> }[];
    expect(filas.every((fila) => !("vat_rate" in fila.data))).toBe(true);
  });

  it("cambiar la alícuota exige Productos: Editar, no Precios", async () => {
    const { deps } = crearDeps({ existentes: [EXISTENTE] });
    const sinPrecios = actorCon("PRODUCTS:VIEW", "PRODUCTS:EDIT");
    const resultado = await previsualizarPlanilla(sinPrecios, csv("CUAD-1;;;;;;10,5"), deps);
    if (resultado.tipo !== "previa") throw new Error("se esperaba la vista previa");
    expect(resultado.previa.errores).toEqual([]);
    expect(resultado.previa.actualizaciones[0].cambios).toEqual([{ campo: "IVA", antes: "21", despues: "10,5" }]);
  });
});

describe("permisos por fila", () => {
  it("alta: exige Productos y Precios: Crear", async () => {
    const { deps } = crearDeps();
    const resultado = await previsualizarPlanilla(actorCon("PRODUCTS:CREATE"), csv("A;A;Arte;1;;;"), deps);
    if (resultado.tipo !== "previa") throw new Error("se esperaba la vista previa");
    expect(resultado.previa.errores).toHaveLength(1);
    expect(resultado.previa.errores[0].motivo).toContain("crear");
  });

  it("actualización: sin Productos: Editar es error; precio, oferta o costo distintos exigen Precios: Editar", async () => {
    const { deps } = crearDeps({ existentes: [EXISTENTE] });
    const soloEditar = actorCon("PRODUCTS:VIEW", "PRODUCTS:EDIT");
    const resultado = await previsualizarPlanilla(soloEditar, csv("CUAD-1;Nuevo nombre;;;;;", "CUAD-1;;;2000;;;"), deps);
    expect(resultado.tipo).toBe("previa");

    const otro = await previsualizarPlanilla(soloEditar, csv("CUAD-1;;;2000;;;"), deps);
    if (otro.tipo !== "previa") throw new Error("se esperaba la vista previa");
    expect(otro.previa.errores[0].motivo).toContain("precios");

    const costo = await previsualizarPlanilla(soloEditar, csv("CUAD-1;;;;;1000;"), deps);
    if (costo.tipo !== "previa") throw new Error("se esperaba la vista previa");
    expect(costo.previa.errores).toHaveLength(1);

    const soloCrear = await previsualizarPlanilla(actorCon("PRODUCTS:CREATE", "PRICES:CREATE"), csv("CUAD-1;Otro;;;;;"), deps);
    if (soloCrear.tipo !== "previa") throw new Error("se esperaba la vista previa");
    expect(soloCrear.previa.errores[0].motivo).toContain("editar");
  });

  it("sin Precios: Ver no se pide ni se muestra el costo guardado", async () => {
    const { deps } = crearDeps({ existentes: [EXISTENTE] });
    const sinVer = actorCon("PRODUCTS:VIEW", "PRODUCTS:EDIT");
    const resultado = await previsualizarPlanilla(sinVer, csv("CUAD-1;Otro nombre;;;;;"), deps);
    expect(deps.productosPorSku).toHaveBeenCalledWith(["CUAD-1"], false);
    expect(JSON.stringify(resultado)).not.toContain("1.000");
    expect(JSON.stringify(resultado)).not.toContain("1000");
  });
});

describe("aplicación por lotes", () => {
  it("aplica en lotes de 50 con el mismo identificador de carga y suma las cantidades", async () => {
    const { deps, lotes } = crearDeps();
    const filas = Array.from({ length: 120 }, (_, i) => `S${i};Producto ${i};Arte;10;;;`);
    const resultado = await aplicarPlanilla(completo, csv(...filas), deps);
    expect(resultado).toEqual({ tipo: "aplicada", altas: 120, actualizaciones: 0, errores: [] });
    expect(lotes.map((lote) => (lote.p_rows as unknown[]).length)).toEqual([50, 50, 20]);
    expect(new Set(lotes.map((lote) => lote.p_import_id)).size).toBe(1);
    expect(lotes.every((lote) => lote.funcion === "admin_catalog_import_apply" && lote.p_actor === ACTOR_ID)).toBe(true);
  });

  it("recalcula todo desde el archivo: no confía en la vista previa (una fila con error nunca se manda)", async () => {
    const { deps, lotes } = crearDeps({ existentes: [EXISTENTE] });
    await aplicarPlanilla(completo, csv("CUAD-1;;;2000;;;", "MAL;;;;;;", "IGUAL;Igual;Arte;5;;;"), deps);
    const enviadas = (lotes[0].p_rows as { sku: string }[]).map((fila) => fila.sku);
    expect(enviadas).toEqual(["CUAD-1", "IGUAL"]);
  });

  it("las filas sin cambios no se aplican", async () => {
    const { deps, lotes } = crearDeps({ existentes: [EXISTENTE] });
    const resultado = await aplicarPlanilla(completo, csv("CUAD-1;Cuaderno;Cuadernos;1500;;;"), deps);
    expect(resultado).toEqual({ tipo: "aplicada", altas: 0, actualizaciones: 0, errores: [] });
    expect(lotes).toEqual([]);
  });

  it("los errores de fila que informa la base se traducen y se ordenan junto con los locales", async () => {
    const { deps } = crearDeps({
      rpc: () => ({
        ok: true,
        data: { created: 1, updated: 0, errors: [{ line: 3, code: "catalogo_sku_duplicado", detail: null }, { line: 4, code: "desconocido", detail: null }] },
      }),
    });
    const resultado = await aplicarPlanilla(completo, csv("A;A;Arte;1;;;", "B;B;Arte;1;;;", "C;C;Arte;1;;;", "D;;;;;;"), deps);
    if (resultado.tipo !== "aplicada") throw new Error("se esperaba la aplicación");
    expect(resultado.altas).toBe(1);
    expect(resultado.errores.map((error) => error.linea)).toEqual([3, 4, 5]);
    expect(resultado.errores[0]).toMatchObject({ sku: "B", motivo: "Ya existe un producto con ese SKU" });
  });

  it("si la base rechaza un lote completo, todas sus filas quedan como error y se sigue con el resto", async () => {
    let llamada = 0;
    const { deps } = crearDeps({
      rpc: (argumentos) => {
        llamada += 1;
        const filas = argumentos.p_rows as unknown[];
        return llamada === 1 ? { ok: false, codigo: "admin_sin_permiso" } : { ok: true, data: { created: filas.length, updated: 0, errors: [] } };
      },
    });
    const filas = Array.from({ length: 60 }, (_, i) => `S${i};P${i};Arte;1;;;`);
    const resultado = await aplicarPlanilla(completo, csv(...filas), deps);
    if (resultado.tipo !== "aplicada") throw new Error("se esperaba la aplicación");
    expect(resultado.altas).toBe(10);
    expect(resultado.errores).toHaveLength(50);
  });

  it("una falla inesperada da el mensaje genérico y se registra", async () => {
    const { deps } = crearDeps();
    vi.mocked(deps.nombresCategoriasActivas).mockRejectedValueOnce(new Error("base caída"));
    expect((await aplicarPlanilla(completo, csv("A;A;Arte;1;;;"), deps)).tipo).toBe("error");
    expect(deps.registrarError).toHaveBeenCalled();
  });
});
