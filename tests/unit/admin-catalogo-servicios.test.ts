import { describe, expect, it, vi } from "vitest";
import { MENSAJE_ERROR_GENERICO, mensajeErrorAdmin } from "@/lib/content/admin";
import { AVISO_CATEGORIA_DESHABILITADA } from "@/lib/content/catalogo-admin";
import {
  cambiarEstadoProducto,
  cambiarMarcaProducto,
  cambiarPrecios,
  crearProducto,
  editarProducto,
  eliminarProducto,
  type DependenciasCatalogo,
} from "@/services/admin-catalogo";
import type { CodigoPermiso, ContextoAdmin, RespuestaRpc } from "@/types/admin";

const ACTOR_ID = "aaaaaaaa-0000-4000-8000-0000000000a1";
const PRODUCTO_ID = "bbbbbbbb-0000-4000-8000-0000000000b1";
const CATEGORIA_ID = "cccccccc-0000-4000-8000-0000000000c1";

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
  "PRODUCTS:DELETE",
  "PRICES:VIEW",
  "PRICES:CREATE",
  "PRICES:EDIT",
);

function crearDeps(respuesta: RespuestaRpc | ((funcion: string) => RespuestaRpc) = { ok: true, data: null }) {
  const llamadas: { funcion: string; argumentos: Record<string, unknown> }[] = [];
  const deps: DependenciasCatalogo = {
    rpc: vi.fn(async (funcion, argumentos) => {
      llamadas.push({ funcion, argumentos });
      return typeof respuesta === "function" ? respuesta(funcion) : respuesta;
    }),
    registrarError: vi.fn(),
  };
  return { deps, llamadas };
}

const altaValida = { nombre: "Cuaderno", categoriaId: CATEGORIA_ID, precio: 1500, costo: 1000 };

describe("crear producto", () => {
  it("llama a admin_catalog_create_product con los nombres de columna de la base", async () => {
    const { deps, llamadas } = crearDeps();
    const resultado = await crearProducto(completo, { ...altaValida, sku: " CUAD-1 ", alicuota: 10.5 }, deps);
    expect(resultado).toEqual({ tipo: "ok", mensaje: "Producto guardado." });
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0].funcion).toBe("admin_catalog_create_product");
    expect(llamadas[0].argumentos).toMatchObject({
      p_actor: ACTOR_ID,
      p_data: { name: "Cuaderno", category_id: CATEGORIA_ID, price: 1500, cost: 1000, sku: "CUAD-1", vat_rate: 10.5 },
      p_confirm_loss: false,
    });
  });

  it("exige Productos y Precios: Crear antes de llamar a la base", async () => {
    const { deps, llamadas } = crearDeps();
    expect(await crearProducto(actorCon("PRODUCTS:CREATE"), altaValida, deps)).toMatchObject({ tipo: "error", codigo: "admin_sin_permiso" });
    expect(await crearProducto(actorCon("PRICES:CREATE"), altaValida, deps)).toMatchObject({ tipo: "error", codigo: "admin_sin_permiso" });
    expect(llamadas).toEqual([]);
  });

  it("valida antes de llamar a la base", async () => {
    const { deps, llamadas } = crearDeps();
    expect((await crearProducto(completo, { nombre: "", categoriaId: "x", precio: 0 }, deps)).tipo).toBe("campos");
    expect(await crearProducto(completo, { ...altaValida, alicuota: 20 }, deps)).toMatchObject({ tipo: "campos", errores: { alicuota: expect.any(String) } });
    expect(await crearProducto(completo, "no es un objeto", deps)).toMatchObject({ tipo: "campos" });
    expect(llamadas).toEqual([]);
  });

  it("el SKU repetido se muestra junto al campo", async () => {
    const { deps } = crearDeps({ ok: false, codigo: "catalogo_sku_duplicado" });
    expect(await crearProducto(completo, { ...altaValida, sku: "X" }, deps)).toEqual({
      tipo: "campos",
      errores: { sku: "Ya existe un producto con ese SKU" },
    });
  });

  it("una categoría deshabilitada se rechaza junto al campo de categoría", async () => {
    const { deps } = crearDeps({ ok: false, codigo: "catalogo_categoria_inactiva" });
    expect(await crearProducto(completo, altaValida, deps)).toMatchObject({ tipo: "campos", errores: { categoriaId: expect.any(String) } });
  });

  it("precio menor al costo: pide confirmación con la pérdida y reenvía con la confirmación", async () => {
    const { deps, llamadas } = crearDeps({ ok: false, codigo: "catalogo_precio_bajo_costo", detalle: "250.50" });
    const resultado = await crearProducto(completo, { ...altaValida, precio: 750, costo: 1000.5 }, deps);
    expect(resultado).toMatchObject({ tipo: "confirmar", perdida: 250.5 });
    if (resultado.tipo === "confirmar") expect(resultado.mensaje).toContain("Vas a perder");

    await crearProducto(completo, { ...altaValida, precio: 750, costo: 1000.5, confirmarPerdida: true }, deps);
    expect(llamadas[1].argumentos.p_confirm_loss).toBe(true);
  });

  it("un código desconocido o una falla de la base dan el mensaje genérico y se registran", async () => {
    const { deps } = crearDeps({ ok: false, codigo: "desconocido" });
    expect(await crearProducto(completo, altaValida, deps)).toEqual({ tipo: "error", mensaje: MENSAJE_ERROR_GENERICO });

    const falla = crearDeps();
    vi.mocked(falla.deps.rpc).mockRejectedValueOnce(new Error("red"));
    expect(await crearProducto(completo, altaValida, falla.deps)).toEqual({ tipo: "error", mensaje: MENSAJE_ERROR_GENERICO });
    expect(falla.deps.registrarError).toHaveBeenCalled();
  });
});

