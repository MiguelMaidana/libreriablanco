import { describe, expect, it } from "vitest";
import {
  validarAsignacionTemporal,
  validarCambioContrasena,
  validarCambioEstado,
  validarContrasenaTemporal,
  validarLogin,
  validarRol,
  validarUsuarioEdicion,
  validarUsuarioNuevo,
} from "@/lib/validations/admin";

const UUID = "11111111-1111-4111-8111-111111111111";

function errores(resultado: { ok: boolean; errores?: Record<string, string> }): Record<string, string> {
  if (resultado.ok) throw new Error("se esperaba un rechazo");
  return resultado.errores ?? {};
}

describe("validarLogin", () => {
  it("acepta un email válido (normalizado) y una contraseña", () => {
    const resultado = validarLogin({ email: " Ana@Correo.EXAMPLE ", contrasena: "lo-que-sea" });
    expect(resultado).toEqual({ ok: true, datos: { email: "ana@correo.example", contrasena: "lo-que-sea" } });
  });

  it("rechaza campos vacíos o con tipo incorrecto, sin lanzar", () => {
    expect(Object.keys(errores(validarLogin({ email: "", contrasena: "" }))).sort()).toEqual(["contrasena", "email"]);
    expect(errores(validarLogin({ email: 5, contrasena: {} }))).toHaveProperty("email");
    for (const valor of [null, undefined, "x", [], 3]) {
      expect(validarLogin(valor).ok).toBe(false);
    }
  });

  it("no recorta ni modifica la contraseña", () => {
    const resultado = validarLogin({ email: "ana@correo.example", contrasena: "  con espacios  " });
    expect(resultado.ok && resultado.datos.contrasena).toBe("  con espacios  ");
  });
});

describe("contraseña (mínimo 8 caracteres, máximo 72 bytes UTF-8)", () => {
  const cambio = (nueva: string, repeticion: string = nueva) => validarCambioContrasena({ nueva, repeticion });

  it("7 caracteres se rechazan y 8 se aceptan", () => {
    expect(errores(cambio("a".repeat(7))).nueva).toMatch(/al menos 8/);
    expect(cambio("a".repeat(8)).ok).toBe(true);
  });

  it("72 bytes ASCII se aceptan y 73 se rechazan", () => {
    expect(cambio("a".repeat(72)).ok).toBe(true);
    expect(errores(cambio("a".repeat(73))).nueva).toMatch(/72 bytes/);
  });

  it("el límite es en bytes: 36 ñ (72 bytes) se aceptan y 37 ñ (74 bytes, 37 caracteres) se rechazan", () => {
    expect(cambio("ñ".repeat(36)).ok).toBe(true);
    expect(errores(cambio("ñ".repeat(37))).nueva).toMatch(/72 bytes/);
  });

  it("la repetición tiene que ser igual", () => {
    expect(errores(cambio("contrasena-1", "contrasena-2")).repeticion).toMatch(/iguales/);
  });

  it("entradas que no son objeto o sin datos se rechazan", () => {
    expect(errores(validarCambioContrasena(null))).toHaveProperty("general");
    expect(errores(validarCambioContrasena({}))).toHaveProperty("nueva");
  });

  it("la contraseña temporal tiene los mismos límites", () => {
    expect(validarContrasenaTemporal("a".repeat(7)).ok).toBe(false);
    expect(validarContrasenaTemporal("a".repeat(8)).ok).toBe(true);
    expect(validarContrasenaTemporal("a".repeat(72)).ok).toBe(true);
    expect(validarContrasenaTemporal("a".repeat(73)).ok).toBe(false);
    expect(validarContrasenaTemporal("ñ".repeat(36)).ok).toBe(true);
    expect(validarContrasenaTemporal("ñ".repeat(37)).ok).toBe(false);
    expect(validarContrasenaTemporal(12345678).ok).toBe(false);
    expect(validarAsignacionTemporal({ contrasena: "a".repeat(8) }).ok).toBe(true);
    expect(validarAsignacionTemporal({ contrasena: "corta" }).ok).toBe(false);
  });
});

