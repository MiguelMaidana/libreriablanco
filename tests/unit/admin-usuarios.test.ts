import { describe, expect, it, vi } from "vitest";
import { MENSAJE_ERROR_GENERICO, MENSAJE_TEMPORAL_ASIGNADA, MENSAJE_USUARIO_CREADO, mensajeErrorAdmin } from "@/lib/content/admin";
import {
  asignarContrasenaTemporal,
  cambiarEstadoUsuario,
  crearUsuario,
  editarUsuario,
  type DependenciasUsuarios,
} from "@/services/admin-usuarios";
import type { CodigoErrorAdmin, ContextoAdmin, RespuestaRpc } from "@/types/admin";

const ACTOR_ID = "aaaaaaaa-0000-4000-8000-0000000000a1";
const USUARIO_ID = "aaaaaaaa-0000-4000-8000-0000000000b1";
const CUENTA_ID = "aaaaaaaa-0000-4000-8000-0000000000c1";
const ROL_ID = "bbbbbbbb-0000-4000-8000-0000000000a1";
// Valor de prueba generado en tiempo de ejecución (no es una contraseña real).
const TEMPORAL = `t-${"9".repeat(10)}`;

const actor: ContextoAdmin = {
  perfil: { id: ACTOR_ID, email: "sa@correo.example", nombre: "Super", rolId: "rol-sa", activo: true, debeCambiarContrasena: false },
  rolNombre: "Superadministrador",
  permisos: new Set(["USERS_ROLES:CREATE"]),
  esSuperadmin: true,
};

type Llamada = { funcion: string; argumentos: Record<string, unknown> };

function crearDeps(
  cambios: {
    rpc?: (funcion: string, argumentos: Record<string, unknown>) => RespuestaRpc | Promise<RespuestaRpc>;
    crearCuenta?: DependenciasUsuarios["crearCuentaAuth"];
    borrar?: DependenciasUsuarios["borrarCuentaAuth"];
    cambiarContrasena?: DependenciasUsuarios["cambiarContrasenaAuth"];
  } = {},
) {
  const llamadas: Llamada[] = [];
  const orden: string[] = [];
  const deps: DependenciasUsuarios = {
    rpc: vi.fn(async (funcion, argumentos) => {
      llamadas.push({ funcion, argumentos });
      orden.push(`rpc:${funcion}`);
      return cambios.rpc ? cambios.rpc(funcion, argumentos) : { ok: true as const, data: null };
    }),
    crearCuentaAuth: vi.fn(async (email, contrasena) => {
      orden.push("auth:crear");
      return cambios.crearCuenta ? cambios.crearCuenta(email, contrasena) : { ok: true as const, id: CUENTA_ID };
    }),
    borrarCuentaAuth: vi.fn(async (id) => {
      orden.push("auth:borrar");
      if (cambios.borrar) await cambios.borrar(id);
    }),
    cambiarContrasenaAuth: vi.fn(async (id, contrasena) => {
      orden.push("auth:cambiar");
      if (cambios.cambiarContrasena) await cambios.cambiarContrasena(id, contrasena);
    }),
    registrarError: vi.fn(),
  };
  return { deps, llamadas, orden };
}

const altaValida = { nombre: "Ana Pérez", email: "Ana@Correo.example", rolId: ROL_ID, contrasenaTemporal: TEMPORAL };

