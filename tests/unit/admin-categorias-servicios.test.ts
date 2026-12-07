import { describe, expect, it, vi } from "vitest";
import {
  cambiarEstadoCategoria,
  crearCategoria,
  editarCategoria,
  eliminarCategoria,
  moverCategoria,
} from "@/services/admin-categorias";
import type { DependenciasCatalogo } from "@/services/admin-catalogo";
import type { CodigoPermiso, ContextoAdmin, RespuestaRpc } from "@/types/admin";

const ACTOR_ID = "aaaaaaaa-0000-4000-8000-0000000000a1";
const CATEGORIA_ID = "cccccccc-0000-4000-8000-0000000000c1";

function actorCon(...permisos: CodigoPermiso[]): ContextoAdmin {
  return {
    perfil: { id: ACTOR_ID, email: "a@correo.example", nombre: "Ana", rolId: "rol", activo: true, debeCambiarContrasena: false },
    rolNombre: "Rol",
    permisos: new Set(permisos),
    esSuperadmin: false,
  };
}

const completo = actorCon("CATEGORIES:VIEW", "CATEGORIES:CREATE", "CATEGORIES:EDIT", "CATEGORIES:DELETE");

function crearDeps(respuesta: RespuestaRpc = { ok: true, data: null }) {
  const llamadas: { funcion: string; argumentos: Record<string, unknown> }[] = [];
  const deps: DependenciasCatalogo = {
    rpc: vi.fn(async (funcion, argumentos) => {
      llamadas.push({ funcion, argumentos });
      return respuesta;
    }),
    registrarError: vi.fn(),
  };
  return { deps, llamadas };
}

describe("servicio de categorías", () => {
  it("crear: valida, normaliza y llama a la base", async () => {
    const { deps, llamadas } = crearDeps();
    expect(await crearCategoria(completo, { nombre: "  Arte ", icono: "🎨" }, deps)).toEqual({ tipo: "ok", mensaje: "Categoría guardada." });
    expect(llamadas[0]).toEqual({ funcion: "admin_catalog_create_category", argumentos: { p_actor: ACTOR_ID, p_name: "Arte", p_icon: "🎨" } });
  });

  it("crear sin nombre no llama a la base; sin Categorías: Crear es 'sin permiso'", async () => {
    const { deps, llamadas } = crearDeps();
    expect(await crearCategoria(completo, { nombre: "  " }, deps)).toMatchObject({ tipo: "campos", errores: { nombre: expect.any(String) } });
    expect(await crearCategoria(actorCon("CATEGORIES:EDIT"), { nombre: "X" }, deps)).toMatchObject({ tipo: "error", codigo: "admin_sin_permiso" });
    expect(llamadas).toEqual([]);
  });

  it("el nombre repetido se muestra junto al campo", async () => {
    const { deps } = crearDeps({ ok: false, codigo: "catalogo_categoria_duplicada" });
    const esperado = { tipo: "campos", errores: { nombre: "Ya existe una categoría con ese nombre" } };
    expect(await crearCategoria(completo, { nombre: "Arte" }, deps)).toEqual(esperado);
    expect(await editarCategoria(completo, CATEGORIA_ID, { nombre: "Arte" }, deps)).toEqual(esperado);
  });

  it("editar valida el id y exige Categorías: Editar", async () => {
    const { deps, llamadas } = crearDeps();
    expect(await editarCategoria(completo, "x", { nombre: "A" }, deps)).toMatchObject({ codigo: "admin_no_encontrado" });
    expect(await editarCategoria(actorCon("CATEGORIES:VIEW"), CATEGORIA_ID, { nombre: "A" }, deps)).toMatchObject({ codigo: "admin_sin_permiso" });
    expect(await editarCategoria(completo, CATEGORIA_ID, { nombre: "A", icono: "" }, deps)).toEqual({ tipo: "ok", mensaje: "Categoría guardada." });
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0].argumentos).toMatchObject({ p_category_id: CATEGORIA_ID, p_icon: null });
  });

  it("mover acepta solo UP y DOWN", async () => {
    const { deps, llamadas } = crearDeps();
    expect(await moverCategoria(completo, CATEGORIA_ID, "UP", deps)).toEqual({ tipo: "ok", mensaje: "Listo, cambiamos el orden." });
    expect(await moverCategoria(completo, CATEGORIA_ID, "DOWN", deps)).toMatchObject({ tipo: "ok" });
    expect(await moverCategoria(completo, CATEGORIA_ID, "LEFT", deps)).toMatchObject({ tipo: "error" });
    expect(llamadas.map((llamada) => llamada.argumentos.p_direction)).toEqual(["UP", "DOWN"]);
  });

  it("deshabilitar y rehabilitar exigen Categorías: Eliminar", async () => {
    const { deps, llamadas } = crearDeps();
    expect(await cambiarEstadoCategoria(completo, CATEGORIA_ID, false, deps)).toEqual({ tipo: "ok", mensaje: "Categoría deshabilitada." });
    expect(await cambiarEstadoCategoria(completo, CATEGORIA_ID, true, deps)).toEqual({ tipo: "ok", mensaje: "Categoría rehabilitada." });
    expect(await cambiarEstadoCategoria(actorCon("CATEGORIES:EDIT"), CATEGORIA_ID, false, deps)).toMatchObject({ codigo: "admin_sin_permiso" });
    expect(await cambiarEstadoCategoria(completo, CATEGORIA_ID, "no", deps)).toMatchObject({ tipo: "error" });
    expect(llamadas).toHaveLength(2);
  });

  it("eliminar una categoría con productos muestra el mensaje de la base", async () => {
    expect(await eliminarCategoria(completo, CATEGORIA_ID, crearDeps({ ok: false, codigo: "catalogo_categoria_con_productos" }).deps)).toMatchObject({
      tipo: "error",
      codigo: "catalogo_categoria_con_productos",
    });
    expect(await eliminarCategoria(completo, CATEGORIA_ID, crearDeps().deps)).toEqual({ tipo: "ok", mensaje: "Categoría eliminada." });
  });

  it("una falla inesperada da el mensaje genérico y se registra", async () => {
    const { deps } = crearDeps();
    vi.mocked(deps.rpc).mockRejectedValueOnce(new Error("red"));
    expect(await crearCategoria(completo, { nombre: "Arte" }, deps)).toMatchObject({ tipo: "error" });
    expect(deps.registrarError).toHaveBeenCalledTimes(1);
  });
});
