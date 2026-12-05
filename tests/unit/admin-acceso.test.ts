import { describe, expect, it, vi } from "vitest";
import {
  MENSAJE_CREDENCIALES_INCORRECTAS,
  MENSAJE_ERROR_TRANSITORIO,
  MENSAJE_LIMITE_DE_INTENTOS,
  MENSAJE_SIN_ACCESO,
  mensajeCambioContrasena,
} from "@/lib/content/admin";
import {
  completarCambioContrasena,
  decidirSalida,
  evaluarGuardaAccion,
  iniciarSesion,
  resolverContexto,
  type DependenciasAcceso,
} from "@/services/admin-acceso";
import type { ContextoAdmin } from "@/types/admin";

const ID = "aaaaaaaa-0000-4000-8000-000000000001";
const CONTRASENA_DE_PRUEBA = "x".repeat(12);

function contexto(cambios: Partial<ContextoAdmin["perfil"]> = {}): ContextoAdmin {
  return {
    perfil: { id: ID, email: "ana@correo.example", nombre: "Ana", rolId: "rol-1", activo: true, debeCambiarContrasena: false, ...cambios },
    rolNombre: "Superadministrador",
    permisos: new Set(["USERS_ROLES:VIEW"]),
    esSuperadmin: true,
  };
}

function crearDeps(cambios: Partial<DependenciasAcceso> = {}) {
  const deps: DependenciasAcceso = {
    iniciarSesionAuth: vi.fn(async () => ({ ok: true as const, usuarioId: ID })),
    cerrarSesion: vi.fn(async () => undefined),
    leerContexto: vi.fn(async () => contexto()),
    actualizarContrasena: vi.fn(async () => ({ ok: true as const })),
    completarCambioEnBase: vi.fn(async () => undefined),
    registrarError: vi.fn(),
    ...cambios,
  };
  return deps;
}

describe("iniciarSesion", () => {
  const entrada = { email: "ana@correo.example", contrasena: CONTRASENA_DE_PRUEBA };

  it("valida antes de llamar a Auth", async () => {
    const deps = crearDeps();
    const resultado = await iniciarSesion({ email: "", contrasena: "" }, deps);
    expect(resultado.tipo).toBe("campos");
    expect(deps.iniciarSesionAuth).not.toHaveBeenCalled();
  });

  it("CA-03: email inexistente y contraseña errónea dan EXACTAMENTE el mismo texto", async () => {
    const emailInexistente = crearDeps({ iniciarSesionAuth: vi.fn(async () => ({ ok: false as const, codigo: "credenciales" as const })) });
    const contrasenaErronea = crearDeps({ iniciarSesionAuth: vi.fn(async () => ({ ok: false as const, codigo: "credenciales" as const })) });
    const a = await iniciarSesion(entrada, emailInexistente);
    const b = await iniciarSesion({ ...entrada, email: "otra@correo.example" }, contrasenaErronea);
    expect(a).toEqual({ tipo: "error", mensaje: "Email o contraseña incorrectos" });
    expect(b).toEqual(a);
    expect(MENSAJE_CREDENCIALES_INCORRECTAS).toBe("Email o contraseña incorrectos");
    expect(emailInexistente.leerContexto).not.toHaveBeenCalled();
  });

  it("CA-03: el límite de intentos tiene su propio mensaje", async () => {
    const deps = crearDeps({ iniciarSesionAuth: vi.fn(async () => ({ ok: false as const, codigo: "limite" as const })) });
    expect(await iniciarSesion(entrada, deps)).toEqual({ tipo: "error", mensaje: MENSAJE_LIMITE_DE_INTENTOS });
  });

  it("CA-05: sin perfil, cierra la sesión y muestra el mensaje de RF-04", async () => {
    const deps = crearDeps({ leerContexto: vi.fn(async () => null) });
    expect(await iniciarSesion(entrada, deps)).toEqual({ tipo: "error", mensaje: MENSAJE_SIN_ACCESO });
    expect(deps.cerrarSesion).toHaveBeenCalledTimes(1);
  });

  it("CA-05: con el perfil deshabilitado, cierra la sesión y muestra el mensaje de RF-04", async () => {
    const deps = crearDeps({ leerContexto: vi.fn(async () => contexto({ activo: false })) });
    expect(await iniciarSesion(entrada, deps)).toEqual({ tipo: "error", mensaje: MENSAJE_SIN_ACCESO });
    expect(deps.cerrarSesion).toHaveBeenCalledTimes(1);
  });

  it("CA-06: con la contraseña temporal pendiente va a cambiarla", async () => {
    const deps = crearDeps({ leerContexto: vi.fn(async () => contexto({ debeCambiarContrasena: true })) });
    expect(await iniciarSesion(entrada, deps)).toEqual({ tipo: "ok", destino: "cambiar-contrasena" });
    expect(deps.cerrarSesion).not.toHaveBeenCalled();
  });

  it("perfil activo sin temporal: va al inicio", async () => {
    expect(await iniciarSesion(entrada, crearDeps())).toEqual({ tipo: "ok", destino: "inicio" });
  });

  it("si la lectura del perfil FALLA (base o red) muestra el mensaje transitorio y NO cierra la sesión", async () => {
    const deps = crearDeps({
      leerContexto: vi.fn(async () => {
        throw new Error("fetch failed");
      }),
    });
    expect(await iniciarSesion(entrada, deps)).toEqual({ tipo: "error", mensaje: MENSAJE_ERROR_TRANSITORIO });
    expect(deps.cerrarSesion).not.toHaveBeenCalled();
    expect(deps.registrarError).toHaveBeenCalled();
  });

  it("nunca lanza: un error inesperado de Auth da el mensaje genérico", async () => {
    const deps = crearDeps({
      iniciarSesionAuth: vi.fn(async () => {
        throw new Error("caído");
      }),
    });
    const resultado = await iniciarSesion(entrada, deps);
    expect(resultado.tipo).toBe("error");
    expect(deps.registrarError).toHaveBeenCalled();
  });
});

