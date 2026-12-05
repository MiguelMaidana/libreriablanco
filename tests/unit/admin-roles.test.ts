import { describe, expect, it, vi } from "vitest";
import { MENSAJE_ERROR_GENERICO, mensajeErrorAdmin } from "@/lib/content/admin";
import { cambiarEstadoRol, crearRol, editarRol, type DependenciasRoles } from "@/services/admin-roles";
import type { CodigoErrorAdmin, ContextoAdmin, RespuestaRpc } from "@/types/admin";

const ACTOR_ID = "aaaaaaaa-0000-4000-8000-0000000000a1";
const ROL_ID = "bbbbbbbb-0000-4000-8000-0000000000a1";

const actor: ContextoAdmin = {
  perfil: { id: ACTOR_ID, email: "sa@correo.example", nombre: "Super", rolId: "rol-sa", activo: true, debeCambiarContrasena: false },
  rolNombre: "Superadministrador",
  permisos: new Set(),
  esSuperadmin: true,
};

function crearDeps(respuesta: RespuestaRpc | ((funcion: string) => RespuestaRpc) = { ok: true, data: null }) {
  const llamadas: { funcion: string; argumentos: Record<string, unknown> }[] = [];
  const deps: DependenciasRoles = {
    rpc: vi.fn(async (funcion, argumentos) => {
      llamadas.push({ funcion, argumentos });
      return typeof respuesta === "function" ? respuesta(funcion) : respuesta;
    }),
    usuariosActivosDeRol: vi.fn(async () => [{ id: "u1", nombre: "Ana", email: "ana@correo.example" }]),
    registrarError: vi.fn(),
  };
  return { deps, llamadas };
}

describe("crearRol y editarRol", () => {
  it("crear llama a admin_create_role con el nombre y los permisos normalizados", async () => {
    const { deps, llamadas } = crearDeps();
    const resultado = await crearRol(actor, { nombre: "  Solo lectura ", permisos: ["PRODUCTS:EDIT"] }, deps);
    expect(resultado).toEqual({ tipo: "ok", mensaje: "Rol creado." });
    expect(llamadas[0]).toEqual({
      funcion: "admin_create_role",
      argumentos: { p_actor: ACTOR_ID, p_name: "Solo lectura", p_permissions: ["PRODUCTS:EDIT", "PRODUCTS:VIEW"] },
    });
  });

  it("valida antes de llamar a la base", async () => {
    const { deps, llamadas } = crearDeps();
    expect((await crearRol(actor, { nombre: "", permisos: [] }, deps)).tipo).toBe("campos");
    expect((await crearRol(actor, { nombre: "X", permisos: ["STOCK:VIEW"] }, deps)).tipo).toBe("campos");
    expect((await editarRol(actor, "no-es-uuid", { nombre: "X", permisos: [] }, deps)).tipo).toBe("error");
    expect(llamadas).toEqual([]);
  });

  it("CA-08: el nombre repetido se muestra junto al campo", async () => {
    const { deps } = crearDeps({ ok: false, codigo: "nombre_rol_duplicado" });
    expect(await crearRol(actor, { nombre: "Ventas", permisos: [] }, deps)).toEqual({
      tipo: "campos",
      errores: { nombre: "Ya existe un rol con ese nombre" },
    });
    expect(await editarRol(actor, ROL_ID, { nombre: "Ventas", permisos: [] }, deps)).toMatchObject({ tipo: "campos" });
  });

  it("CA-09: editar el rol del sistema se rechaza con su mensaje", async () => {
    const { deps } = crearDeps({ ok: false, codigo: "admin_rol_sistema" });
    expect(await editarRol(actor, ROL_ID, { nombre: "Otro", permisos: [] }, deps)).toEqual({
      tipo: "error",
      mensaje: mensajeErrorAdmin("admin_rol_sistema"),
      codigo: "admin_rol_sistema",
    });
  });

  it("traduce los rechazos de R11 y de permisos", async () => {
    for (const codigo of ["admin_rol_excede", "admin_propio", "admin_sin_permiso", "admin_no_encontrado"] as CodigoErrorAdmin[]) {
      const { deps } = crearDeps({ ok: false, codigo });
      expect(await editarRol(actor, ROL_ID, { nombre: "X", permisos: [] }, deps)).toMatchObject({ tipo: "error", codigo });
    }
    const { deps } = crearDeps({ ok: false, codigo: "admin_permisos_invalidos" });
    expect(await crearRol(actor, { nombre: "X", permisos: [] }, deps)).toMatchObject({ tipo: "campos" });
  });

  it("nunca lanza", async () => {
    const deps: DependenciasRoles = {
      rpc: vi.fn(async () => {
        throw new Error("fetch failed");
      }),
      usuariosActivosDeRol: vi.fn(async () => []),
      registrarError: vi.fn(),
    };
    expect(await crearRol(actor, { nombre: "X", permisos: [] }, deps)).toEqual({ tipo: "error", mensaje: MENSAJE_ERROR_GENERICO });
    expect(deps.registrarError).toHaveBeenCalled();
  });
});

describe("cambiarEstadoRol", () => {
  it("deshabilitar y rehabilitar", async () => {
    const { deps, llamadas } = crearDeps();
    expect(await cambiarEstadoRol(actor, ROL_ID, false, deps)).toEqual({ tipo: "ok", mensaje: "Rol deshabilitado." });
    expect(await cambiarEstadoRol(actor, ROL_ID, true, deps)).toEqual({ tipo: "ok", mensaje: "Rol rehabilitado." });
    expect(llamadas.map((llamada) => llamada.argumentos.p_active)).toEqual([false, true]);
  });

  it("CA-10: con usuarios activos devuelve el rechazo y la lista de esos usuarios", async () => {
    const { deps } = crearDeps({ ok: false, codigo: "admin_rol_con_usuarios" });
    const resultado = await cambiarEstadoRol(actor, ROL_ID, false, deps);
    expect(resultado).toEqual({
      tipo: "error",
      mensaje: "Primero pasá a estos usuarios a otro rol.",
      codigo: "admin_rol_con_usuarios",
      usuarios: [{ id: "u1", nombre: "Ana", email: "ana@correo.example" }],
    });
  });

  it("si no se puede leer la lista de usuarios igual devuelve el rechazo (lista vacía) y registra el error", async () => {
    const { deps } = crearDeps({ ok: false, codigo: "admin_rol_con_usuarios" });
    deps.usuariosActivosDeRol = vi.fn(async () => {
      throw new Error("base caída");
    });
    const resultado = await cambiarEstadoRol(actor, ROL_ID, false, deps);
    expect(resultado).toMatchObject({ tipo: "error", codigo: "admin_rol_con_usuarios", usuarios: [] });
    expect(deps.registrarError).toHaveBeenCalled();
  });

  it("el rol del sistema, el propio rol y los roles que exceden se rechazan con su mensaje", async () => {
    for (const codigo of ["admin_rol_sistema", "admin_propio", "admin_rol_excede"] as CodigoErrorAdmin[]) {
      const { deps } = crearDeps({ ok: false, codigo });
      expect(await cambiarEstadoRol(actor, ROL_ID, false, deps)).toMatchObject({ tipo: "error", codigo });
    }
  });

  it("entradas inválidas no llaman a la base", async () => {
    const { deps, llamadas } = crearDeps();
    expect((await cambiarEstadoRol(actor, "x", false, deps)).tipo).toBe("error");
    expect((await cambiarEstadoRol(actor, ROL_ID, "si", deps)).tipo).toBe("error");
    expect(llamadas).toEqual([]);
  });
});