describe("editar producto", () => {
  it("solo manda las claves presentes (ausente = no cambia)", async () => {
    const { deps, llamadas } = crearDeps();
    await editarProducto(actorCon("PRODUCTS:EDIT"), PRODUCTO_ID, { marca: "" }, deps);
    expect(llamadas[0].funcion).toBe("admin_catalog_update_product");
    expect(llamadas[0].argumentos).toMatchObject({ p_product_id: PRODUCTO_ID, p_data: { brand: null } });
    expect(Object.keys(llamadas[0].argumentos.p_data as object)).toEqual(["brand"]);
  });

  it("la alícuota se cambia con Productos: Editar sin Precios: Editar", async () => {
    const { deps, llamadas } = crearDeps();
    const resultado = await editarProducto(actorCon("PRODUCTS:VIEW", "PRODUCTS:EDIT"), PRODUCTO_ID, { alicuota: "10,5" }, deps);
    expect(resultado.tipo).toBe("ok");
    expect(llamadas[0].argumentos.p_data).toEqual({ vat_rate: 10.5 });
  });

  it("una alícuota inválida se rechaza sin llamar a la base", async () => {
    const { deps, llamadas } = crearDeps();
    for (const alicuota of [20, 5, -21, "21%", "abc"]) {
      expect(await editarProducto(completo, PRODUCTO_ID, { alicuota }, deps)).toMatchObject({ tipo: "campos", errores: { alicuota: expect.any(String) } });
    }
    expect(llamadas).toEqual([]);
  });

  it("un id inválido es 'no encontrado' y sin Productos: Editar es 'sin permiso'", async () => {
    const { deps, llamadas } = crearDeps();
    expect(await editarProducto(completo, "no-es-uuid", {}, deps)).toMatchObject({ tipo: "error", codigo: "admin_no_encontrado" });
    expect(await editarProducto(actorCon("PRODUCTS:VIEW"), PRODUCTO_ID, { marca: "x" }, deps)).toMatchObject({ codigo: "admin_sin_permiso" });
    expect(llamadas).toEqual([]);
  });

  it("guardar con la categoría deshabilitada se rechaza con catalogo_categoria_inactiva", async () => {
    const { deps } = crearDeps({ ok: false, codigo: "catalogo_categoria_inactiva" });
    expect(await editarProducto(completo, PRODUCTO_ID, { categoriaId: CATEGORIA_ID }, deps)).toEqual({
      tipo: "campos",
      errores: { categoriaId: mensajeErrorAdmin("catalogo_categoria_inactiva") },
    });
  });

  it("el producto que cambió de categoría o se borró da el error de la base", async () => {
    const { deps } = crearDeps({ ok: false, codigo: "admin_no_encontrado" });
    expect(await editarProducto(completo, PRODUCTO_ID, { nombre: "X" }, deps)).toMatchObject({ tipo: "error", codigo: "admin_no_encontrado" });
  });
});

