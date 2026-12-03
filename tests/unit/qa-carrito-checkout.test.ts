import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { validarArrepentimiento } from "@/lib/validations/arrepentimiento";
import { validarLineasCarrito } from "@/lib/validations/carrito";
import { confirmarPedido, type DependenciasPedidos, type NuevoPedido, type PedidoCreado } from "@/services/pedidos";
import type { LineaCarrito, ProductoCatalogo } from "@/types/pedidos";
import { agregarLinea, leerCarritoGuardado, serializarCarrito, subtotalLinea, totalCarrito } from "@/utils/carrito";
import { calcularTotales, evaluarCarrito } from "@/utils/pedido";

// Pruebas de QA de la feature carrito-checkout. Complementan a las del desarrollo con:
// (1) invariantes entre módulos (lo que arma el navegador es lo que el servidor acepta y calcula igual),
// (2) guardas estáticas de criterios de aceptación que ningún otro test comprueba (CA-10, CA-13, CA-17, CA-18, CA-19),
// (3) un problema conocido documentado con `it.fails`.
// No necesitan Supabase ni navegador.

const raiz = resolve(__dirname, "../..");
const leer = (...partes: string[]) => readFileSync(join(raiz, ...partes), "utf8");

function archivosDe(carpeta: string): string[] {
  const resultado: string[] = [];
  for (const entrada of readdirSync(carpeta, { withFileTypes: true })) {
    const ruta = join(carpeta, entrada.name);
    if (entrada.isDirectory()) resultado.push(...archivosDe(ruta));
    else resultado.push(ruta);
  }
  return resultado;
}

// ---------------------------------------------------------------------------------------------------------------------
// (1) Invariantes entre módulos
// ---------------------------------------------------------------------------------------------------------------------

const P1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const P2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const P3 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const V1 = "11111111-1111-4111-8111-111111111111";
const CLAVE = "99999999-9999-4999-8999-999999999999";
const TOKEN = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

function lineaCarrito(productoId: string, precio: number, cantidad: number, varianteId: string | null = null): LineaCarrito {
  return { productoId, varianteId, slug: `slug-${productoId.slice(0, 4)}`, nombre: "Producto", variante: null, precio, cantidad };
}

function catalogoDe(lineas: readonly LineaCarrito[]): ProductoCatalogo[] {
  return lineas.map((linea) => ({
    id: linea.productoId,
    slug: linea.slug,
    name: linea.nombre,
    sku: null,
    effective_price: linea.precio,
    is_available: true,
    has_variants: false,
  }));
}