describe("resolverContexto", () => {
  it("sin sesión", async () => {
    expect(await resolverContexto(null, crearDeps())).toEqual({ tipo: "sin-sesion" });
  });

  it("perfil ausente: sin-acceso", async () => {
    expect(await resolverContexto({ id: ID }, crearDeps({ leerContexto: vi.fn(async () => null) }))).toEqual({ tipo: "sin-acceso" });
  });

  it("perfil deshabilitado: sin-acceso", async () => {
    const deps = crearDeps({ leerContexto: vi.fn(async () => contexto({ activo: false })) });
    expect(await resolverContexto({ id: ID }, deps)).toEqual({ tipo: "sin-acceso" });
  });

  it("temporal pendiente: cambio-pendiente", async () => {
    const deps = crearDeps({ leerContexto: vi.fn(async () => contexto({ debeCambiarContrasena: true })) });
    expect((await resolverContexto({ id: ID }, deps)).tipo).toBe("cambio-pendiente");
  });

  it("perfil activo: ok con el contexto", async () => {
    const estado = await resolverContexto({ id: ID }, crearDeps());
    expect(estado.tipo).toBe("ok");
    if (estado.tipo === "ok") expect(estado.contexto.perfil.id).toBe(ID);
  });

  it("la lectura que lanza da `error` (NO sin-acceso) y se registra sin datos personales", async () => {
    const registrarError = vi.fn();
    const deps = crearDeps({
      registrarError,
      leerContexto: vi.fn(async () => {
        throw new Error("No se pudo leer el perfil (57P01)");
      }),
    });
    expect(await resolverContexto({ id: ID }, deps)).toEqual({ tipo: "error" });
    expect(registrarError).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(registrarError.mock.calls)).not.toContain("ana@correo.example");
  });
});

describe("decidirSalida (/admin/salir)", () => {
  const ok = { tipo: "ok" as const, contexto: contexto() };
  const temporal = { tipo: "cambio-pendiente" as const, contexto: contexto({ debeCambiarContrasena: true }) };

  it("con perfil activo (con o sin temporal) NUNCA cierra la sesión", () => {
    expect(decidirSalida(ok)).toBe("ir-a-inicio");
    expect(decidirSalida(temporal)).toBe("ir-a-inicio");
  });

  it("no hay forma de pasarle un motivo: la decisión depende solo del estado verificado", () => {
    expect(decidirSalida.length).toBe(1);
    // Aunque alguien agregue un "motivo" falso a lo que le pasa, con perfil activo sigue sin cerrar.
    const conMotivoFalso = { ...ok, motivo: "sin-acceso" } as typeof ok;
    expect(decidirSalida(conMotivoFalso)).toBe("ir-a-inicio");
  });

  it("con el perfil ausente o deshabilitado sí cierra la sesión", () => {
    expect(decidirSalida({ tipo: "sin-acceso" })).toBe("cerrar-sesion");
  });

  it("sin sesión va al login", () => {
    expect(decidirSalida({ tipo: "sin-sesion" })).toBe("ir-a-login");
  });

  it("con error (falla transitoria) devuelve `error`: no cierra la sesión", () => {
    expect(decidirSalida({ tipo: "error" })).toBe("error");
  });
});