describe("crearUsuario", () => {
  it("éxito: crea la cuenta de Auth, luego el perfil, y no devuelve ni registra la contraseña", async () => {
    const { deps, llamadas, orden } = crearDeps();
    const resultado = await crearUsuario(actor, altaValida, deps);
    expect(resultado).toEqual({ tipo: "ok", mensaje: MENSAJE_USUARIO_CREADO });
    expect(orden).toEqual(["auth:crear", "rpc:admin_create_user"]);
    expect(llamadas[0].argumentos).toEqual({
      p_actor: ACTOR_ID,
      p_user_id: CUENTA_ID,
      p_email: "ana@correo.example",
      p_full_name: "Ana Pérez",
      p_role_id: ROL_ID,
    });
    expect(JSON.stringify(resultado)).not.toContain(TEMPORAL);
    expect(JSON.stringify(llamadas)).not.toContain(TEMPORAL);
    expect(deps.registrarError).not.toHaveBeenCalled();
    expect(MENSAJE_USUARIO_CREADO).toMatch(/por fuera del sistema/);
  });

  it("valida antes de tocar nada", async () => {
    const { deps, orden } = crearDeps();
    const resultado = await crearUsuario(actor, { ...altaValida, contrasenaTemporal: "corta" }, deps);
    expect(resultado.tipo).toBe("campos");
    expect(orden).toEqual([]);
  });

  it("CA-11: email de una cuenta de Auth que ya existe (con o sin perfil): 'Ya existe un usuario con ese email' y no crea nada", async () => {
    const { deps, orden } = crearDeps({ crearCuenta: async () => ({ ok: false, codigo: "email_existente" }) });
    const resultado = await crearUsuario(actor, altaValida, deps);
    expect(resultado).toEqual({ tipo: "campos", errores: { email: "Ya existe un usuario con ese email" } });
    expect(orden).toEqual(["auth:crear"]);
  });

  it("CA-11: email repetido detectado por la base: mismo mensaje y se compensa la cuenta de Auth recién creada", async () => {
    const { deps, orden } = crearDeps({ rpc: () => ({ ok: false, codigo: "email_duplicado" }) });
    const resultado = await crearUsuario(actor, altaValida, deps);
    expect(resultado).toEqual({ tipo: "campos", errores: { email: "Ya existe un usuario con ese email" } });
    expect(orden).toEqual(["auth:crear", "rpc:admin_create_user", "auth:borrar"]);
    expect(deps.borrarCuentaAuth).toHaveBeenCalledWith(CUENTA_ID);
  });

  it("compensación: si falla el perfil (o la auditoría) se borra la cuenta de Auth y se puede reintentar con el mismo email", async () => {
    const cuentas = new Set<string>();
    const emails = new Set<string>();
    let perfilFalla = true;
    const { deps } = crearDeps({
      crearCuenta: async (email) => {
        if (emails.has(email)) return { ok: false, codigo: "email_existente" };
        emails.add(email);
        cuentas.add(CUENTA_ID);
        return { ok: true, id: CUENTA_ID };
      },
      borrar: async () => {
        cuentas.delete(CUENTA_ID);
        emails.clear();
      },
      rpc: () => (perfilFalla ? { ok: false, codigo: "desconocido" } : { ok: true, data: null }),
    });
    const primero = await crearUsuario(actor, altaValida, deps);
    expect(primero).toMatchObject({ tipo: "error", mensaje: MENSAJE_ERROR_GENERICO });
    expect(cuentas.size).toBe(0);
    perfilFalla = false;
    expect((await crearUsuario(actor, altaValida, deps)).tipo).toBe("ok");
  });

  it("si la compensación también falla, queda registrado (sin contraseñas) y el resultado sigue siendo amigable", async () => {
    const { deps } = crearDeps({
      rpc: () => ({ ok: false, codigo: "desconocido" }),
      borrar: async () => {
        throw new Error("Auth caído");
      },
    });
    const resultado = await crearUsuario(actor, altaValida, deps);
    expect(resultado.tipo).toBe("error");
    expect(deps.registrarError).toHaveBeenCalledTimes(1);
    expect(JSON.stringify((deps.registrarError as ReturnType<typeof vi.fn>).mock.calls)).not.toContain(TEMPORAL);
  });

  it("CA-16: traduce el rechazo de la base a su mensaje (rol que excede, solo superadministrador)", async () => {
    for (const codigo of ["admin_rol_excede", "admin_solo_superadmin", "admin_rol_inactivo", "admin_sin_permiso"] as CodigoErrorAdmin[]) {
      const { deps } = crearDeps({ rpc: () => ({ ok: false, codigo }) });
      const resultado = await crearUsuario(actor, altaValida, deps);
      expect(resultado).toEqual({ tipo: "error", mensaje: mensajeErrorAdmin(codigo), codigo });
    }
  });

  it("un fallo inesperado de Auth da el mensaje genérico y no crea el perfil", async () => {
    const { deps, orden } = crearDeps({ crearCuenta: async () => ({ ok: false, codigo: "otro" }) });
    expect(await crearUsuario(actor, altaValida, deps)).toEqual({ tipo: "error", mensaje: MENSAJE_ERROR_GENERICO });
    expect(orden).toEqual(["auth:crear"]);
  });

  it("nunca lanza", async () => {
    const { deps } = crearDeps({
      crearCuenta: async () => {
        throw new Error("fetch failed");
      },
    });
    expect((await crearUsuario(actor, altaValida, deps)).tipo).toBe("error");
    expect(deps.registrarError).toHaveBeenCalled();
  });
});