describe("invariantes entre el navegador y el servidor", () => {
  const PRECIOS = [0.01, 0.1, 0.2, 199.99, 1234.56, 3999.9, 8500, 99999.99];
  const CANTIDADES = [1, 3, 7, 99];

  it("el total que ve el comprador en el carrito es el que calcula el servidor (sin errores de coma flotante)", () => {
    const ids = [P1, P2, P3];
    for (const cantidad of CANTIDADES) {
      const lineas = PRECIOS.map((precio, indice) => lineaCarrito(`${ids[indice % 3].slice(0, 8)}-0000-4000-8000-${String(indice).padStart(12, "0")}`, precio, cantidad));
      const evaluacion = evaluarCarrito(
        lineas.map((linea) => ({ productoId: linea.productoId, varianteId: null, cantidad: linea.cantidad, precioVisto: linea.precio })),
        catalogoDe(lineas),
        [],
      );
      expect(evaluacion.cambios).toEqual([]);
      expect(calcularTotales(evaluacion.items).total).toBe(totalCarrito(lineas));
      expect(calcularTotales(evaluacion.items).subtotal).toBe(totalCarrito(lineas));
    }
  });

  it("el total del carrito es la suma de los subtotales de sus líneas", () => {
    const lineas = [lineaCarrito(P1, 0.1, 3), lineaCarrito(P2, 0.2, 3), lineaCarrito(P3, 1234.56, 7)];
    const suma = lineas.reduce((acumulado, linea) => acumulado + Math.round(subtotalLinea(linea) * 100), 0) / 100;
    expect(totalCarrito(lineas)).toBe(suma);
    expect(totalCarrito(lineas)).toBe(8642.82);
  });

  it("lo que guarda el navegador sobrevive a la serialización y el servidor lo acepta sin cambios", () => {
    let carrito: LineaCarrito[] = [];
    carrito = agregarLinea(carrito, lineaCarrito(P1, 1500, 2));
    carrito = agregarLinea(carrito, lineaCarrito(P2, 8500, 1, V1));
    carrito = agregarLinea(carrito, lineaCarrito(P1, 1500, 97)); // suma con tope 99
    const releido = leerCarritoGuardado(serializarCarrito(carrito));
    expect(releido).toEqual(carrito);
    expect(releido.find((linea) => linea.productoId === P1)?.cantidad).toBe(99);

    const envio = validarLineasCarrito(
      releido.map((linea) => ({
        productoId: linea.productoId,
        varianteId: linea.varianteId,
        cantidad: linea.cantidad,
        precioVisto: linea.precio,
      })),
    );
    expect(envio.ok).toBe(true);
  });

  it("un carrito con cantidades al límite (1 y 99) y 50 líneas distintas es aceptado por el servidor", () => {
    const lineas = Array.from({ length: 50 }, (_, indice) => ({
      productoId: `00000000-0000-4000-8000-${String(indice).padStart(12, "0")}`,
      varianteId: null,
      cantidad: indice % 2 === 0 ? 1 : 99,
      precioVisto: 10 + indice,
    }));
    expect(validarLineasCarrito(lineas).ok).toBe(true);
    expect(validarLineasCarrito([...lineas, { ...lineas[0], productoId: "00000000-0000-4000-8000-0000000000ff" }]).ok).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// confirmarPedido: casos de integración que no estaban cubiertos
// ---------------------------------------------------------------------------------------------------------------------

function entradaValida(cambios: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    nombre: "Ana",
    apellido: "Pérez",
    email: "ana@correo.example",
    telefono: "11 5555-0123",
    claveSolicitud: CLAVE,
    facturaAbierta: false,
    lineas: [{ productoId: P1, varianteId: null, cantidad: 1, precioVisto: 1500 }],
    ...cambios,
  };
}

function crearDeps(productos: ProductoCatalogo[]) {
  const crearPedido = vi.fn(async (pedido: NuevoPedido): Promise<PedidoCreado> => {
    void pedido;
    return { numeroPedido: "LB-1001", total: 0, token: TOKEN };
  });
  const leerCatalogo = vi.fn(async (ids: string[]) => {
    void ids;
    return { ok: true as const, data: { productos, variantes: [] } };
  });
  const deps: DependenciasPedidos = { compraHabilitada: async () => true, leerCatalogo, crearPedido, registrarError: vi.fn() };
  return { deps, crearPedido, leerCatalogo };
}

describe("confirmarPedido (integración)", () => {
  const catalogo: ProductoCatalogo[] = [
    { id: P1, slug: "lapicera", name: "Lapicera", sku: "LAP-1", effective_price: 1500, is_available: true, has_variants: false },
  ];

  it("los ids de producto en mayúsculas se normalizan y encuentran el producto del catálogo", async () => {
    const { deps, crearPedido, leerCatalogo } = crearDeps(catalogo);
    const resultado = await confirmarPedido(
      entradaValida({ lineas: [{ productoId: P1.toUpperCase(), varianteId: null, cantidad: 1, precioVisto: 1500 }] }),
      deps,
    );
    expect(resultado).toEqual({ tipo: "ok", token: TOKEN });
    expect(leerCatalogo).toHaveBeenCalledWith([P1]);
    expect(crearPedido.mock.calls[0][0].items[0].productoId).toBe(P1);
  });

  it("pide el catálogo una sola vez por producto aunque haya varias líneas (variantes) del mismo", async () => {
    const productos: ProductoCatalogo[] = [{ ...catalogo[0], has_variants: true }];
    const { deps, leerCatalogo } = crearDeps(productos);
    await confirmarPedido(
      entradaValida({
        lineas: [
          { productoId: P1, varianteId: V1, cantidad: 1, precioVisto: 1500 },
          { productoId: P1, varianteId: "22222222-2222-4222-8222-222222222222", cantidad: 2, precioVisto: 1500 },
        ],
      }),
      deps,
    );
    expect(leerCatalogo).toHaveBeenCalledTimes(1);
    expect(leerCatalogo).toHaveBeenCalledWith([P1]);
  });

  it("dos líneas repetidas (mismo producto y variante) se rechazan sin crear el pedido", async () => {
    const { deps, crearPedido } = crearDeps(catalogo);
    const linea = { productoId: P1, varianteId: null, cantidad: 1, precioVisto: 1500 };
    const resultado = await confirmarPedido(entradaValida({ lineas: [linea, linea] }), deps);
    expect(resultado.tipo).toBe("campos");
    expect(crearPedido).not.toHaveBeenCalled();
  });

  it("una línea con una variante en un producto sin variantes es un cambio (no disponible), no un error", async () => {
    const { deps, crearPedido } = crearDeps(catalogo);
    const resultado = await confirmarPedido(
      entradaValida({ lineas: [{ productoId: P1, varianteId: V1, cantidad: 1, precioVisto: 1500 }] }),
      deps,
    );
    expect(resultado).toMatchObject({ tipo: "cambios", lineas: [] });
    expect(crearPedido).not.toHaveBeenCalled();
  });

  it("producto desaparecido del catálogo (despublicado, inactivo o categoría inactiva): cambio con el nombre del carrito disponible para el aviso", async () => {
    const { deps, crearPedido } = crearDeps([]);
    const resultado = await confirmarPedido(entradaValida(), deps);
    expect(resultado.tipo).toBe("cambios");
    if (resultado.tipo === "cambios") {
      expect(resultado.cambios).toHaveLength(1);
      expect(resultado.cambios[0]).toMatchObject({ tipo: "no-disponible", nombre: null });
      expect(resultado.cambios[0].clave).toBe(`${P1}:`);
    }
    expect(crearPedido).not.toHaveBeenCalled();
  });

  it("la respuesta de éxito no expone datos del pedido ni del comprador, solo el enlace", async () => {
    const { deps } = crearDeps(catalogo);
    const resultado = await confirmarPedido(entradaValida(), deps);
    expect(Object.keys(resultado)).toEqual(["tipo", "token"]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// (2) Guardas estáticas de criterios de aceptación
// ---------------------------------------------------------------------------------------------------------------------

describe("CA-10 y RN-07: /compra-exitosa no expone datos personales", () => {
  it("obtenerPedidoPorToken selecciona solo número y total", () => {
    const origen = leer("services", "compra-datos.ts");
    expect(origen).toMatch(/\.from\("orders"\)\s*\.select\("order_number,total"\)/);
  });

  it("la página no referencia columnas de contacto, cliente ni facturación", () => {
    const pagina = leer("app", "(store)", "compra-exitosa", "page.tsx");
    expect(pagina).not.toMatch(/contact_|billing_|first_name|last_name|customer|phone_|\.email\b/);
  });

  it("la página no se indexa y no envía el referrer (el enlace es el secreto)", () => {
    const pagina = leer("app", "(store)", "compra-exitosa", "page.tsx");
    expect(pagina).toMatch(/robots:\s*\{\s*index:\s*false/);
    expect(pagina).toMatch(/referrer:\s*"no-referrer"/);
  });

  it("el token se valida como uuid antes de tocar la base", () => {
    const origen = leer("services", "compra-datos.ts");
    const posicionValidacion = origen.indexOf("if (!esUuid(token)) return { ok: true, data: null };");
    const posicionCliente = origen.indexOf("crearClienteAdmin()", origen.indexOf("export async function obtenerPedidoPorToken"));
    expect(posicionValidacion).toBeGreaterThan(-1);
    expect(posicionCliente).toBeGreaterThan(posicionValidacion);
  });
});

describe("CA-13 de tienda-publica: las rutas nuevas muestran el mensaje amigable si la configuración falla", () => {
  for (const ruta of ["carrito", "checkout", "arrepentimiento", "compra-exitosa"]) {
    it(`/${ruta} maneja la configuración no disponible con DatosNoDisponibles`, () => {
      const pagina = leer("app", "(store)", ruta, "page.tsx");
      expect(pagina).toMatch(/DatosNoDisponibles/);
      expect(pagina).toMatch(/obtenerConfiguracionCompra/);
    });
  }

  it("app/not-found.tsx espera connection() antes de leer la configuración (si no, el 404 queda horneado en el build)", () => {
    const origen = leer("app", "not-found.tsx");
    const conexion = origen.indexOf("await connection()");
    const estructura = origen.indexOf("<EstructuraTienda>");
    expect(conexion).toBeGreaterThan(-1);
    expect(estructura).toBeGreaterThan(conexion);
  });
});

describe("Server Actions: superficie mínima", () => {
  for (const ruta of ["checkout", "arrepentimiento"]) {
    it(`/${ruta}/actions.ts es "use server" y solo exporta funciones async con entrada unknown`, () => {
      const origen = leer("app", "(store)", ruta, "actions.ts");
      expect(origen).toMatch(/^"use server";/m);
      const exportaciones = [...origen.matchAll(/^export\s+.*$/gm)].map((coincidencia) => coincidencia[0]);
      expect(exportaciones.length).toBeGreaterThan(0);
      for (const exportacion of exportaciones) {
        expect(exportacion).toMatch(/^export async function \w+\(entrada: unknown\)/);
      }
    });
  }
});

describe("R-A2 y R-A9: mismo esquema en navegador y servidor, y campo trampa en ambos formularios", () => {
  it("el formulario de checkout y el servicio usan validarCheckout; el de arrepentimiento y su servicio, validarArrepentimiento", () => {
    expect(leer("components", "store", "FormularioCheckout.tsx")).toMatch(/validarCheckout\(/);
    expect(leer("services", "pedidos.ts")).toMatch(/validarCheckout\(/);
    expect(leer("components", "store", "FormularioArrepentimiento.tsx")).toMatch(/validarArrepentimiento\(/);
    expect(leer("services", "arrepentimiento.ts")).toMatch(/validarArrepentimiento\(/);
  });

  it("ambos formularios incluyen el campo trampa y lo envían con el nombre compartido", () => {
    for (const nombre of ["FormularioCheckout.tsx", "FormularioArrepentimiento.tsx"]) {
      const origen = leer("components", "store", nombre);
      expect(origen, nombre).toMatch(/<CampoTrampa\b/);
      expect(origen, nombre).toMatch(/\[CAMPO_TRAMPA\]/);
    }
  });

  it("el campo trampa queda fuera del orden de tabulación y del árbol de accesibilidad, sin etiqueta ni display:none", () => {
    const origen = leer("components", "shared", "CampoTrampa.tsx").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(origen).toMatch(/aria-hidden="true"/);
    expect(origen).toMatch(/\binert\b/);
    expect(origen).toMatch(/tabIndex=\{-1\}/);
    expect(origen).toMatch(/autoComplete="off"/);
    // Fuera de pantalla con posición absoluta (no `hidden`, `display:none` ni `type="hidden"`, que algunos bots ignoran).
    expect(origen).toMatch(/absolute/);
    expect(origen).not.toMatch(/<label|display:\s*none|type="hidden"|className="[^"]*(^|\s)(hidden|invisible)(\s|")/);
  });

  it("el nombre del campo trampa no coincide con ningún campo que los navegadores autocompletan", async () => {
    const { CAMPO_TRAMPA } = await import("@/lib/validations/campos");
    expect(CAMPO_TRAMPA).not.toMatch(/name|email|phone|tel|address|city|zip|postal|country|url|website|company|org|user|pass/i);
  });
});

describe("CA-04 y RN-01: el checkout no pide dirección", () => {
  it("el formulario no tiene campos de dirección, domicilio, calle, ciudad ni código postal", () => {
    const origen = leer("components", "store", "FormularioCheckout.tsx");
    expect(origen).not.toMatch(/etiqueta="(Direcci[oó]n|Domicilio|Calle|Ciudad|Localidad|C[oó]digo postal|Provincia)/i);
    expect(origen).not.toMatch(/id="(direccion|domicilio|calle|ciudad|codigoPostal)"/i);
  });

  it("la migración no guarda dirección del comprador en customers ni orders", () => {
    const sql = leer("supabase", "migrations", "20261203120000_carrito_checkout.sql");
    expect(sql).not.toMatch(/^\s*(address|street|calle|direccion|domicilio|shipping_\w+|city|zip\w*)\s+/im);
  });
});

describe("CA-16: contenedor de la tienda a max-w-7xl", () => {
  it("ninguna pieza de la tienda conserva max-w-6xl", () => {
    for (const carpeta of ["app", "components"]) {
      for (const ruta of archivosDe(join(raiz, carpeta)).filter((archivo) => /\.tsx$/.test(archivo))) {
        expect(readFileSync(ruta, "utf8"), ruta).not.toMatch(/max-w-6xl/);
      }
    }
  });

  it("encabezado, pie, carrito y checkout usan max-w-7xl", () => {
    for (const ruta of [
      ["components", "store", "Encabezado.tsx"],
      ["components", "store", "PieDePagina.tsx"],
      ["app", "(store)", "carrito", "page.tsx"],
      ["app", "(store)", "checkout", "page.tsx"],
    ]) {
      expect(leer(...ruta), ruta.join("/")).toMatch(/max-w-7xl/);
    }
  });
});

describe("CA-17: documentación (AGENTS.md y spec)", () => {
  const agents = leer("AGENTS.md");

  it("AGENTS.md tiene las propuestas 1 a 3: quality gate pendiente, corepack pnpm y /supabase/tests", () => {
    expect(agents).toMatch(/## Quality gate\s+No configurado: pendiente de decisi[oó]n del IA Maker/);
    expect(agents).toMatch(/corepack pnpm/);
    expect(agents).toMatch(/\/supabase\/tests\s+->\s+pruebas de base de datos \(pgTAP\)/);
  });

  it("AGENTS.md ya no dice que no hay carrito ni checkout y nombra las rutas nuevas", () => {
    expect(agents).toMatch(/\/carrito/);
    expect(agents).toMatch(/\/checkout/);
    expect(agents).toMatch(/\/compra-exitosa/);
    expect(agents).toMatch(/\/arrepentimiento/);
    expect(agents).not.toMatch(/sin carrito ni checkout/i);
  });

  it("la spec tiene las 3 notas fechadas de la feature (secciones 8, 21 y 51) y ninguna más", () => {
    const spec = leer("docs", "referencia", "LIBRERIA_BLANCO_MASTER_SPEC_v0.4.md");
    const notas = spec.match(/^Nota \(2026-12-03, feature carrito-checkout\):.*$/gm) ?? [];
    expect(notas).toHaveLength(3);
    expect(notas.some((nota) => /business_name/.test(nota))).toBe(true);
    expect(notas.some((nota) => /LB-1001/.test(nota))).toBe(true);
    expect(notas.some((nota) => /\/arrepentimiento/.test(nota))).toBe(true);
    for (const nota of notas) expect(nota).toMatch(/No cambia ninguna decisión de esta spec\./);
  });
});

describe("CA-19: botones Próximamente eliminados y /build sin ejecutar", () => {
  it("BotonProximamente no existe y ningún fuente ni test menciona Próximamente", () => {
    expect(existsSync(join(raiz, "components", "shared", "BotonProximamente.tsx"))).toBe(false);
    for (const carpeta of ["app", "components", "lib", "services", "utils", "types"]) {
      for (const ruta of archivosDe(join(raiz, carpeta))) {
        expect(readFileSync(ruta, "utf8"), ruta).not.toMatch(/Pr[oó]ximamente/);
      }
    }
  });

  it("los 3 pasos de /build nombran SUPABASE_SERVICE_ROLE_KEY solo como nombre de variable, sin prefijo NEXT_PUBLIC_ y sin valor", () => {
    const paso = leer("build", "2026-12-03-carrito-checkout", "03-variable-service-role-vercel.md");
    expect(paso).toMatch(/Nunca con prefijo `NEXT_PUBLIC_`/);
    expect(paso).not.toMatch(/NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY/);
    expect(paso).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY\s*=\s*\S+/);
    const pasoTienda = leer("build", "2026-12-02-tienda-publica", "03-variables-de-entorno-vercel.md");
    expect(pasoTienda).not.toMatch(/no (la )?usa(n)? (la )?(clave de servicio|SUPABASE_SERVICE_ROLE_KEY)/i);
    expect(pasoTienda).toMatch(/carrito-checkout/);
  });

  it("el seed local no carga clientes ni pedidos y marca como ejemplo los datos de transferencia", () => {
    const seed = leer("supabase", "seed.sql");
    expect(seed).not.toMatch(/insert\s+into\s+public\.(customers|orders|order_items|withdrawal_requests)/i);
    expect(seed).toMatch(/transfer_holder\s*=\s*'[^']*\(ejemplo\)'/);
    expect(seed).toMatch(/transfer_cbu\s*=\s*'[0-9]{22}'/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// (3) Problema conocido (ver "Problemas detectados" en tsoft-dev/carrito-checkout/qa.md)
// ---------------------------------------------------------------------------------------------------------------------

describe("problemas conocidos (it.fails: pasan mientras el problema exista; si se corrige, quitar `.fails`)", () => {
  // PROBLEMA 1 (baja): el motivo del arrepentimiento es un textarea, pero `eliminarCaracteresDeControl` borra los saltos
  // de línea (\n) y tabulaciones sin reemplazarlos por un espacio: "primera línea\nsegunda línea" se guarda como
  // "primera líneasegunda línea". Las palabras de dos renglones quedan pegadas en la solicitud que lee la librería.
  it.fails("el motivo multilínea no pega las palabras de renglones distintos", () => {
    const resultado = validarArrepentimiento({
      numeroPedido: "LB-1001",
      email: "ana@correo.example",
      motivo: "Me equivoqué de producto\nQuiero devolverlo",
    });
    expect(resultado.ok).toBe(true);
    if (resultado.ok) expect(resultado.datos.motivo).toMatch(/producto\s+Quiero/);
  });
});
