import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Guardas estáticas (no necesitan Supabase): migraciones, seed y paquete /build de tienda-publica.
// Complementan al pgTAP (`supabase/tests/database`) y a los e2e, que sí necesitan la base local.

const raiz = resolve(__dirname, "../..");
const carpetaMigraciones = join(raiz, "supabase", "migrations");
const migraciones = readdirSync(carpetaMigraciones)
  .filter((nombre) => nombre.endsWith(".sql"))
  .sort();
const leer = (...partes: string[]) => readFileSync(join(raiz, ...partes), "utf8");
const manifest = leer("build", "manifest.md");

function archivosDe(carpeta: string): string[] {
  const resultado: string[] = [];
  for (const entrada of readdirSync(carpeta, { withFileTypes: true })) {
    const ruta = join(carpeta, entrada.name);
    if (entrada.isDirectory()) resultado.push(...archivosDe(ruta));
    else resultado.push(ruta);
  }
  return resultado;
}

describe("migraciones: RLS y alcance (CA-11 estructural, RN-04, RN-14)", () => {
  const sql = migraciones.map((nombre) => leer("supabase", "migrations", nombre)).join("\n");

  it("hay migraciones y los nombres tienen el formato de la CLI (AAAAMMDDHHMMSS_descripcion.sql)", () => {
    expect(migraciones.length).toBeGreaterThanOrEqual(2);
    for (const nombre of migraciones) expect(nombre).toMatch(/^\d{14}_[a-z0-9_]+\.sql$/);
  });

  it("toda tabla creada en public tiene RLS habilitado", () => {
    const tablas = [...sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?public\.([a-z_]+)/gi)].map((m) => m[1]);
    expect(tablas.length).toBeGreaterThanOrEqual(4);
    for (const tabla of tablas) {
      expect(sql, `la tabla ${tabla} no habilita RLS`).toMatch(
        new RegExp(`alter\\s+table\\s+public\\.${tabla}\\s+enable\\s+row\\s+level\\s+security`, "i"),
      );
    }
  });

  it("no se otorgan privilegios de escritura a anon ni authenticated", () => {
    const concesiones = [...sql.matchAll(/grant\s+([a-z, ]+?)\s+on\s+[a-z_.]+\s+to\s+([a-z_, ]+);/gi)];
    expect(concesiones.length).toBeGreaterThan(0);
    for (const [, privilegios, roles] of concesiones) {
      if (/anon|authenticated/i.test(roles)) {
        expect(privilegios.trim().toLowerCase(), `grant a ${roles}`).toBe("select");
      }
    }
    expect(sql).not.toMatch(/create\s+policy[^;]*for\s+(insert|update|delete|all)/i);
  });

  it("el esquema no tiene columnas de stock numérico, costo ni margen (RN-04, spec 84)", () => {
    expect(sql).not.toMatch(/^\s*(stock|cost|costo|margin|margen)\w*\s+(smallint|integer|int|bigint|numeric)/im);
  });

  it("las migraciones no cargan datos de ejemplo (productos, categorías o variantes): eso es solo del seed local (RN-14)", () => {
    expect(sql).not.toMatch(/insert\s+into\s+public\.(products|categories|product_variants)/i);
  });

  it("la vista del catálogo usa security_invoker (hereda la RLS)", () => {
    expect(sql).toMatch(/create\s+view\s+public\.catalog_products\s+with\s*\(\s*security_invoker\s*=\s*true\s*\)/i);
  });
});

describe("seed local (CA-12, RN-14)", () => {
  const config = leer("supabase", "config.jsonc");
  const seed = leer("supabase", "seed.sql");

  it("el seed está activado solo con el archivo ./seed.sql", () => {
    expect(config).toMatch(/"seed"\s*:\s*\{[^}]*"enabled"\s*:\s*true/);
    expect(config).toMatch(/"sql_paths"\s*:\s*\[\s*"\.\/seed\.sql"\s*\]/);
  });

  it("el seed completa la fila settings con update (un insert simple rompería db reset por la clave primaria)", () => {
    expect(seed).toMatch(/update\s+public\.settings/i);
    expect(seed).not.toMatch(/insert\s+into\s+public\.settings(?![^;]*on\s+conflict)/i);
  });

  it("el seed marca como ejemplo los datos de contacto y no trae secretos", () => {
    expect(seed).toMatch(/\(ejemplo\)/);
    expect(seed).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}|service_role|password\s*=/i);
  });
});