describe("asignarContrasenaTemporal", () => {
  const entrada = { contrasena: TEMPORAL };

  it("la auditoría va ANTES del cambio en Auth", async () => {
    const { deps, orden, llamadas } = crearDeps({ rpc: () => ({ ok: true, data: false }) });
    const resultado = await asignarContrasenaTemporal(actor, USUARIO_ID, entrada, deps);
    expect(resultado).toEqual({ tipo: "ok", mensaje: MENSAJE_TEMPORAL_ASIGNADA });
    expect(orden).toEqual(["rpc:admin_begin_temp_password", "auth:cambiar"]);
    expect(JSON.stringify(llamadas)).not.toContain(TEMPORAL);
    expect(JSON.stringify(resultado)).not.toContain(TEMPORAL);
  });

  it("si Auth falla, se revierte la marca con la marca anterior y queda la entrada de compensación", async () => {
    const { deps, orden, llamadas } = crearDeps({
      rpc: (funcion) => (funcion === "admin_begin_temp_password" ? { ok: true, data: false } : { ok: true, data: null }),
      cambiarContrasena: async () => {
        throw new Error("Auth caído");
      },
    });
    const resultado = await asignarContrasenaTemporal(actor, USUARIO_ID, entrada, deps);
    expect(resultado).toEqual({ tipo: "error", mensaje: MENSAJE_ERROR_GENERICO });
    expect(orden).toEqual(["rpc:admin_begin_temp_password", "auth:cambiar", "rpc:admin_revert_password_flag"]);
    expect(llamadas[1].argumentos).toEqual({ p_actor: ACTOR_ID, p_user_id: USUARIO_ID, p_previous: false });
    expect(JSON.stringify((deps.registrarError as ReturnType<typeof vi.fn>).mock.calls)).not.toContain(TEMPORAL);
  });

  it("si la compensación también falla, la marca queda activa (lado seguro) y se registra", async () => {
    const { deps } = crearDeps({
      rpc: (funcion) => (funcion === "admin_begin_temp_password" ? { ok: true, data: true } : { ok: false, codigo: "desconocido" }),
      cambiarContrasena: async () => {
        throw new Error("Auth caído");
      },
    });
    const resultado = await asignarContrasenaTemporal(actor, USUARIO_ID, entrada, deps);
    expect(resultado.tipo).toBe("error");
    expect(deps.registrarError).toHaveBeenCalledTimes(2);
  });

  it("CA-14: sobre uno mismo la base rechaza (admin_propio) y no se toca Auth", async () => {
    const { deps, orden } = crearDeps({ rpc: () => ({ ok: false, codigo: "admin_propio" }) });
    const resultado = await asignarContrasenaTemporal(actor, ACTOR_ID, entrada, deps);
    expect(resultado).toEqual({ tipo: "error", mensaje: mensajeErrorAdmin("admin_propio"), codigo: "admin_propio" });
    expect(orden).toEqual(["rpc:admin_begin_temp_password"]);
  });

  it("rechazos de R11 se traducen y no tocan Auth", async () => {
    for (const codigo of ["admin_usuario_excede", "admin_solo_superadmin", "admin_sin_permiso"] as CodigoErrorAdmin[]) {
      const { deps, orden } = crearDeps({ rpc: () => ({ ok: false, codigo }) });
      expect(await asignarContrasenaTemporal(actor, USUARIO_ID, entrada, deps)).toMatchObject({ tipo: "error", codigo });
      expect(orden).toEqual(["rpc:admin_begin_temp_password"]);
    }
  });

  it("valida la contraseña (8 a 72 bytes) y el id antes de tocar nada", async () => {
    const { deps, orden } = crearDeps();
    expect((await asignarContrasenaTemporal(actor, USUARIO_ID, { contrasena: "corta" }, deps)).tipo).toBe("campos");
    expect((await asignarContrasenaTemporal(actor, "no-es-uuid", entrada, deps)).tipo).toBe("error");
    expect(orden).toEqual([]);
  });
});

