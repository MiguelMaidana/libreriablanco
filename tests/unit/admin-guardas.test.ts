import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const raiz = resolve(__dirname, "../..");
const leer = (ruta: string) => readFileSync(join(raiz, ruta), "utf8");
const archivosDe = (carpeta: string): string[] => readdirSync(join(raiz, carpeta), { withFileTypes: true }).flatMap((entrada) => {
  const ruta = join(carpeta, entrada.name);
  return entrada.isDirectory() ? archivosDe(ruta) : [ruta];
});

describe("guardas del panel administrativo", () => {
  it("cada página del panel revalida sesión y autorización cerca de los datos", () => {
    const paginas = archivosDe("app/admin/(panel)").filter((ruta) => ruta.endsWith("page.tsx"));
    expect(paginas.length).toBeGreaterThan(0);
    for (const ruta of paginas) expect(leer(ruta), ruta).toMatch(/exigirAdmin|exigirPermiso/);
  });

  it("cada Server Action verifica el contexto, con solo las dos excepciones permitidas", () => {
    const acciones = archivosDe("app/admin").filter((ruta) => ruta.endsWith("actions.ts"));
    const sinGuarda: string[] = [];
    for (const ruta of acciones) {
      const contenido = leer(ruta);
      const exports = [...contenido.matchAll(/export\s+async\s+function\s+(\w+)/g)].map((coincidencia) => coincidencia[1]);
      for (const nombre of exports) {
        const inicio = contenido.indexOf(`function ${nombre}`);
        const cuerpo = contenido.slice(inicio, contenido.indexOf("\n}", inicio) + 2);
        if (!/exigirAdminAccion/.test(cuerpo) && !["ingresarAction", "cerrarSesionAction"].includes(nombre)) sinGuarda.push(`${ruta}:${nombre}`);
      }
    }
    expect(sinGuarda).toEqual([]);
    expect(acciones.flatMap((ruta) => [...leer(ruta).matchAll(/export\s+async\s+function\s+(\w+)/g)].map((c) => c[1]).filter((n) => ["ingresarAction", "cerrarSesionAction"].includes(n))).sort()).toEqual(["cerrarSesionAction", "ingresarAction"]);
    expect(leer("app/admin/(acceso)/cambiar-contrasena/actions.ts")).toContain("exigirAdminAccion({ permitirTemporal: true })");
    for (const ruta of acciones) {
      if (!ruta.includes("cambiar-contrasena")) expect(leer(ruta), ruta).not.toContain("permitirTemporal");
    }
  });

  it("la ruta GET de salida ignora parámetros y solo decide con contexto verificado", () => {
    const ruta = leer("app/admin/salir/route.ts");
    expect(ruta).toContain("decidirSalida");
    expect(ruta).not.toMatch(/searchParams|nextUrl\.searchParams/);
  });

  it("la ruta de la plantilla de la planilla verifica sesión y permiso antes de responder el archivo", () => {
    const ruta = leer("app/admin/(panel)/productos/planilla/plantilla/route.ts");
    const get = ruta.slice(ruta.indexOf("export async function GET"));
    const posicionSesion = get.indexOf("exigirAdminAccion");
    const posicionPermiso = get.indexOf("puedeUsarPlanilla");
    const posicionArchivo = get.indexOf("generarCsv");
    expect(posicionSesion).toBeGreaterThan(-1);
    expect(posicionPermiso).toBeGreaterThan(posicionSesion);
    expect(posicionArchivo).toBeGreaterThan(posicionPermiso);
    expect(ruta).toContain("status: 403");
    expect(ruta).not.toMatch(/searchParams|nextUrl/);
  });

  it("los errores transitorios conservan la sesión y el boundary permite reintentar", () => {
    const boundary = leer("app/admin/error.tsx");
    const sesion = leer("lib/auth/sesion.ts");
    expect(boundary).toMatch(/^\s*["']use client["']/);
    expect(boundary).toContain("retry");
    expect(sesion).not.toMatch(/case\s+["']error["'][\s\S]{0,140}(?:signOut|\/admin\/salir)/);
  });

  it("los Client Components no importan módulos de servidor ni datos admin", () => {
    const fuentes = [...archivosDe("app"), ...archivosDe("components")].filter((ruta) => /\.tsx?$/.test(ruta));
    const prohibidos = /from\s+["']@\/(?:lib\/auth\/sesion|lib\/supabase\/admin|services\/admin-[^"']+)["']/;
    for (const ruta of fuentes) {
      const contenido = leer(ruta);
      if (/^\s*["']use client["']/m.test(contenido)) expect(contenido, ruta).not.toMatch(prohibidos);
    }
  });

  it("proxy acota matcher al admin y no consulta servicios", () => {
    const proxy = leer("proxy.ts");
    expect(proxy).toMatch(/export\s+async\s+function\s+proxy/);
    expect(proxy).toMatch(/export\s+const\s+config\s*=\s*\{[\s\S]*matcher:\s*\[\s*["']\/admin\/:path\*["']\s*\]/);
    expect(proxy).not.toMatch(/@\/services\//);
  });

  it("no activa authInterrupts ni usa interrupts no aprobados", () => {
    expect(leer("next.config.ts")).not.toMatch(/authInterrupts/);
    const fuentes = [...archivosDe("app"), ...archivosDe("components"), ...archivosDe("lib")].filter((ruta) => /\.tsx?$/.test(ruta));
    for (const ruta of fuentes) {
      const codigo = leer(ruta).replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g, "");
      expect(codigo, ruta).not.toMatch(/\b(?:forbidden|unauthorized)\s*\(/);
    }
  });

  it("Auth local deshabilita registros y exige ocho caracteres", () => {
    const config = leer("supabase/config.jsonc");
    expect(config).toMatch(/"enable_signup"\s*:\s*false/);
    expect(config).toMatch(/"additional_redirect_urls"\s*:\s*\[\s*"http:\/\/127\.0\.0\.1:3000"\s*\]/);
    expect(config).toMatch(/"minimum_password_length"\s*:\s*8/);
  });

  it("no guarda contraseñas literales en migraciones ni scripts de build", () => {
    const rutas = [...archivosDe("supabase"), ...archivosDe("build")].filter((ruta) => /\.(sql|md|ts|tsx)$/.test(ruta));
    for (const ruta of rutas) expect(leer(ruta), ruta).not.toMatch(/(?:password|contrasena)\s*[:=]\s*["'][^"']{4,}["']/i);
    expect(existsSync(join(raiz, "supabase", "migrations"))).toBe(true);
  });
});
