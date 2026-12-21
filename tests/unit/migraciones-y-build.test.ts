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

  // El costo (admin-catalogo, decisión D-04) vive solo en `product_costs`, sin privilegios para anon/authenticated:
  // las migraciones de la tienda y del carrito no lo tienen, y la de admin-catalogo lo aísla en esa tabla.
  const sqlAnteriorAlAdminCatalogo = migraciones
    .filter((nombre) => nombre < "20261205")
    .map((nombre) => leer("supabase", "migrations", nombre))
    .join("\n");

  it("el esquema público no tiene columnas de stock numérico, costo ni margen (RN-04, spec 84)", () => {
    expect(sqlAnteriorAlAdminCatalogo).not.toMatch(/^\s*(stock|cost|costo|margin|margen)\w*\s+(smallint|integer|int|bigint|numeric)/im);
    expect(sql).not.toMatch(/^\s*(stock|margin|margen)\w*\s+(smallint|integer|int|bigint|numeric)/im);
  });

  it("el costo solo existe en product_costs y esa tabla no se concede a anon ni a authenticated", () => {
    const columnasDeCosto = [...sql.matchAll(/^\s*(cost|costo)\w*\s+(?:smallint|integer|int|bigint|numeric)/gim)];
    expect(columnasDeCosto.length).toBeGreaterThan(0);
    expect(sql).toMatch(/create\s+table\s+public\.product_costs/i);
    expect(sql).not.toMatch(/grant\s+[a-z, ]+\s+on\s+(?:table\s+)?public\.product_costs\s+to\s+[^;]*(anon|authenticated)/i);
    expect(sql).toMatch(/revoke\s+all\s+on\s+public\.product_costs\s+from\s+anon,\s*authenticated/i);
  });

  it("las migraciones no cargan datos de ejemplo (productos, categorías o variantes): eso es solo del seed local (RN-14)", () => {
    // Las funciones admin_catalog_* de admin-catalogo insertan filas con los datos que reciben (no con datos de ejemplo).
    expect(sqlAnteriorAlAdminCatalogo).not.toMatch(/insert\s+into\s+public\.(products|categories|product_variants)/i);
    const soloFunciones = migraciones
      .filter((nombre) => nombre >= "20261205")
      .map((nombre) => leer("supabase", "migrations", nombre))
      .join("\n");
    expect(soloFunciones).not.toMatch(/insert\s+into\s+public\.(products|categories|product_variants)[^;]*values\s*\(\s*'/i);
  });

  it("la vista del catálogo usa security_invoker (hereda la RLS)", () => {
    expect(sql).toMatch(/create\s+view\s+public\.catalog_products\s+with\s*\(\s*security_invoker\s*=\s*true\s*\)/i);
  });
});

describe("migración carrito-checkout: tablas de compra sin acceso público (CA-15)", () => {
  const nombre = "20261203120000_carrito_checkout.sql";
  const sql = leer("supabase", "migrations", nombre);
  const tablas = ["customers", "orders", "order_items", "withdrawal_requests"];

  it("existe y se aplica después de las migraciones de tienda-publica", () => {
    expect(migraciones).toContain(nombre);
    expect(migraciones.indexOf(nombre)).toBeGreaterThan(migraciones.indexOf("20261202120100_storage_product_images.sql"));
  });

  it("las 4 tablas nuevas tienen RLS y ninguna política", () => {
    for (const tabla of tablas) {
      expect(sql, tabla).toMatch(new RegExp(`alter\\s+table\\s+public\\.${tabla}\\s+enable\\s+row\\s+level\\s+security`, "i"));
      expect(sql, `${tabla} no debe tener políticas`).not.toMatch(new RegExp(`create\\s+policy[^;]*on\\s+public\\.${tabla}\\b`, "i"));
    }
    expect(sql).not.toMatch(/create\s+policy/i);
  });

  it("revoke all a anon y authenticated para cada tabla y grant solo a service_role", () => {
    for (const tabla of tablas) {
      expect(sql, tabla).toMatch(new RegExp(`revoke\\s+all\\s+on\\s+public\\.${tabla}\\s+from\\s+anon,\\s*authenticated`, "i"));
      expect(sql, tabla).toMatch(new RegExp(`grant\\s+[a-z, ]+\\s+on\\s+public\\.${tabla}\\s+to\\s+service_role;`, "i"));
    }
    expect(sql).not.toMatch(/grant[^;]*\bto\s+[^;]*\b(anon|authenticated|public)\b/i);
  });

  it("la secuencia del número de pedido arranca en 1001", () => {
    expect(sql).toMatch(/create\s+sequence\s+public\.order_number_seq\s+start\s+1001/i);
  });

  it("create_order es security invoker, con search_path vacío y sin execute para anon ni authenticated", () => {
    expect(sql).toMatch(/create\s+function\s+public\.create_order\(/i);
    expect(sql).toMatch(/security\s+invoker/i);
    expect(sql).not.toMatch(/security\s+definer/i);
    expect(sql).toMatch(/set\s+search_path\s*=\s*''/i);
    expect(sql).toMatch(/revoke\s+all\s+on\s+function\s+public\.create_order\([^)]*\)\s+from\s+public,\s*anon,\s*authenticated/i);
    expect(sql).toMatch(/grant\s+execute\s+on\s+function\s+public\.create_order\([^)]*\)\s+to\s+service_role/i);
  });

  it("no carga datos de ejemplo ni pedidos (los insert de create_order van indentados dentro de la función)", () => {
    expect(sql).not.toMatch(
      /^insert\s+into\s+public\.(customers|orders|order_items|withdrawal_requests|products|categories)/im,
    );
  });
});

