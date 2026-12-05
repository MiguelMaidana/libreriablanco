import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { decidirRutaAdmin, RUTAS_ADMIN, tieneCookieDeSesion } from "@/lib/auth/rutas";

const raiz = resolve(__dirname, "../..");

describe("tieneCookieDeSesion", () => {
  it("reconoce la cookie de sesión de Supabase", () => {
    expect(tieneCookieDeSesion(["sb-127-auth-token"])).toBe(true);
  });

  it("reconoce la cookie fragmentada (.0, .1...)", () => {
    expect(tieneCookieDeSesion(["otra", "sb-abcdef-auth-token.0", "sb-abcdef-auth-token.1"])).toBe(true);
  });

  it("sin cookies de sesión (u otras cookies) da falso", () => {
    expect(tieneCookieDeSesion([])).toBe(false);
    expect(tieneCookieDeSesion(["theme", "sb-abc-auth-token-code-verifier", "carrito"])).toBe(false);
  });
});

describe("decidirRutaAdmin (CA-02)", () => {
  it("sin cookie, /admin y sus rutas van al login", () => {
    for (const ruta of ["/admin", "/admin/usuarios", "/admin/roles", "/admin/usuarios/nuevo", "/admin/cambiar-contrasena", "/admin/no-existe"]) {
      expect(decidirRutaAdmin(ruta, false), ruta).toBe("ir-a-login");
    }
  });

  it("/admin/login siempre continúa (con o sin cookie, con o sin barra final)", () => {
    expect(decidirRutaAdmin("/admin/login", false)).toBe("continuar");
    expect(decidirRutaAdmin("/admin/login", true)).toBe("continuar");
    expect(decidirRutaAdmin("/admin/login/", false)).toBe("continuar");
  });

  it("/admin/salir continúa: decide el servidor (sin sesión redirige al login)", () => {
    expect(decidirRutaAdmin("/admin/salir", false)).toBe("continuar");
  });

  it("con cookie continúa: la autorización real la hace cada página y cada acción", () => {
    expect(decidirRutaAdmin("/admin", true)).toBe("continuar");
    expect(decidirRutaAdmin("/admin/usuarios", true)).toBe("continuar");
  });

  it("las rutas son las esperadas", () => {
    expect(RUTAS_ADMIN).toEqual({
      inicio: "/admin",
      login: "/admin/login",
      cambiarContrasena: "/admin/cambiar-contrasena",
      salir: "/admin/salir",
    });
  });
});

describe("proxy.ts (CA-02)", () => {
  const proxy = readFileSync(join(raiz, "proxy.ts"), "utf8");

  it("declara el matcher como constante y solo para /admin", () => {
    expect(proxy).toMatch(/export const config\s*=\s*\{\s*matcher:\s*\["\/admin\/:path\*"\]\s*\}/);
  });

  it("exporta la función proxy y no configura el runtime", () => {
    expect(proxy).toMatch(/export async function proxy\(/);
    expect(proxy).not.toMatch(/runtime\s*:/);
  });
});