describe("acciones rápidas", () => {
  it("publicar con la categoría deshabilitada se permite con aviso (D-17)", async () => {
    const { deps, llamadas } = crearDeps({ ok: true, data: false });
    const resultado = await cambiarMarcaProducto(completo, PRODUCTO_ID, "publicado", true, deps);
    expect(resultado).toEqual({ tipo: "ok", mensaje: "Producto guardado.", aviso: AVISO_CATEGORIA_DESHABILITADA });
    expect(llamadas[0]).toMatchObject({ funcion: "admin_catalog_set_product_flags", argumentos: { p_flags: { is_published: true } } });
  });

  it("publicar con la categoría activa no avisa y despublicar nunca avisa", async () => {
    expect(await cambiarMarcaProducto(completo, PRODUCTO_ID, "publicado", true, crearDeps({ ok: true, data: true }).deps)).toEqual({
      tipo: "ok",
      mensaje: "Producto guardado.",
    });
    expect(await cambiarMarcaProducto(completo, PRODUCTO_ID, "publicado", false, crearDeps({ ok: true, data: false }).deps)).toEqual({
      tipo: "ok",
      mensaje: "Producto guardado.",
    });
  });

  it("mapea cada marca a su columna y rechaza marcas o valores inválidos", async () => {
    const { deps, llamadas } = crearDeps({ ok: true, data: true });
    await cambiarMarcaProducto(completo, PRODUCTO_ID, "disponible", false, deps);
    await cambiarMarcaProducto(completo, PRODUCTO_ID, "destacado", true, deps);
    await cambiarMarcaProducto(completo, PRODUCTO_ID, "novedad", true, deps);
    expect(llamadas.map((llamada) => llamada.argumentos.p_flags)).toEqual([{ is_available: false }, { is_featured: true }, { is_new: true }]);
    expect(await cambiarMarcaProducto(completo, PRODUCTO_ID, "precio", true, deps)).toMatchObject({ tipo: "error" });
    expect(await cambiarMarcaProducto(completo, PRODUCTO_ID, "publicado", "si", deps)).toMatchObject({ tipo: "error" });
    expect(llamadas).toHaveLength(3);
  });

  it("disponibilidad de un producto con variantes: error de la base", async () => {
    const { deps } = crearDeps({ ok: false, codigo: "catalogo_tiene_variantes" });
    expect(await cambiarMarcaProducto(completo, PRODUCTO_ID, "disponible", false, deps)).toMatchObject({
      tipo: "error",
      codigo: "catalogo_tiene_variantes",
    });
  });

  it("deshabilitar y rehabilitar: rehabilitar con la categoría deshabilitada avisa", async () => {
    expect(await cambiarEstadoProducto(completo, PRODUCTO_ID, false, crearDeps({ ok: true, data: true }).deps)).toMatchObject({ tipo: "ok" });
    expect(await cambiarEstadoProducto(completo, PRODUCTO_ID, true, crearDeps({ ok: true, data: false }).deps)).toEqual({
      tipo: "ok",
      mensaje: "Producto rehabilitado.",
      aviso: AVISO_CATEGORIA_DESHABILITADA,
    });
    expect(await cambiarEstadoProducto(actorCon("PRODUCTS:EDIT"), PRODUCTO_ID, true, crearDeps().deps)).toMatchObject({ codigo: "admin_sin_permiso" });
  });

  it("eliminar con pedidos muestra el mensaje de la base", async () => {
    const { deps } = crearDeps({ ok: false, codigo: "catalogo_producto_con_pedidos" });
    expect(await eliminarProducto(completo, PRODUCTO_ID, deps)).toMatchObject({ tipo: "error", codigo: "catalogo_producto_con_pedidos" });
    expect(await eliminarProducto(completo, PRODUCTO_ID, crearDeps().deps)).toEqual({ tipo: "ok", mensaje: "Producto eliminado." });
  });
});

describe("cambiar precios", () => {
  it("manda precio y oferta (oferta vacía = sin oferta) y exige Precios: Editar", async () => {
    const { deps, llamadas } = crearDeps();
    expect(await cambiarPrecios(completo, PRODUCTO_ID, { precio: "2.500,50", oferta: "" }, deps)).toEqual({ tipo: "ok", mensaje: "Precios guardados." });
    expect(llamadas[0].argumentos).toMatchObject({ p_data: { price: 2500.5, promo_price: null }, p_confirm_loss: false });
    expect(await cambiarPrecios(actorCon("PRODUCTS:EDIT"), PRODUCTO_ID, { precio: 100, oferta: "" }, deps)).toMatchObject({ codigo: "admin_sin_permiso" });
    expect(llamadas).toHaveLength(1);
  });

  it("la oferta tiene que ser menor al precio y el aviso de pérdida pide confirmación", async () => {
    const { deps } = crearDeps({ ok: false, codigo: "catalogo_precio_bajo_costo", detalle: "200.00" });
    expect(await cambiarPrecios(completo, PRODUCTO_ID, { precio: 100, oferta: 100 }, deps)).toMatchObject({ tipo: "campos", errores: { oferta: expect.any(String) } });
    expect(await cambiarPrecios(completo, PRODUCTO_ID, { precio: 100, oferta: "" }, deps)).toMatchObject({ tipo: "confirmar", perdida: 200 });
  });
});