describe("migración admin-acceso: roles, permisos y auditoría aislados (CA-20, CA-31)", () => {
  const nombre = "20261204120000_admin_acceso.sql";
  const sql = leer("supabase", "migrations", nombre);
  const tablas = ["roles", "permissions", "role_permissions", "admin_profiles", "audit_logs"];

  it("existe después de carrito-checkout y crea las cinco tablas con RLS, sin políticas", () => {
    expect(migraciones).toContain(nombre);
    expect(migraciones.indexOf(nombre)).toBeGreaterThan(migraciones.indexOf("20261203120000_carrito_checkout.sql"));
    for (const tabla of tablas) {
      expect(sql).toMatch(new RegExp(`alter\\s+table\\s+public\\.${tabla}\\s+enable\\s+row\\s+level\\s+security`, "i"));
      expect(sql).not.toMatch(new RegExp(`create\\s+policy[^;]*on\\s+public\\.${tabla}\\b`, "i"));
      expect(sql).toMatch(new RegExp(`revoke\\s+all\\s+on\\s+public\\.${tabla}\\s+from\\s+anon,\\s*authenticated`, "i"));
      expect(sql).toMatch(new RegExp(`grant\\s+select,\\s*insert,\\s*update,\\s*delete\\s+on\\s+public\\.${tabla}\\s+to\\s+service_role`, "i"));
    }
  });

  it("todas las funciones admin_* son security invoker, search_path vacío y solo service_role puede ejecutarlas", () => {
    const funciones = [...sql.matchAll(/create function public\.(admin_[a-z_]+)\(/gi)];
    expect(funciones.length).toBeGreaterThan(10);
    for (const coincidencia of funciones) {
      const nombreFuncion = coincidencia[1];
      const fragmento = sql.slice(coincidencia.index, coincidencia.index + 500);
      expect(fragmento, nombreFuncion).toMatch(/security\s+invoker/i);
      expect(fragmento, nombreFuncion).toMatch(/set\s+search_path\s*=\s*''/i);
      expect(sql, nombreFuncion).toMatch(new RegExp(`revoke\\s+all\\s+on\\s+function\\s+public\\.${nombreFuncion}\\(`, "i"));
      expect(sql, nombreFuncion).toMatch(new RegExp(`grant\\s+execute\\s+on\\s+function\\s+public\\.${nombreFuncion}\\(`, "i"));
    }
    expect(sql).not.toMatch(/grant\s+execute[^;]*\bto\s+[^;]*\b(anon|authenticated|public)\b/i);
  });

  it("siembra solo roles, permisos y sus vínculos: nunca perfiles, usuarios Auth ni contraseñas", () => {
    const inicioDatos = sql.indexOf("-- (2) Datos de referencia: 28 permisos");
    const finDatos = sql.indexOf("-- (3) Funciones auxiliares", inicioDatos);
    const datos = sql.slice(inicioDatos, finDatos);
    const insertsDeReferencia = [...datos.matchAll(/^[ \t]*insert\s+into\s+public\.([a-z_]+)/gim)].map((coincidencia) => coincidencia[1]);
    expect(insertsDeReferencia).toEqual(["permissions", "roles", "role_permissions"]);
    expect(datos).not.toMatch(/^[ \t]*insert\s+into\s+(?:public\.admin_profiles|auth\.users)\b/im);
    expect(sql).not.toMatch(/password\s*[:=]\s*["'][^"']+["']/i);
    expect(sql).toContain("'SUPER_ADMIN'");
  });

  it("la migración de correcciones heredadas también está versionada", () => {
    const correcciones = "20261204120100_correcciones_carrito_checkout.sql";
    expect(migraciones).toContain(correcciones);
    const sqlCorrecciones = leer("supabase", "migrations", correcciones);
    expect(sqlCorrecciones).toMatch(/coalesce\s*\(/i);
    expect(sqlCorrecciones).toMatch(/price\s*>\s*0/i);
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

  it("la sección carrito-checkout existe con propósito, design, rollback y los pasos 01 a 03 (CA-19)", () => {
    expect(manifest).toMatch(/^## \d{4}-\d{2}-\d{2} · carrito-checkout/m);
    expect(manifest).toMatch(/Design:\s*`tsoft-dev\/carrito-checkout\/design\.md`/);
    const seccion = manifest.slice(manifest.search(/^## \d{4}-\d{2}-\d{2} · carrito-checkout/m));
    expect(seccion).toMatch(/Propósito:/);
    expect(seccion).toMatch(/Rollback:/);
    for (const paso of [
      "01-aplicar-migracion-carrito-checkout.md",
      "02-cargar-datos-de-transferencia-y-textos.md",
      "03-variable-service-role-vercel.md",
    ]) {
      expect(seccion, paso).toContain(`build/2026-12-03-carrito-checkout/${paso}`);
      expect(existsSync(join(raiz, "build", "2026-12-03-carrito-checkout", paso)), paso).toBe(true);
    }
  });

  it("nunca `supabase db push --include-seed`: regla general antes de la primera sección y en los dos pasos 01 (CA-17)", () => {
    const regla = "supabase db push --include-seed";
    const primeraSeccion = manifest.search(/^## \d{4}-\d{2}-\d{2} · /m);
    const posicionRegla = manifest.indexOf(regla);
    expect(posicionRegla).toBeGreaterThan(-1);
    expect(posicionRegla).toBeLessThan(primeraSeccion);
    expect(leer("build", "2026-12-02-tienda-publica", "01-aplicar-migraciones.md")).toContain(regla);
    expect(leer("build", "2026-12-03-carrito-checkout", "01-aplicar-migracion-carrito-checkout.md")).toContain(regla);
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

  const rutaAdmin = join(raiz, "lib", "supabase", "admin.ts");
  const esAdmin = (ruta: string) => resolve(ruta) === resolve(rutaAdmin);

  it("la service role solo se nombra en lib/supabase/admin.ts (decisión 6A)", () => {
    for (const ruta of archivos.filter((candidata) => !esAdmin(candidata))) {
      expect(readFileSync(ruta, "utf8"), ruta).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY/);
    }
  });

  it("NEXT_PUBLIC_WHATSAPP_NUMBER está prohibido y dangerouslySetInnerHTML solo se usa en JsonLd", () => {
    const rutaJsonLd = join(raiz, "components", "seo", "JsonLd.tsx");
    expect(existsSync(rutaJsonLd)).toBe(true);
    for (const ruta of archivos) {
      const contenido = readFileSync(ruta, "utf8");
      expect(contenido, ruta).not.toMatch(/NEXT_PUBLIC_WHATSAPP_NUMBER/);
      if (resolve(ruta) === resolve(rutaJsonLd)) {
        expect((contenido.match(/dangerouslySetInnerHTML/g) ?? []).length, ruta).toBe(1);
        expect(contenido, ruta).toMatch(/dangerouslySetInnerHTML=\{\{\s*__html:\s*serializarJsonLd\(datos\)\s*\}\}/);
      } else {
        expect(contenido, ruta).not.toMatch(/dangerouslySetInnerHTML/);
      }
    }
  });

  it("admin.ts existe, importa server-only y es el único archivo que nombra la clave", () => {
    expect(existsSync(rutaAdmin)).toBe(true);
    const admin = readFileSync(rutaAdmin, "utf8");
    expect(admin).toMatch(/^import\s+"server-only";/m);
    expect(admin).toMatch(/SUPABASE_SERVICE_ROLE_KEY/);
    const quienes = archivos.filter((ruta) => /SUPABASE_SERVICE_ROLE_KEY/.test(readFileSync(ruta, "utf8")));
    expect(quienes.map((ruta) => resolve(ruta))).toEqual([resolve(rutaAdmin)]);
  });

  it("ningún Client Component importa el cliente admin ni los servicios de escritura", () => {
    const prohibidos = /from\s+["']@\/(lib\/supabase\/admin|lib\/auth\/sesion|services\/(?:compra-datos|pedidos|admin-(?:datos|usuarios|roles|acceso|catalogo|catalogo-datos|categorias|fotos|planilla)))["']/;
    for (const ruta of archivos) {
      const contenido = readFileSync(ruta, "utf8");
      if (/^\s*["']use client["']/m.test(contenido)) expect(contenido, ruta).not.toMatch(prohibidos);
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