describe("validarRol", () => {
  it("acepta nombre y permisos, normaliza Ver y ordena", () => {
    const resultado = validarRol({ nombre: "  Solo lectura  ", permisos: ["PRODUCTS:EDIT", "ORDERS:VIEW"] });
    expect(resultado).toEqual({
      ok: true,
      datos: { nombre: "Solo lectura", permisos: ["ORDERS:VIEW", "PRODUCTS:EDIT", "PRODUCTS:VIEW"] },
    });
  });

  it("rechaza el nombre vacío o de más de 60 caracteres", () => {
    expect(errores(validarRol({ nombre: "   ", permisos: [] })).nombre).toBeDefined();
    expect(errores(validarRol({ nombre: "n".repeat(61), permisos: [] })).nombre).toMatch(/máximo 60/);
    expect(validarRol({ nombre: "n".repeat(60), permisos: [] }).ok).toBe(true);
  });

  it("un rol sin permisos es válido", () => {
    expect(validarRol({ nombre: "Sin permisos", permisos: [] }).ok).toBe(true);
  });

  it("rechaza permisos fuera del catálogo o con un tipo incorrecto", () => {
    expect(errores(validarRol({ nombre: "X", permisos: ["STOCK:VIEW"] }))).toHaveProperty("permisos");
    expect(errores(validarRol({ nombre: "X", permisos: "PRODUCTS:VIEW" }))).toHaveProperty("permisos");
    expect(errores(validarRol({ nombre: "X", permisos: [5] }))).toHaveProperty("permisos");
    expect(errores(validarRol({ nombre: "X" }))).toHaveProperty("permisos");
  });

  it("entradas que no son objeto", () => {
    for (const valor of [null, undefined, "x", [], 3]) expect(validarRol(valor).ok).toBe(false);
  });
});

describe("validarUsuarioNuevo", () => {
  const base = { nombre: "Ana Pérez", email: "Ana@Correo.example", rolId: UUID, contrasenaTemporal: "temporal-1234" };

  it("acepta datos válidos y normaliza el email", () => {
    expect(validarUsuarioNuevo(base)).toEqual({
      ok: true,
      datos: { nombre: "Ana Pérez", email: "ana@correo.example", rolId: UUID, contrasenaTemporal: "temporal-1234" },
    });
  });

  it("rechaza email inválido, rol que no es uuid, nombre vacío o largo y contraseña corta", () => {
    expect(errores(validarUsuarioNuevo({ ...base, email: "sin-arroba" }))).toHaveProperty("email");
    expect(errores(validarUsuarioNuevo({ ...base, rolId: "no-es-uuid" }))).toHaveProperty("rolId");
    expect(errores(validarUsuarioNuevo({ ...base, nombre: "" }))).toHaveProperty("nombre");
    expect(errores(validarUsuarioNuevo({ ...base, nombre: "n".repeat(81) })).nombre).toMatch(/máximo 80/);
    expect(errores(validarUsuarioNuevo({ ...base, contrasenaTemporal: "corta" }))).toHaveProperty("contrasenaTemporal");
  });

  it("entradas que no son objeto", () => {
    for (const valor of [null, undefined, "x", [], 3]) expect(validarUsuarioNuevo(valor).ok).toBe(false);
  });
});

describe("validarUsuarioEdicion y validarCambioEstado", () => {
  it("edición: nombre y rol; el email que llegue se ignora", () => {
    const resultado = validarUsuarioEdicion({ nombre: "Ana", rolId: UUID, email: "otro@correo.example" });
    expect(resultado).toEqual({ ok: true, datos: { nombre: "Ana", rolId: UUID } });
    expect(validarUsuarioEdicion({ nombre: "", rolId: UUID }).ok).toBe(false);
    expect(validarUsuarioEdicion({ nombre: "Ana", rolId: "x" }).ok).toBe(false);
  });

  it("estado: activo booleano y rol opcional uuid", () => {
    expect(validarCambioEstado({ activo: false })).toEqual({ ok: true, datos: { activo: false, rolId: null } });
    expect(validarCambioEstado({ activo: true, rolId: UUID })).toEqual({ ok: true, datos: { activo: true, rolId: UUID } });
    expect(validarCambioEstado({ activo: "si" }).ok).toBe(false);
    expect(validarCambioEstado({ activo: true, rolId: "x" }).ok).toBe(false);
    expect(validarCambioEstado(null).ok).toBe(false);
  });
});