describe("editarUsuario y cambiarEstadoUsuario", () => {
  it("editar llama a admin_update_user con nombre y rol (sin email)", async () => {
    const { deps, llamadas } = crearDeps();
    const resultado = await editarUsuario(actor, USUARIO_ID, { nombre: " Ana ", rolId: ROL_ID, email: "otro@correo.example" }, deps);
    expect(resultado.tipo).toBe("ok");
    expect(llamadas[0]).toEqual({
      funcion: "admin_update_user",
      argumentos: { p_actor: ACTOR_ID, p_user_id: USUARIO_ID, p_full_name: "Ana", p_role_id: ROL_ID },
    });
  });

  it("editar traduce los rechazos (R11, propio rol)", async () => {
    for (const codigo of ["admin_usuario_excede", "admin_propio", "admin_rol_excede", "admin_solo_superadmin"] as CodigoErrorAdmin[]) {
      const { deps } = crearDeps({ rpc: () => ({ ok: false, codigo }) });
      expect(await editarUsuario(actor, USUARIO_ID, { nombre: "Ana", rolId: ROL_ID }, deps)).toMatchObject({ tipo: "error", codigo });
    }
  });

  it("deshabilitar y rehabilitar (con o sin rol)", async () => {
    const { deps, llamadas } = crearDeps();
    expect(await cambiarEstadoUsuario(actor, USUARIO_ID, { activo: false }, deps)).toMatchObject({ tipo: "ok", mensaje: "Usuario deshabilitado." });
    expect(await cambiarEstadoUsuario(actor, USUARIO_ID, { activo: true, rolId: ROL_ID }, deps)).toMatchObject({
      tipo: "ok",
      mensaje: "Usuario rehabilitado.",
    });
    expect(llamadas.map((llamada) => llamada.argumentos.p_active)).toEqual([false, true]);
    expect(llamadas[1].argumentos.p_role_id).toBe(ROL_ID);
  });

  it("CA-15: el rechazo del último superadministrador llega con su mensaje", async () => {
    const { deps } = crearDeps({ rpc: () => ({ ok: false, codigo: "admin_ultimo_superadmin" }) });
    expect(await cambiarEstadoUsuario(actor, USUARIO_ID, { activo: false }, deps)).toEqual({
      tipo: "error",
      mensaje: mensajeErrorAdmin("admin_ultimo_superadmin"),
      codigo: "admin_ultimo_superadmin",
    });
  });

  it("cada código de error tiene un mensaje amigable en español y los desconocidos usan el genérico", () => {
    expect(mensajeErrorAdmin("admin_rol_excede")).toMatch(/permisos que vos no tenés/);
    expect(mensajeErrorAdmin("inventado")).toBe(MENSAJE_ERROR_GENERICO);
    expect(mensajeErrorAdmin(undefined)).toBe(MENSAJE_ERROR_GENERICO);
  });
});