describe("paquete /build (CA-12, CA-20c)", () => {
  it("el manifiesto referencia cada migración, existente y en el orden de los nombres", () => {
    let posicionAnterior = -1;
    for (const nombre of migraciones) {
      const posicion = manifest.indexOf(`supabase/migrations/${nombre}`);
      expect(posicion, `el manifiesto no menciona ${nombre}`).toBeGreaterThan(-1);
      expect(posicion, `${nombre} está fuera de orden`).toBeGreaterThan(posicionAnterior);
      posicionAnterior = posicion;
    }
  });

  it("todos los pasos manuales que cita el manifiesto existen", () => {
    const citados = [...manifest.matchAll(/`(build\/[^`]+\.md)`/g)].map((m) => m[1]);
    expect(citados.length).toBeGreaterThanOrEqual(3);
    for (const ruta of citados) expect(existsSync(join(raiz, ruta)), ruta).toBe(true);
  });

  it("el SQL vive solo en supabase/migrations: /build no tiene copias .sql", () => {
    const sqlEnBuild = archivosDe(join(raiz, "build")).filter((ruta) => ruta.endsWith(".sql"));
    expect(sqlEnBuild).toEqual([]);
  });

  it("las casillas de ejecución están sin marcar y los artefactos no marcan nada como ejecutado", () => {
    const todos = archivosDe(join(raiz, "build")).filter((ruta) => ruta.endsWith(".md"));
    for (const ruta of todos) expect(readFileSync(ruta, "utf8"), ruta).not.toMatch(/-\s*\[[xX]\]/);
    expect(manifest.match(/-\s*\[ \]\s*(DEV|QA|PROD)/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it("la sección de la feature declara fecha, propósito, design, rollback y no ejecutar el seed fuera de local", () => {
    expect(manifest).toMatch(/^## \d{4}-\d{2}-\d{2} · tienda-publica/m);
    expect(manifest).toMatch(/Propósito:/);
    expect(manifest).toMatch(/Design:\s*`tsoft-dev\/tienda-publica\/design\.md`/);
    expect(manifest).toMatch(/Rollback:/);
    expect(manifest).toMatch(/Nunca ejecutar `supabase\/seed\.sql` fuera de local/);
  });

  it("los pasos manuales no contienen secretos ni valores reales", () => {
    const todos = archivosDe(join(raiz, "build")).filter((ruta) => ruta.endsWith(".md"));
    for (const ruta of todos) {
      expect(readFileSync(ruta, "utf8"), ruta).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}|sb_secret_|postgres(ql)?:\/\/[^\s<]*:[^\s<]*@/i);
    }
  });
});

describe("código de la tienda: restricciones de AGENTS.md", () => {
  const carpetas = ["app", "components", "services", "utils", "lib", "types"];
  const archivos = carpetas
    .map((carpeta) => join(raiz, carpeta))
    .filter((ruta) => existsSync(ruta))
    .flatMap((ruta) => archivosDe(ruta))
    .filter((ruta) => /\.(ts|tsx)$/.test(ruta));

  it("hay código que revisar", () => {
    expect(archivos.length).toBeGreaterThan(40);
  });

  it("no usa la service role, NEXT_PUBLIC_WHATSAPP_NUMBER ni dangerouslySetInnerHTML", () => {
    for (const ruta of archivos) {
      const contenido = readFileSync(ruta, "utf8");
      expect(contenido, ruta).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY|NEXT_PUBLIC_WHATSAPP_NUMBER|dangerouslySetInnerHTML/);
    }
  });

  it("no usa any ni supresiones de reglas", () => {
    for (const ruta of archivos) {
      const contenido = readFileSync(ruta, "utf8");
      expect(contenido, ruta).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore|@ts-expect-error|eslint-disable|nosemgrep|oxlint-disable/);
    }
  });

  it("no hardcodea categorías del comercio (RN-02)", () => {
    for (const ruta of archivos) {
      const contenido = readFileSync(ruta, "utf8");
      expect(contenido, ruta).not.toMatch(/Mochilas y Cartucheras|Carpetas y Repuestos|"Cuadernos"|"Escritura"|"Papelería"/);
    }
  });
});