describe("evaluarGuardaAccion (guarda de las Server Actions)", () => {
  it("con `error` devuelve el mensaje amigable y no cierra la sesión ni redirige a /admin/salir", () => {
    const guarda = evaluarGuardaAccion({ tipo: "error" });
    expect(guarda).toEqual({
      tipo: "resultado",
      resultado: { tipo: "error", mensaje: MENSAJE_ERROR_TRANSITORIO, codigo: "verificacion-transitoria" },
    });
  });

  it("sin sesión redirige al login; sin acceso, a /admin/salir (que verifica antes de cerrar)", () => {
    expect(evaluarGuardaAccion({ tipo: "sin-sesion" })).toEqual({ tipo: "resultado", resultado: { tipo: "redirigir", destino: "/admin/login" } });
    expect(evaluarGuardaAccion({ tipo: "sin-acceso" })).toEqual({ tipo: "resultado", resultado: { tipo: "redirigir", destino: "/admin/salir" } });
  });

  it("con temporal pendiente solo pasa si la acción lo permite expresamente", () => {
    const estado = { tipo: "cambio-pendiente" as const, contexto: contexto({ debeCambiarContrasena: true }) };
    expect(evaluarGuardaAccion(estado)).toEqual({
      tipo: "resultado",
      resultado: { tipo: "redirigir", destino: "/admin/cambiar-contrasena" },
    });
    expect(evaluarGuardaAccion(estado, { permitirTemporal: true }).tipo).toBe("ok");
  });

  it("con perfil activo devuelve el contexto", () => {
    expect(evaluarGuardaAccion({ tipo: "ok", contexto: contexto() }).tipo).toBe("ok");
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Cambio obligatorio de contraseña (RN-10, CA-06, R9) con un almacén falso: { contraseñaVigente, marcaTemporal, auditoría }
// ---------------------------------------------------------------------------------------------------------------------

const TEMPORAL = "temporal-0001";

type Almacen = { vigente: string; marcaTemporal: boolean; auditoria: string[] };

type Fallas = { auth?: "same" | "otro" | "lanza"; base?: boolean };

function crearAlmacen(fallas: Fallas = {}) {
  const almacen: Almacen = { vigente: TEMPORAL, marcaTemporal: true, auditoria: [] };
  const llamadasBase = vi.fn();
  const deps = {
    actualizarContrasena: vi.fn(async (nueva: string) => {
      if (fallas.auth === "lanza") throw new Error("red caída");
      if (fallas.auth === "otro") return { ok: false as const, codigo: "unexpected_failure" };
      if (fallas.auth === "same" || nueva === almacen.vigente) return { ok: false as const, codigo: "same_password" };
      almacen.vigente = nueva;
      return { ok: true as const };
    }),
    completarCambioEnBase: vi.fn(async () => {
      llamadasBase();
      if (fallas.base) throw new Error("base caída");
      almacen.marcaTemporal = false;
      almacen.auditoria.push("USER_PASSWORD_CHANGED");
    }),
    registrarError: vi.fn(),
  };
  return { almacen, deps, llamadasBase };
}

describe("completarCambioContrasena", () => {
  const NUEVA = "nueva-clave-1";

  it("(i) valida: 7 caracteres y repetición distinta no tocan Auth ni la base", async () => {
    const { deps, almacen } = crearAlmacen();
    expect((await completarCambioContrasena({ nueva: "corta12", repeticion: "corta12" }, ID, deps)).tipo).toBe("campos");
    expect((await completarCambioContrasena({ nueva: NUEVA, repeticion: "otra-cosa-1" }, ID, deps)).tipo).toBe("campos");
    expect(deps.actualizarContrasena).not.toHaveBeenCalled();
    expect(almacen.marcaTemporal).toBe(true);
  });

  it("(ii) si Auth falla con same_password no se llama a la base: la marca sigue activa y no hay auditoría", async () => {
    const { deps, almacen, llamadasBase } = crearAlmacen();
    const resultado = await completarCambioContrasena({ nueva: TEMPORAL, repeticion: TEMPORAL }, ID, deps);
    expect(resultado).toMatchObject({ tipo: "error", codigo: "same_password" });
    expect(llamadasBase).not.toHaveBeenCalled();
    expect(almacen).toEqual({ vigente: TEMPORAL, marcaTemporal: true, auditoria: [] });
  });

  it("(ii) si Auth falla por otra causa (o lanza) tampoco se llama a la base", async () => {
    for (const auth of ["otro", "lanza"] as const) {
      const { deps, almacen, llamadasBase } = crearAlmacen({ auth });
      const resultado = await completarCambioContrasena({ nueva: NUEVA, repeticion: NUEVA }, ID, deps);
      expect(resultado.tipo).toBe("error");
      expect(llamadasBase).not.toHaveBeenCalled();
      expect(almacen.marcaTemporal).toBe(true);
      expect(almacen.auditoria).toEqual([]);
    }
  });

  it("(iii) Auth funciona y la base falla: la marca SIGUE activa, devuelve cambio-no-registrado y registra el error sin contraseñas", async () => {
    const { deps, almacen } = crearAlmacen({ base: true });
    const resultado = await completarCambioContrasena({ nueva: NUEVA, repeticion: NUEVA }, ID, deps);
    expect(resultado).toMatchObject({ tipo: "error", codigo: "cambio-no-registrado" });
    expect(almacen.marcaTemporal).toBe(true);
    expect(almacen.vigente).toBe(NUEVA);
    expect(almacen.auditoria).toEqual([]);
    expect(deps.registrarError).toHaveBeenCalled();
    const registrado = JSON.stringify(deps.registrarError.mock.calls);
    expect(registrado).not.toContain(NUEVA);
    expect(registrado).not.toContain(TEMPORAL);
  });

  it("(iv) éxito: marca apagada y una auditoría", async () => {
    const { deps, almacen } = crearAlmacen();
    expect(await completarCambioContrasena({ nueva: NUEVA, repeticion: NUEVA }, ID, deps)).toEqual({ tipo: "ok" });
    expect(almacen).toEqual({ vigente: NUEVA, marcaTemporal: false, auditoria: ["USER_PASSWORD_CHANGED"] });
  });

  it("(v) propiedad sobre todas las combinaciones de fallo: nunca 'temporal vigente con marca apagada' ni auditoría de un cambio que no ocurrió", async () => {
    const opcionesAuth: Fallas["auth"][] = [undefined, "same", "otro", "lanza"];
    const opcionesBase = [false, true];
    for (const auth of opcionesAuth) {
      for (const base of opcionesBase) {
        for (const nueva of [NUEVA, TEMPORAL]) {
          const { deps, almacen } = crearAlmacen({ auth, base });
          await completarCambioContrasena({ nueva, repeticion: nueva }, ID, deps);
          const temporalVigenteConMarcaApagada = almacen.vigente === TEMPORAL && !almacen.marcaTemporal;
          const auditoriaSinCambio = almacen.auditoria.length > 0 && almacen.vigente === TEMPORAL;
          expect(temporalVigenteConMarcaApagada, `auth=${auth} base=${base} nueva=${nueva}`).toBe(false);
          expect(auditoriaSinCambio, `auth=${auth} base=${base} nueva=${nueva}`).toBe(false);
          expect(almacen.auditoria.length <= 1).toBe(true);
        }
      }
    }
  });

  it("(vi) reintento del peor caso: reenviar la misma contraseña da same_password y el texto específico", async () => {
    const { deps, almacen } = crearAlmacen({ base: true });
    const primero = await completarCambioContrasena({ nueva: NUEVA, repeticion: NUEVA }, ID, deps);
    expect(primero).toMatchObject({ codigo: "cambio-no-registrado" });
    const segundo = await completarCambioContrasena({ nueva: NUEVA, repeticion: NUEVA }, ID, deps);
    expect(segundo).toMatchObject({ tipo: "error", codigo: "same_password" });
    // Reenviar la misma contraseña NO apaga la marca: nadie puede "terminar" el cambio reenviando lo mismo.
    expect(almacen.marcaTemporal).toBe(true);

    expect(mensajeCambioContrasena("same_password", true)).toBe(
      "Esa contraseña ya quedó guardada en tu intento anterior. Elegí otra contraseña distinta para terminar el cambio.",
    );
    expect(mensajeCambioContrasena("same_password", false)).toBe("La contraseña nueva tiene que ser distinta de la temporal.");
    expect(mensajeCambioContrasena("cambio-no-registrado", false)).toMatch(/se guardó, pero no pudimos terminar el cambio/);
    expect(mensajeCambioContrasena("cambio-no-registrado", true)).toMatch(/se guardó, pero no pudimos terminar el cambio/);
  });

  it("(vii) el reintento con una contraseña distinta completa el cambio (marca apagada y auditoría)", async () => {
    const fallas: Fallas = { base: true };
    const { deps, almacen } = crearAlmacen(fallas);
    await completarCambioContrasena({ nueva: NUEVA, repeticion: NUEVA }, ID, deps);
    fallas.base = false;
    const otra = "otra-clave-22";
    expect(await completarCambioContrasena({ nueva: otra, repeticion: otra }, ID, deps)).toEqual({ tipo: "ok" });
    expect(almacen).toEqual({ vigente: otra, marcaTemporal: false, auditoria: ["USER_PASSWORD_CHANGED"] });
  });
});
